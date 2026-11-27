import { isInstitutionalRole } from "@kaneo/permissions";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import db from "../../database";
import {
  militarPerfilTable,
  personaSigefanbTable,
  userTable,
  workspaceUserTable,
} from "../../database/schema";
import { ApiError } from "../../errors/api-error";
import { z } from "../../openapi";
import { isOwnerRole } from "../../project-access/is-owner-role";
import getManagedProfile from "../../user/controllers/get-managed-profile";
import {
  changesManagedProfile,
  PROFILE_FIELD_MANAGED_BY_PROVIDER,
} from "../../user/managed-profile";
import { hasOtherInstanceAdmin } from "../../utils/has-other-instance-admin";
import { hasInstanceAdminRole } from "../../utils/instance-admin-role";
import { isInternalEmail } from "../../utils/internal-email";
import type { AdminAuditRequest } from "../audit/admin-audit-request";
import { recordAdminAction } from "../audit/record-admin-action";
import { assertAssignableRole } from "../roles/assert-assignable-role";
import { getUserAccess } from "../roles/get-instance-access";
import { lockAdminTargetUser } from "../users/lock-admin-target-user";
import { readAdminUser } from "../users/read-admin-user";
import { rejectSelfAction } from "../users/reject-self-action";

type UpdateUserInput = {
  userId: string;
  actorId: string;
  name?: string;
  email?: string;
  role?: string;
  telefono?: string | null;
  correoContacto?: string | null;
};

const emailValidator = z.email().max(254);

async function assertNameNotManaged(userId: string, name: string | undefined) {
  if (name === undefined) return;
  const managed = await getManagedProfile(userId);
  if (
    managed &&
    changesManagedProfile({ name }, managed.stored, managed.fields)
  )
    throw new ApiError(403, { ...PROFILE_FIELD_MANAGED_BY_PROVIDER });
}

/** Change a user's name, email, role, or contact fields. */
async function updateUser(input: UpdateUserInput, audit: AdminAuditRequest) {
  const { userId, actorId, role } = input;
  if (role !== undefined) {
    rejectSelfAction(
      actorId,
      userId,
      "YOU_CANNOT_CHANGE_YOUR_OWN_ROLE",
      "You cannot change your own role.",
    );
  }
  await assertNameNotManaged(userId, input.name);

  const normalizedTelefono =
    input.telefono === undefined
      ? undefined
      : input.telefono === null
        ? null
        : input.telefono.trim() || null;

  const normalizedCorreoContacto =
    input.correoContacto === undefined
      ? undefined
      : input.correoContacto === null
        ? null
        : input.correoContacto.trim().toLowerCase() || null;

  if (
    normalizedCorreoContacto &&
    !emailValidator.safeParse(normalizedCorreoContacto).success
  ) {
    throw new ApiError(400, {
      code: "INVALID_EMAIL",
      message: "El correo electrónico de contacto no es válido.",
    });
  }

  const actor = await getUserAccess(actorId);

  return db.transaction(async (tx) => {
    // Taken before the row lock, in the same order as the auth adapter.
    const otherAdminRemains =
      role === undefined ? true : await hasOtherInstanceAdmin(tx);
    const target = await lockAdminTargetUser(userId, tx);

    const [perfil] = await tx
      .select({
        userId: militarPerfilTable.userId,
        cedula: militarPerfilTable.cedula,
        sincronizadoEn: militarPerfilTable.sincronizadoEn,
      })
      .from(militarPerfilTable)
      .where(eq(militarPerfilTable.userId, userId))
      .limit(1);

    if (
      perfil?.sincronizadoEn &&
      input.name !== undefined &&
      input.name.trim() !== target.name.trim()
    ) {
      throw new ApiError(403, {
        code: "SIGEFANB_PROFILE_READONLY",
        message: "El nombre proviene de SIGEFANB y es de solo lectura.",
      });
    }

    const update: Partial<typeof userTable.$inferInsert> = {};

    if (input.name !== undefined && input.name !== target.name) {
      update.name = input.name;
    }
    const email = input.email?.trim().toLowerCase();
    if (email !== undefined && email !== target.email) {
      if (email !== target.email.trim().toLowerCase()) {
        const [taken] = await tx
          .select({ id: userTable.id })
          .from(userTable)
          .where(
            and(
              eq(sql`lower(${userTable.email})`, email),
              ne(userTable.id, userId),
            ),
          )
          .limit(1);
        if (taken) {
          throw new ApiError(409, {
            code: "USER_ALREADY_EXISTS",
            message: "A user with this email address already exists.",
          });
        }
        // A new address has to be confirmed again.
        update.emailVerified = false;
      }
      update.email = email;
    } else if (
      normalizedCorreoContacto &&
      email === undefined &&
      isInternalEmail(target.email)
    ) {
      const [taken] = await tx
        .select({ id: userTable.id })
        .from(userTable)
        .where(
          and(
            eq(sql`lower(${userTable.email})`, normalizedCorreoContacto),
            ne(userTable.id, userId),
          ),
        )
        .limit(1);
      if (!taken) {
        update.email = normalizedCorreoContacto;
      }
    }

    if (role !== undefined && role !== target.role) {
      await assertAssignableRole(role, actor, tx);
      if (
        hasInstanceAdminRole(target.role) &&
        !hasInstanceAdminRole(role) &&
        !otherAdminRemains
      ) {
        throw new ApiError(400, {
          code: "CANNOT_REMOVE_LAST_ADMIN",
          message: "The instance must have at least one administrator.",
        });
      }
      update.role = role;
    }

    const contactChanged =
      normalizedTelefono !== undefined ||
      normalizedCorreoContacto !== undefined;

    if (contactChanged) {
      if (perfil) {
        await tx
          .update(militarPerfilTable)
          .set({
            ...(normalizedTelefono !== undefined
              ? { telefono: normalizedTelefono }
              : {}),
            ...(normalizedCorreoContacto !== undefined
              ? { correo: normalizedCorreoContacto }
              : {}),
          })
          .where(eq(militarPerfilTable.userId, userId));
      }

      const [existingPersona] = await tx
        .select({ id: personaSigefanbTable.id })
        .from(personaSigefanbTable)
        .where(
          perfil
            ? eq(personaSigefanbTable.cedula, perfil.cedula)
            : eq(personaSigefanbTable.userId, userId),
        )
        .limit(1);

      if (existingPersona) {
        await tx
          .update(personaSigefanbTable)
          .set({
            ...(normalizedTelefono !== undefined
              ? { telefono: normalizedTelefono }
              : {}),
            ...(normalizedCorreoContacto !== undefined
              ? { correo: normalizedCorreoContacto }
              : {}),
          })
          .where(eq(personaSigefanbTable.id, existingPersona.id));
      }
    }

    if (Object.keys(update).length > 0) {
      await tx.update(userTable).set(update).where(eq(userTable.id, userId));
      if (update.role !== undefined && isInstitutionalRole(update.role)) {
        const memberships = await tx
          .select({
            id: workspaceUserTable.id,
            role: workspaceUserTable.role,
          })
          .from(workspaceUserTable)
          .where(eq(workspaceUserTable.userId, userId));
        const nonOwnerIds = memberships
          .filter((member) => !isOwnerRole(member.role))
          .map((member) => member.id);
        if (nonOwnerIds.length > 0) {
          await tx
            .update(workspaceUserTable)
            .set({ role: update.role })
            .where(inArray(workspaceUserTable.id, nonOwnerIds));
        }
      }
      await recordUserUpdate(target, update, audit, tx);
    } else if (contactChanged) {
      await recordAdminAction(
        {
          ...audit,
          targetType: "user",
          targetId: target.id,
          targetLabel: target.email,
          action: "user.contact_updated",
          metadata: {
            fields: [
              ...(normalizedTelefono !== undefined ? ["telefono"] : []),
              ...(normalizedCorreoContacto !== undefined
                ? ["correoContacto"]
                : []),
            ],
          },
        },
        tx,
      );
    }
    return readAdminUser(userId, tx);
  });
}

async function recordUserUpdate(
  target: Awaited<ReturnType<typeof lockAdminTargetUser>>,
  update: Partial<typeof userTable.$inferInsert>,
  audit: AdminAuditRequest,
  tx: Parameters<typeof recordAdminAction>[1],
) {
  const about = {
    targetType: "user",
    targetId: target.id,
    targetLabel: update.email ?? target.email,
  };
  if (update.role !== undefined) {
    await recordAdminAction(
      {
        ...audit,
        ...about,
        action: "user.role_changed",
        metadata: { from: target.role, to: update.role },
      },
      tx,
    );
  }
  const fields = (["name", "email", "emailVerified"] as const).filter(
    (field) => update[field] !== undefined,
  );
  if (fields.length > 0) {
    await recordAdminAction(
      {
        ...audit,
        ...about,
        action: "user.updated",
        metadata: {
          fields,
          changes: Object.fromEntries(
            fields.map((field) => [
              field,
              { from: target[field], to: update[field] },
            ]),
          ),
        },
      },
      tx,
    );
  }
}

export default updateUser;
