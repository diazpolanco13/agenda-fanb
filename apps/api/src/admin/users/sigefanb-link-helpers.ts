import { and, eq, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import {
  militarPerfilTable,
  personaSigefanbTable,
  taskTable,
} from "../../database/schema";
import { ApiError } from "../../errors/api-error";
import type { DbOrTx } from "../../project-access/db-or-tx";
import {
  obtenerPersonalPorCedula,
  type SigefanbPersonalItem,
} from "../../sigefanb/personal-query";
import { SigefanbUnavailableError } from "../../sigefanb/pools";

export type ResolvedSigefanbFields = {
  nacionalidad: string | null;
  nombres: string | null;
  apellidos: string | null;
  grado: string | null;
  categoria: string | null;
  componente: string | null;
  unidad: string | null;
  cargo: string | null;
  sexo: string | null;
  origenBd: string | null;
};

/**
 * Consulta SIGEFANB por cédula y traduce errores de disponibilidad o ausencia
 * a respuestas HTTP consistentes (503 / 404).
 */
export async function fetchActiveSigefanbPersonal(
  cedula: string,
): Promise<SigefanbPersonalItem> {
  let sigefanbItem: SigefanbPersonalItem | null;
  try {
    sigefanbItem = await obtenerPersonalPorCedula(cedula);
  } catch (error) {
    if (error instanceof SigefanbUnavailableError) {
      throw new HTTPException(503, {
        message: "Servicio SIGEFANB temporalmente no disponible",
      });
    }
    throw error;
  }
  if (!sigefanbItem) {
    throw new ApiError(404, {
      code: "SIGEFANB_NOT_FOUND",
      message: "No se encontró personal activo con esa cédula en SIGEFANB",
    });
  }
  return sigefanbItem;
}

/**
 * Normaliza los campos militares desde una ficha SIGEFANB o desde entradas manuales.
 */
export function resolveSigefanbFields(
  sigefanbItem: SigefanbPersonalItem | null,
  overrides?: {
    nacionalidad?: string | null;
    grado?: string | null;
    categoria?: string | null;
    componente?: string | null;
    unidad?: string | null;
    cargo?: string | null;
    hasCedula?: boolean;
  },
): ResolvedSigefanbFields {
  if (sigefanbItem) {
    return {
      nacionalidad:
        sigefanbItem.nacionalidad ??
        (overrides?.nacionalidad?.trim().toUpperCase() === "E" ? "E" : "V"),
      nombres: sigefanbItem.nombres ?? null,
      apellidos: sigefanbItem.apellidos ?? null,
      grado: sigefanbItem.grado || null,
      categoria: sigefanbItem.categoria ?? null,
      componente: sigefanbItem.componente,
      unidad: sigefanbItem.unidad,
      cargo: sigefanbItem.cargo ?? null,
      sexo: sigefanbItem.sexo,
      origenBd: sigefanbItem.origenBd ?? null,
    };
  }

  const rawNac = overrides?.nacionalidad?.trim().toUpperCase();
  const nacionalidad =
    rawNac === "E"
      ? "E"
      : rawNac === "V"
        ? "V"
        : overrides?.hasCedula
          ? "V"
          : null;

  return {
    nacionalidad,
    nombres: null,
    apellidos: null,
    grado: overrides?.grado?.trim() || null,
    categoria: overrides?.categoria?.trim() || null,
    componente: overrides?.componente?.trim() || null,
    unidad: overrides?.unidad?.trim() || null,
    cargo: overrides?.cargo?.trim() || null,
    sexo: null,
    origenBd: null,
  };
}

/**
 * Enlaza `persona_sigefanb.user_id` y tareas asignadas por `responsable_persona_id`.
 * Si `createIfMissing` es verdadero, crea el registro en `persona_sigefanb` cuando no existe.
 */
export async function syncPersonaSigefanbLink(
  tx: DbOrTx,
  input: {
    userId: string;
    cedula: string;
    nombreCompleto?: string;
    fields: ResolvedSigefanbFields;
    hasSigefanbSnapshot: boolean;
    telefono?: string | null;
    correo?: string | null;
    now: Date;
    createIfMissing: boolean;
  },
): Promise<void> {
  const [existingPersona] = await tx
    .select({ id: personaSigefanbTable.id })
    .from(personaSigefanbTable)
    .where(eq(personaSigefanbTable.cedula, input.cedula))
    .limit(1);

  if (existingPersona) {
    await tx
      .update(personaSigefanbTable)
      .set({
        userId: input.userId,
        ...(input.hasSigefanbSnapshot
          ? {
              nacionalidad: input.fields.nacionalidad ?? "V",
              ...(input.nombreCompleto
                ? { nombreCompleto: input.nombreCompleto }
                : {}),
              ...(input.fields.nombres !== null
                ? { nombres: input.fields.nombres }
                : {}),
              ...(input.fields.apellidos !== null
                ? { apellidos: input.fields.apellidos }
                : {}),
              grado: input.fields.grado,
              categoria: input.fields.categoria,
              componente: input.fields.componente,
              unidad: input.fields.unidad,
              cargo: input.fields.cargo,
              sexo: input.fields.sexo,
              fotoUrl: null,
              origenBd: input.fields.origenBd,
              sincronizadoEn: input.now,
            }
          : {}),
        ...(input.telefono !== undefined ? { telefono: input.telefono } : {}),
        ...(input.correo !== undefined && input.correo !== null
          ? { correo: input.correo }
          : {}),
      })
      .where(eq(personaSigefanbTable.id, existingPersona.id));

    await tx
      .update(taskTable)
      .set({ userId: input.userId })
      .where(
        and(
          eq(taskTable.responsablePersonaId, existingPersona.id),
          isNull(taskTable.userId),
        ),
      );
    return;
  }

  if (input.createIfMissing && input.nombreCompleto) {
    await tx.insert(personaSigefanbTable).values({
      cedula: input.cedula,
      nacionalidad: input.fields.nacionalidad ?? "V",
      nombreCompleto: input.nombreCompleto,
      nombres: input.fields.nombres,
      apellidos: input.fields.apellidos,
      grado: input.fields.grado,
      categoria: input.fields.categoria,
      componente: input.fields.componente,
      unidad: input.fields.unidad,
      cargo: input.fields.cargo,
      sexo: input.fields.sexo,
      fotoUrl: null,
      origenBd: input.fields.origenBd,
      userId: input.userId,
      telefono: input.telefono ?? null,
      correo: input.correo ?? null,
      sincronizadoEn: input.now,
    });
  }
}

export async function findMilitarPerfilByUserId(tx: DbOrTx, userId: string) {
  const [perfil] = await tx
    .select({
      userId: militarPerfilTable.userId,
      cedula: militarPerfilTable.cedula,
      nacionalidad: militarPerfilTable.nacionalidad,
      telefono: militarPerfilTable.telefono,
      correo: militarPerfilTable.correo,
      pendiente: militarPerfilTable.pendiente,
    })
    .from(militarPerfilTable)
    .where(eq(militarPerfilTable.userId, userId))
    .limit(1);
  return perfil ?? null;
}
