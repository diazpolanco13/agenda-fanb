import { inArray } from "drizzle-orm";
import type { AdminAuditRequest } from "../admin/audit/admin-audit-request";
import { recordAdminAction } from "../admin/audit/record-admin-action";
import db from "../database";
import {
  militarPerfilTable,
  personaSigefanbTable,
  userTable,
} from "../database/schema";
import { normalizeCedulaInput } from "./military-assets";
import { obtenerPersonalPorCedulasBatch } from "./personal-query";
import { SigefanbUnavailableError } from "./pools";

export type SigefanbSyncAllResult = {
  degraded: boolean;
  updatedProfiles: number;
  updatedPersonas: number;
  notFound: number;
  syncedAt: string;
};

/**
 * Sincroniza todos los perfiles militares (`militar_perfil`) y personas externas
 * (`persona_sigefanb`) contra SIGEFANB en lotes de 100 cédulas, conservando
 * `telefono` y `correo` editados en AGENDA.
 */
export async function sincronizarTodosDesdeSigefanb(
  audit?: AdminAuditRequest,
): Promise<SigefanbSyncAllResult> {
  const now = new Date();

  const [perfiles, personas] = await Promise.all([
    db
      .select({
        userId: militarPerfilTable.userId,
        cedula: militarPerfilTable.cedula,
      })
      .from(militarPerfilTable),
    db
      .select({
        id: personaSigefanbTable.id,
        cedula: personaSigefanbTable.cedula,
      })
      .from(personaSigefanbTable),
  ]);

  const uniqueCedulas = new Set<string>();
  const perfilCedulaMap = new Map<string, string[]>();
  const personaCedulaMap = new Map<string, string[]>();

  for (const perfil of perfiles) {
    const normalized = normalizeCedulaInput(perfil.cedula);
    if (!normalized) continue;
    uniqueCedulas.add(normalized);
    const list = perfilCedulaMap.get(normalized) ?? [];
    list.push(perfil.userId);
    perfilCedulaMap.set(normalized, list);
  }

  for (const persona of personas) {
    const normalized = normalizeCedulaInput(persona.cedula);
    if (!normalized) continue;
    uniqueCedulas.add(normalized);
    const list = personaCedulaMap.get(normalized) ?? [];
    list.push(persona.id);
    personaCedulaMap.set(normalized, list);
  }

  if (uniqueCedulas.size === 0) {
    return {
      degraded: false,
      updatedProfiles: 0,
      updatedPersonas: 0,
      notFound: 0,
      syncedAt: now.toISOString(),
    };
  }

  let fetchedByCedula: Awaited<
    ReturnType<typeof obtenerPersonalPorCedulasBatch>
  >;
  try {
    fetchedByCedula = await obtenerPersonalPorCedulasBatch([...uniqueCedulas]);
  } catch (error) {
    if (error instanceof SigefanbUnavailableError) {
      return {
        degraded: true,
        updatedProfiles: 0,
        updatedPersonas: 0,
        notFound: 0,
        syncedAt: now.toISOString(),
      };
    }
    throw error;
  }

  let updatedProfiles = 0;
  let updatedPersonas = 0;
  let notFound = 0;

  for (const cedula of uniqueCedulas) {
    const item = fetchedByCedula.get(cedula);
    if (!item) {
      notFound += 1;
      continue;
    }

    const userIds = perfilCedulaMap.get(cedula) ?? [];
    if (userIds.length > 0) {
      await db.transaction(async (tx) => {
        await tx
          .update(userTable)
          .set({ name: item.nombreCompleto })
          .where(inArray(userTable.id, userIds));

        await tx
          .update(militarPerfilTable)
          .set({
            nacionalidad: item.nacionalidad,
            nombres: item.nombres ?? null,
            apellidos: item.apellidos ?? null,
            grado: item.grado || null,
            categoria: item.categoria ?? null,
            componente: item.componente,
            unidad: item.unidad,
            cargo: item.cargo ?? null,
            sexo: item.sexo,
            origenBd: item.origenBd ?? null,
            sincronizadoEn: now,
          })
          .where(inArray(militarPerfilTable.userId, userIds));
      });
      updatedProfiles += userIds.length;
    }

    const personaIds = personaCedulaMap.get(cedula) ?? [];
    if (personaIds.length > 0) {
      await db
        .update(personaSigefanbTable)
        .set({
          nacionalidad: item.nacionalidad,
          nombreCompleto: item.nombreCompleto,
          nombres: item.nombres ?? null,
          apellidos: item.apellidos ?? null,
          grado: item.grado || null,
          categoria: item.categoria ?? null,
          componente: item.componente,
          unidad: item.unidad,
          cargo: item.cargo ?? null,
          sexo: item.sexo,
          fotoUrl: null,
          origenBd: item.origenBd ?? null,
          sincronizadoEn: now,
        })
        .where(inArray(personaSigefanbTable.id, personaIds));
      updatedPersonas += personaIds.length;
    }
  }

  if (audit) {
    await recordAdminAction({
      ...audit,
      action: "sigefanb.sync_all",
      targetType: "sigefanb",
      targetId: null,
      targetLabel: "Sincronización masiva SIGEFANB",
      metadata: {
        totalCedulas: uniqueCedulas.size,
        updatedProfiles,
        updatedPersonas,
        notFound,
      },
    }).catch(() => {});
  }

  return {
    degraded: false,
    updatedProfiles,
    updatedPersonas,
    notFound,
    syncedAt: now.toISOString(),
  };
}
