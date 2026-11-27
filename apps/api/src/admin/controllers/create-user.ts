import bcrypt from "bcryptjs";
import { and, eq, isNull, sql } from "drizzle-orm";
import db from "../../database";
import {
  accountTable,
  militarPerfilTable,
  userTable,
  workspaceTable,
  workspaceUserTable,
} from "../../database/schema";
import { ApiError } from "../../errors/api-error";
import { readStoredSettings } from "../../instance-settings/read-stored-settings";
import {
  DEFAULT_NUEVO_USUARIO_ROL_ESPACIO,
  isSafeDefaultWorkspaceRole,
} from "../../institucion/defaults";
import { getDefaultNewUserWorkspaceConfig } from "../../institucion/service";
import { z } from "../../openapi";
import { maskEmailForAudit } from "../../sigefanb/foto-token";
import {
  maskCedula,
  normalizeCedulaInput,
} from "../../sigefanb/military-assets";
import type { SigefanbPersonalItem } from "../../sigefanb/personal-query";
import { isCloud } from "../../utils/is-cloud";
import {
  generateOpaqueInternalEmail,
  isInternalEmail,
} from "../../utils/internal-email";
import { isDisposableEmail } from "../../utils/is-disposable-email";
import type { DbOrTx } from "../../project-access/db-or-tx";
import { handleMemberAdded } from "../../workspace-members/handle-member-added";
import type { AdminAuditRequest } from "../audit/admin-audit-request";
import { recordAdminAction } from "../audit/record-admin-action";
import { isAssignableWorkspaceRole } from "../is-assignable-workspace-role";
import { assertAssignableRole } from "../roles/assert-assignable-role";
import { getUserAccess } from "../roles/get-instance-access";
import { emailPasswordLink } from "../users/account-email-links";
import { adminUserColumns, toAdminUser } from "../users/admin-user-columns";
import { createsPasswordAccounts } from "../users/password-sign-in";
import {
  fetchActiveSigefanbPersonal,
  resolveSigefanbFields,
  syncPersonaSigefanbLink,
} from "../users/sigefanb-link-helpers";
import { generateReadableTemporaryPassword } from "./generate-temporary-password";

type WorkspaceMembershipInput = {
  workspaceId: string;
  role: string;
};

type CreateUserInput = {
  name?: string;
  email?: string;
  /** Defaults to the instance's default role. */
  role?: string;
  desdeSigefanb?: boolean;
  cedula?: string;
  nacionalidad?: string;
  grado?: string;
  categoria?: string;
  componente?: string;
  unidad?: string;
  cargo?: string;
  telefono?: string | null;
  correo?: string | null;
  generarContrasenaTemporal?: boolean;
  workspaceId?: string;
  workspaces?: WorkspaceMembershipInput[];
};

const emailValidator = z.email().max(254);

export type PasswordSetupEmail =
  | "sent"
  | "failed"
  | "not_configured"
  | "not_needed";

function emailTaken() {
  return new ApiError(409, {
    code: "USER_ALREADY_EXISTS",
    message: "A user with this email address already exists.",
  });
}

function cedulaTaken() {
  return new ApiError(409, {
    code: "CEDULA_ALREADY_EXISTS",
    message: "Ya existe un usuario registrado con esta cédula de identidad.",
  });
}

async function allocateUniqueOpaqueInternalEmail(tx: DbOrTx): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateOpaqueInternalEmail();
    const [existing] = await tx
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(sql`lower(${userTable.email})`, candidate))
      .limit(1);
    if (!existing) return candidate;
  }
  throw new ApiError(500, {
    code: "INTERNAL_EMAIL_GENERATION_FAILED",
    message:
      "No se pudo asignar un identificador interno único para el usuario.",
  });
}

/**
 * Create an account with optional SIGEFANB military profile and optional
 * one-time temporary password.
 */
async function createUser(input: CreateUserInput, audit: AdminAuditRequest) {
  let cedula: string | null = null;
  if (input.cedula?.trim()) {
    cedula = normalizeCedulaInput(input.cedula);
    if (!cedula) {
      throw new ApiError(400, {
        code: "INVALID_CEDULA",
        message: "La cédula de identidad ingresada no es válida.",
      });
    }
  }

  let sigefanbItem: SigefanbPersonalItem | null = null;
  if (input.desdeSigefanb) {
    if (!cedula) {
      throw new ApiError(400, {
        code: "CEDULA_REQUIRED",
        message: "Debe indicar la cédula para consultar en SIGEFANB.",
      });
    }
    sigefanbItem = await fetchActiveSigefanbPersonal(cedula);
  }

  const name = sigefanbItem
    ? sigefanbItem.nombreCompleto
    : (input.name?.trim() ?? "");
  if (!name) {
    throw new ApiError(400, {
      code: "NAME_REQUIRED",
      message: "Debe indicar el nombre completo del usuario.",
    });
  }

  const fields = resolveSigefanbFields(sigefanbItem, {
    nacionalidad: input.nacionalidad,
    grado: input.grado,
    categoria: input.categoria,
    componente: input.componente,
    unidad: input.unidad,
    cargo: input.cargo,
    hasCedula: Boolean(cedula),
  });
  const nacionalidad = fields.nacionalidad;

  const telefono =
    input.telefono !== undefined ? input.telefono?.trim() || null : null;
  const rawCorreo = input.correo?.trim().toLowerCase() || null;
  if (rawCorreo && !emailValidator.safeParse(rawCorreo).success) {
    throw new ApiError(400, {
      code: "INVALID_EMAIL",
      message: "El correo electrónico de contacto no es válido.",
    });
  }

  const rawEmail = input.email?.trim().toLowerCase();
  const preferredEmail =
    rawEmail && rawEmail.length > 0
      ? rawEmail
      : rawCorreo && !input.desdeSigefanb
        ? rawCorreo
        : rawCorreo || null;

  if (!preferredEmail && !cedula) {
    throw new ApiError(400, {
      code: "EMAIL_OR_CEDULA_REQUIRED",
      message: "Debe indicar correo electrónico o cédula de identidad.",
    });
  }

  if (preferredEmail && isCloud() && isDisposableEmail(preferredEmail)) {
    throw new ApiError(400, {
      code: "DISPOSABLE_EMAIL_NOT_ALLOWED",
      message:
        "Use a permanent email address. Disposable addresses cannot create accounts.",
    });
  }

  const withPassword = await createsPasswordAccounts();
  const actor = await getUserAccess(audit.actorUserId ?? "");
  const generarTemporal = input.generarContrasenaTemporal === true;
  const temporaryPassword = generarTemporal
    ? generateReadableTemporaryPassword(12)
    : null;
  const passwordHash = temporaryPassword
    ? await bcrypt.hash(temporaryPassword, 10)
    : null;

  const { userId, resolvedEmail, assignedWorkspaces } = await db.transaction(
    async (tx) => {
      const role = input.role ?? (await readStoredSettings(tx)).defaultRole;
      await assertAssignableRole(role, actor, tx);

      let email =
        preferredEmail ?? (await allocateUniqueOpaqueInternalEmail(tx));
      const [existing] = await tx
        .select({ id: userTable.id })
        .from(userTable)
        .where(eq(sql`lower(${userTable.email})`, email))
        .limit(1);
      if (existing) {
        if (!rawEmail && rawCorreo && cedula) {
          email = await allocateUniqueOpaqueInternalEmail(tx);
        } else {
          throw emailTaken();
        }
      }

      if (cedula) {
        const [existingCedula] = await tx
          .select({ userId: militarPerfilTable.userId })
          .from(militarPerfilTable)
          .where(eq(militarPerfilTable.cedula, cedula))
          .limit(1);
        if (existingCedula) throw cedulaTaken();
      }

      const [created] = await tx
        .insert(userTable)
        .values({
          name,
          email,
          role,
          emailVerified: generarTemporal ? true : !withPassword,
        })
        .onConflictDoNothing({ target: userTable.email })
        .returning({ id: userTable.id });
      if (!created) throw emailTaken();

      const now = new Date();
      const resolvedCorreoContacto =
        rawCorreo ?? (rawEmail && !isInternalEmail(rawEmail) ? rawEmail : null);

      if (cedula) {
        await tx
          .insert(militarPerfilTable)
          .values({
            userId: created.id,
            cedula,
            nacionalidad: fields.nacionalidad,
            nombres: fields.nombres,
            apellidos: fields.apellidos,
            grado: fields.grado,
            categoria: fields.categoria,
            componente: fields.componente,
            unidad: fields.unidad,
            cargo: fields.cargo,
            sexo: fields.sexo,
            telefono,
            correo: resolvedCorreoContacto,
            origenBd: fields.origenBd,
            pendiente: !generarTemporal,
            sincronizadoEn: now,
          })
          .onConflictDoNothing({ target: militarPerfilTable.cedula });

        await syncPersonaSigefanbLink(tx, {
          userId: created.id,
          cedula,
          nombreCompleto: sigefanbItem?.nombreCompleto,
          fields,
          hasSigefanbSnapshot: Boolean(sigefanbItem),
          telefono: input.telefono !== undefined ? telefono : undefined,
          correo: resolvedCorreoContacto,
          now,
          createIfMissing: false,
        });
      }

      if (passwordHash) {
        await tx.insert(accountTable).values({
          accountId: created.id,
          providerId: "credential",
          userId: created.id,
          password: passwordHash,
        });
      }

      const assignedWorkspaces: WorkspaceMembershipInput[] = [];
      if (input.workspaces !== undefined) {
        const deduped = new Map<string, string>();
        for (const item of input.workspaces) {
          const wsId = item.workspaceId.trim();
          const wsRole = item.role.trim();
          if (wsId && wsRole) {
            deduped.set(wsId, wsRole);
          }
        }
        for (const [workspaceId, wsRole] of deduped.entries()) {
          const [ws] = await tx
            .select({ id: workspaceTable.id })
            .from(workspaceTable)
            .where(
              and(
                eq(workspaceTable.id, workspaceId),
                isNull(workspaceTable.archivedAt),
              ),
            )
            .limit(1);
          if (!ws) {
            throw new ApiError(400, {
              code: "INVALID_WORKSPACE",
              message:
                "Uno de los espacios de trabajo seleccionados no existe o está archivado.",
            });
          }
          if (!(await isAssignableWorkspaceRole(tx, workspaceId, wsRole))) {
            throw new ApiError(400, {
              code: "INVALID_WORKSPACE_ROLE",
              message:
                "El rol de espacio de trabajo seleccionado no es válido.",
            });
          }
          assignedWorkspaces.push({ workspaceId, role: wsRole });
        }
      } else if (input.workspaceId) {
        const [ws] = await tx
          .select({ id: workspaceTable.id })
          .from(workspaceTable)
          .where(
            and(
              eq(workspaceTable.id, input.workspaceId),
              isNull(workspaceTable.archivedAt),
            ),
          )
          .limit(1);
        if (!ws) {
          throw new ApiError(400, {
            code: "INVALID_WORKSPACE",
            message:
              "El espacio de trabajo seleccionado no existe o está archivado.",
          });
        }
        const safeRole =
          isSafeDefaultWorkspaceRole(role) &&
          (await isAssignableWorkspaceRole(tx, ws.id, role))
            ? role
            : DEFAULT_NUEVO_USUARIO_ROL_ESPACIO;
        assignedWorkspaces.push({ workspaceId: ws.id, role: safeRole });
      } else {
        const defaultConfig = await getDefaultNewUserWorkspaceConfig(tx);
        if (defaultConfig.espacioPorDefectoId) {
          const canUseRole = await isAssignableWorkspaceRole(
            tx,
            defaultConfig.espacioPorDefectoId,
            defaultConfig.rolEspacioPorDefecto,
          );
          assignedWorkspaces.push({
            workspaceId: defaultConfig.espacioPorDefectoId,
            role: canUseRole
              ? defaultConfig.rolEspacioPorDefecto
              : DEFAULT_NUEVO_USUARIO_ROL_ESPACIO,
          });
        }
      }

      for (const membership of assignedWorkspaces) {
        const [existingMember] = await tx
          .select({ id: workspaceUserTable.id })
          .from(workspaceUserTable)
          .where(
            and(
              eq(workspaceUserTable.workspaceId, membership.workspaceId),
              eq(workspaceUserTable.userId, created.id),
            ),
          )
          .limit(1);
        if (!existingMember) {
          await tx.insert(workspaceUserTable).values({
            workspaceId: membership.workspaceId,
            userId: created.id,
            role: membership.role,
            joinedAt: new Date(),
          });
        }
      }

      const signInMode = generarTemporal
        ? "temporary_password"
        : withPassword
          ? "password_link"
          : "single_sign_on";

      await recordAdminAction(
        {
          ...audit,
          action: "user.created",
          targetType: "user",
          targetId: created.id,
          targetLabel: maskEmailForAudit(email, cedula, nacionalidad) ?? email,
          metadata: {
            name,
            role,
            ...(cedula ? { cedula: maskCedula(cedula, nacionalidad) } : {}),
            ...(assignedWorkspaces.length > 0
              ? { workspaces: assignedWorkspaces }
              : {}),
            signIn: signInMode,
          },
        },
        tx,
      );
      return {
        userId: created.id,
        resolvedEmail: email,
        assignedWorkspaces,
      };
    },
  );

  for (const membership of assignedWorkspaces) {
    await handleMemberAdded(membership.workspaceId, userId);
  }

  let passwordSetupEmail: PasswordSetupEmail = "not_needed";
  if (withPassword && !generarTemporal) {
    try {
      const result = await emailPasswordLink(
        { id: userId, name, email: resolvedEmail, locale: null },
        "setup",
      );
      passwordSetupEmail = result.success ? "sent" : "not_configured";
    } catch {
      passwordSetupEmail = "failed";
    }
  }

  const [row] = await db
    .select(adminUserColumns)
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  if (!row)
    throw new ApiError(404, { code: "NOT_FOUND", message: "User not found" });

  return {
    user: toAdminUser(row),
    passwordSetupEmail,
    ...(temporaryPassword ? { temporaryPassword } : {}),
  };
}

export default createUser;
