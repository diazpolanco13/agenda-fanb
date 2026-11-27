import { and, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../database";
import { ajusteInstitucionalTable } from "../database/schema";
import {
  getRawAjustesMap,
  invalidateInstitutionalSettings,
} from "../institucion/service";
import type { SemaforoUnidadUmbrales } from "./calculo";

export const SEMAFORO_UNIDAD_CLAVES = {
  VERDE_MIN_PCT: "semaforo_unidad.verde_min_pct",
  AMBAR_MIN_PCT: "semaforo_unidad.ambar_min_pct",
  AMBAR_DIAS_ATRASO: "semaforo_unidad.ambar_dias_atraso",
  ROJO_DIAS_ATRASO: "semaforo_unidad.rojo_dias_atraso",
  ROJO_MIN_VENCIDAS: "semaforo_unidad.rojo_min_vencidas",
} as const;

export const ALL_SEMAFORO_UNIDAD_CLAVES = Object.values(SEMAFORO_UNIDAD_CLAVES);

// Fallback estructural mínimo si la BD no contiene las filas (p. ej. entorno sin semilla 0084).
const FALLBACK_UMBRALES: SemaforoUnidadUmbrales = {
  verdeMinPct: 80,
  ambarMinPct: 50,
  ambarDiasAtraso: 1,
  rojoDiasAtraso: 5,
  rojoMinVencidas: 2,
};

export type SemaforoConfigOrigen = "espacio" | "institucion" | "defecto";

export type SemaforoUnidadConfigResult = {
  umbrales: SemaforoUnidadUmbrales;
  origen: SemaforoConfigOrigen;
};

function readBoundedInt(
  map: ReadonlyMap<string, unknown>,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!map.has(key)) return fallback;
  const raw = map.get(key);
  const parsed =
    typeof raw === "number"
      ? raw
      : typeof raw === "string"
        ? Number(raw)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

export async function getSemaforoUnidadesConfig(
  workspaceId?: string | null,
): Promise<SemaforoUnidadConfigResult> {
  const [mergedMap, wsOverrideRows] = await Promise.all([
    getRawAjustesMap(workspaceId),
    workspaceId
      ? db
          .select({ clave: ajusteInstitucionalTable.clave })
          .from(ajusteInstitucionalTable)
          .where(
            and(
              eq(ajusteInstitucionalTable.workspaceId, workspaceId),
              eq(ajusteInstitucionalTable.activo, true),
              inArray(
                ajusteInstitucionalTable.clave,
                ALL_SEMAFORO_UNIDAD_CLAVES,
              ),
            ),
          )
      : Promise.resolve([]),
  ]);

  const verdeMinPct = readBoundedInt(
    mergedMap,
    SEMAFORO_UNIDAD_CLAVES.VERDE_MIN_PCT,
    FALLBACK_UMBRALES.verdeMinPct,
    0,
    100,
  );
  const rawAmbarMinPct = readBoundedInt(
    mergedMap,
    SEMAFORO_UNIDAD_CLAVES.AMBAR_MIN_PCT,
    FALLBACK_UMBRALES.ambarMinPct,
    0,
    100,
  );
  const ambarMinPct = Math.min(rawAmbarMinPct, verdeMinPct);
  const ambarDiasAtraso = readBoundedInt(
    mergedMap,
    SEMAFORO_UNIDAD_CLAVES.AMBAR_DIAS_ATRASO,
    FALLBACK_UMBRALES.ambarDiasAtraso,
    0,
    365,
  );
  const rawRojoDiasAtraso = readBoundedInt(
    mergedMap,
    SEMAFORO_UNIDAD_CLAVES.ROJO_DIAS_ATRASO,
    FALLBACK_UMBRALES.rojoDiasAtraso,
    0,
    365,
  );
  const rojoDiasAtraso =
    rawRojoDiasAtraso === 0 ? 0 : Math.max(rawRojoDiasAtraso, ambarDiasAtraso);
  const rojoMinVencidas = readBoundedInt(
    mergedMap,
    SEMAFORO_UNIDAD_CLAVES.ROJO_MIN_VENCIDAS,
    FALLBACK_UMBRALES.rojoMinVencidas,
    0,
    999,
  );

  const hasAnyInDb = ALL_SEMAFORO_UNIDAD_CLAVES.some((k) => mergedMap.has(k));
  const origen: SemaforoConfigOrigen =
    wsOverrideRows.length > 0
      ? "espacio"
      : hasAnyInDb
        ? "institucion"
        : "defecto";

  return {
    umbrales: {
      verdeMinPct,
      ambarMinPct,
      ambarDiasAtraso,
      rojoDiasAtraso,
      rojoMinVencidas,
    },
    origen,
  };
}

export async function upsertSemaforoUnidadesConfig(
  workspaceId: string,
  umbrales: SemaforoUnidadUmbrales,
  userId: string,
): Promise<SemaforoUnidadConfigResult> {
  if (umbrales.ambarMinPct > umbrales.verdeMinPct) {
    throw new HTTPException(400, {
      message:
        "El porcentaje mínimo de ámbar no puede superar al porcentaje mínimo de verde.",
    });
  }
  if (
    umbrales.rojoDiasAtraso > 0 &&
    umbrales.ambarDiasAtraso > umbrales.rojoDiasAtraso
  ) {
    throw new HTTPException(400, {
      message:
        "Los días de atraso para ámbar no pueden superar los días de atraso para rojo.",
    });
  }

  const entries: Array<{
    clave: string;
    valor: number;
    descripcion: string;
    orden: number;
  }> = [
    {
      clave: SEMAFORO_UNIDAD_CLAVES.VERDE_MIN_PCT,
      valor: Math.max(0, Math.min(100, Math.round(umbrales.verdeMinPct))),
      descripcion:
        "Porcentaje mínimo de cumplimiento promedio para semáforo verde por gran unidad",
      orden: 160,
    },
    {
      clave: SEMAFORO_UNIDAD_CLAVES.AMBAR_MIN_PCT,
      valor: Math.max(0, Math.min(100, Math.round(umbrales.ambarMinPct))),
      descripcion:
        "Porcentaje mínimo de cumplimiento promedio para semáforo ámbar (inferior es rojo)",
      orden: 170,
    },
    {
      clave: SEMAFORO_UNIDAD_CLAVES.AMBAR_DIAS_ATRASO,
      valor: Math.max(0, Math.min(365, Math.round(umbrales.ambarDiasAtraso))),
      descripcion:
        "Días de atraso en orden vencida que degrada el semáforo de la unidad a ámbar",
      orden: 180,
    },
    {
      clave: SEMAFORO_UNIDAD_CLAVES.ROJO_DIAS_ATRASO,
      valor: Math.max(0, Math.min(365, Math.round(umbrales.rojoDiasAtraso))),
      descripcion:
        "Días de atraso en orden vencida que dispara semáforo rojo en la unidad",
      orden: 190,
    },
    {
      clave: SEMAFORO_UNIDAD_CLAVES.ROJO_MIN_VENCIDAS,
      valor: Math.max(0, Math.min(999, Math.round(umbrales.rojoMinVencidas))),
      descripcion:
        "Cantidad mínima de órdenes vencidas abiertas que dispara semáforo rojo (0 desactiva)",
      orden: 200,
    },
  ];

  await db.transaction(async (tx) => {
    for (const entry of entries) {
      const [existing] = await tx
        .select({ id: ajusteInstitucionalTable.id })
        .from(ajusteInstitucionalTable)
        .where(
          and(
            eq(ajusteInstitucionalTable.workspaceId, workspaceId),
            eq(ajusteInstitucionalTable.clave, entry.clave),
          ),
        )
        .limit(1);

      if (existing) {
        await tx
          .update(ajusteInstitucionalTable)
          .set({
            tipo: "numero",
            valor: entry.valor,
            activo: true,
            updatedBy: userId,
            updatedAt: new Date(),
          })
          .where(eq(ajusteInstitucionalTable.id, existing.id));
      } else {
        await tx.insert(ajusteInstitucionalTable).values({
          workspaceId,
          clave: entry.clave,
          tipo: "numero",
          valor: entry.valor,
          descripcion: entry.descripcion,
          orden: entry.orden,
          activo: true,
          updatedBy: userId,
        });
      }
    }
  });

  invalidateInstitutionalSettings();
  return getSemaforoUnidadesConfig(workspaceId);
}
