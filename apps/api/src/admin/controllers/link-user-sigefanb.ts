import { and, eq } from "drizzle-orm";
import db from "../../database";
import {
  militarPerfilTable,
  personaSigefanbTable,
  userTable,
} from "../../database/schema";
import { ApiError } from "../../errors/api-error";
import { maskEmailForAudit, verifyFotoToken } from "../../sigefanb/foto-token";
import {
  maskCedula,
  normalizeCedulaInput,
} from "../../sigefanb/military-assets";
import { isInternalEmail } from "../../utils/internal-email";
import type { AdminAuditRequest } from "../audit/admin-audit-request";
import { recordAdminAction } from "../audit/record-admin-action";
import { lockAdminTargetUser } from "../users/lock-admin-target-user";
import { readAdminUser } from "../users/read-admin-user";
import {
  fetchActiveSigefanbPersonal,
  findMilitarPerfilByUserId,
  resolveSigefanbFields,
  syncPersonaSigefanbLink,
} from "../users/sigefanb-link-helpers";

type LinkUserSigefanbInput = {
  userId: string;
  nacionalidad?: "V" | "E";
  cedula?: string;
  personaToken?: string;
  reemplazar?: boolean;
};

function resolveCedulaFromInput(input: LinkUserSigefanbInput): string {
  const token = input.personaToken?.trim();
  if (token) {
    const verified = verifyFotoToken(token);
    if (!verified) {
      throw new ApiError(400, {
        code: "INVALID_PERSONA_TOKEN",
        message: "El token de persona SIGEFANB no es válido o expiró.",
      });
    }
    return verified.cedula;
  }

  const normalized = input.cedula ? normalizeCedulaInput(input.cedula) : null;
  if (!normalized) {
    throw new ApiError(400, {
      code: "INVALID_CEDULA",
      message: "La cédula de identidad ingresada no es válida.",
    });
  }
  return normalized;
}

/**
 * Vincula una cédula activa de SIGEFANB a una cuenta existente sin alterar
 * su rol, contraseña ni su correo real. Permite que el administrador se vincule a sí mismo.
 */
async function linkUserSigefanb(
  input: LinkUserSigefanbInput,
  audit: AdminAuditRequest,
) {
  const cedula = resolveCedulaFromInput(input);
  const sigefanbItem = await fetchActiveSigefanbPersonal(cedula);
  const fields = resolveSigefanbFields(sigefanbItem, {
    nacionalidad: input.nacionalidad,
  });
  const nacionalidad = fields.nacionalidad ?? "V";
  const now = new Date();

  return db.transaction(async (tx) => {
    const target = await lockAdminTargetUser(input.userId, tx);

    const existingOwnPerfil = await findMilitarPerfilByUserId(tx, input.userId);
    const [existingCedulaPerfil] = await tx
      .select({ userId: militarPerfilTable.userId })
      .from(militarPerfilTable)
      .where(eq(militarPerfilTable.cedula, cedula))
      .limit(1);

    if (existingCedulaPerfil && existingCedulaPerfil.userId !== input.userId) {
      throw new ApiError(409, {
        code: "CEDULA_ALREADY_LINKED",
        message: "Esta cédula ya está vinculada a otra cuenta de AGENDA.",
      });
    }

    if (
      existingOwnPerfil &&
      existingOwnPerfil.cedula !== cedula &&
      input.reemplazar !== true
    ) {
      throw new ApiError(409, {
        code: "USER_ALREADY_LINKED",
        message:
          "Esta cuenta ya tiene otra cédula SIGEFANB vinculada. Confirma el reemplazo para cambiarla.",
      });
    }

    const previousCedula = existingOwnPerfil?.cedula ?? null;
    const previousNacionalidad = existingOwnPerfil?.nacionalidad ?? null;
    const isReplacingCedula =
      Boolean(previousCedula) && previousCedula !== cedula;

    if (isReplacingCedula && previousCedula) {
      await tx
        .update(personaSigefanbTable)
        .set({ userId: null })
        .where(
          and(
            eq(personaSigefanbTable.userId, input.userId),
            eq(personaSigefanbTable.cedula, previousCedula),
          ),
        );
    }

    const [existingPersona] = await tx
      .select({
        telefono: personaSigefanbTable.telefono,
        correo: personaSigefanbTable.correo,
      })
      .from(personaSigefanbTable)
      .where(eq(personaSigefanbTable.cedula, cedula))
      .limit(1);

    const resolvedTelefono =
      existingOwnPerfil?.telefono ?? existingPersona?.telefono ?? null;
    const resolvedCorreo =
      existingOwnPerfil?.correo ??
      existingPersona?.correo ??
      (!isInternalEmail(target.email) ? target.email : null);

    if (existingOwnPerfil) {
      await tx
        .update(militarPerfilTable)
        .set({
          cedula,
          nacionalidad,
          nombres: fields.nombres,
          apellidos: fields.apellidos,
          grado: fields.grado,
          categoria: fields.categoria,
          componente: fields.componente,
          unidad: fields.unidad,
          cargo: fields.cargo,
          sexo: fields.sexo,
          origenBd: fields.origenBd,
          sincronizadoEn: now,
        })
        .where(eq(militarPerfilTable.userId, input.userId));
    } else {
      await tx.insert(militarPerfilTable).values({
        userId: input.userId,
        cedula,
        nacionalidad,
        nombres: fields.nombres,
        apellidos: fields.apellidos,
        grado: fields.grado,
        categoria: fields.categoria,
        componente: fields.componente,
        unidad: fields.unidad,
        cargo: fields.cargo,
        sexo: fields.sexo,
        telefono: resolvedTelefono,
        correo: resolvedCorreo,
        origenBd: fields.origenBd,
        pendiente: false,
        sincronizadoEn: now,
      });
    }

    await syncPersonaSigefanbLink(tx, {
      userId: input.userId,
      cedula,
      nombreCompleto: sigefanbItem.nombreCompleto,
      fields,
      hasSigefanbSnapshot: true,
      telefono: resolvedTelefono,
      correo: resolvedCorreo,
      now,
      createIfMissing: true,
    });

    if (
      sigefanbItem.nombreCompleto &&
      sigefanbItem.nombreCompleto !== target.name
    ) {
      await tx
        .update(userTable)
        .set({ name: sigefanbItem.nombreCompleto })
        .where(eq(userTable.id, input.userId));
    }

    await recordAdminAction(
      {
        ...audit,
        action: "user.sigefanb_linked",
        targetType: "user",
        targetId: target.id,
        targetLabel:
          maskEmailForAudit(target.email, cedula, nacionalidad) ?? target.email,
        metadata: {
          cedula: maskCedula(cedula, nacionalidad),
          grado: fields.grado,
          componente: fields.componente,
          replaced: isReplacingCedula,
          ...(isReplacingCedula && previousCedula
            ? {
                previousCedula: maskCedula(
                  previousCedula,
                  previousNacionalidad,
                ),
              }
            : {}),
        },
      },
      tx,
    );

    return readAdminUser(input.userId, tx);
  });
}

export default linkUserSigefanb;
