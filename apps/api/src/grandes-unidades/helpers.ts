import { asc, eq, inArray, and, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import {
  canAccessConfidentialTask,
  canViewConfidentialInWorkspace,
} from "../confidentiality/access";
import db from "../database";
import {
  ejeAccionTable,
  estadoAvanceUnidadTable,
  granUnidadTable,
  projectTable,
  tareaUnidadTable,
  taskTable,
} from "../database/schema";
import { nullableResponseTimestamp, responseTimestamp, z } from "../openapi";
import { isRestrictedResponsable } from "../utils/is-restricted-responsable";

type DbExecutor = Pick<typeof db, "select">;

export const granUnidadResponseSchema = z
  .object({
    id: z.string(),
    workspaceId: z.string(),
    nombre: z.string(),
    sigla: z.string(),
    color: z.string(),
    insignia: z.string().nullable(),
    orden: z.number().int(),
    archivadaEn: nullableResponseTimestamp,
    createdAt: responseTimestamp,
    updatedAt: responseTimestamp,
  })
  .openapi("GranUnidad");

export const ejeAccionResponseSchema = z
  .object({
    id: z.string(),
    workspaceId: z.string(),
    nombre: z.string(),
    descripcion: z.string().nullable(),
    color: z.string(),
    orden: z.number().int(),
    archivadoEn: nullableResponseTimestamp,
    createdAt: responseTimestamp,
    updatedAt: responseTimestamp,
  })
  .openapi("EjeAccion");

export const estadoAvanceUnidadResponseSchema = z
  .object({
    id: z.string(),
    workspaceId: z.string(),
    nombre: z.string(),
    color: z.string(),
    cuentaComoCumplido: z.boolean(),
    excluirDePromedio: z.boolean(),
    porcentajePorDefecto: z.number().int().nullable(),
    orden: z.number().int(),
    archivadoEn: nullableResponseTimestamp,
    createdAt: responseTimestamp,
    updatedAt: responseTimestamp,
  })
  .openapi("EstadoAvanceUnidad");

export const objetivoMinisterialSchema = z
  .object({
    id: z.string(),
    workspaceId: z.string(),
    projectId: z.string().nullable(),
    ejeId: z.string().nullable(),
    ejeAccion: z.string(),
    ejeColor: z.string().nullable().optional(),
    objetivo: z.string(),
    orden: z.number().int(),
    archivadoEn: nullableResponseTimestamp,
    createdAt: responseTimestamp,
    updatedAt: responseTimestamp,
  })
  .openapi("ObjetivoMinisterial");

export const taskUnidadSummarySchema = z
  .object({
    granUnidadId: z.string(),
    nombre: z.string(),
    sigla: z.string(),
    color: z.string(),
    insignia: z.string().nullable(),
    orden: z.number().int(),
    estadoId: z.string().nullable(),
    estadoNombre: z.string().nullable(),
    estadoColor: z.string().nullable(),
    cuentaComoCumplido: z.boolean(),
    excluirDePromedio: z.boolean(),
    porcentaje: z.number().int().min(0).max(100),
    nota: z.string().nullable(),
    actualizadoEn: responseTimestamp,
  })
  .openapi("TaskUnidadSummary");

export const csvImportResultSchema = z
  .object({
    inserted: z.number().int(),
    updated: z.number().int(),
    skipped: z.number().int(),
    errors: z.array(
      z.object({
        line: z.number().int(),
        message: z.string(),
      }),
    ),
  })
  .openapi("CsvImportResult");

export type TaskUnidadSummary = {
  granUnidadId: string;
  nombre: string;
  sigla: string;
  color: string;
  insignia: string | null;
  orden: number;
  estadoId: string | null;
  estadoNombre: string | null;
  estadoColor: string | null;
  cuentaComoCumplido: boolean;
  excluirDePromedio: boolean;
  porcentaje: number;
  nota: string | null;
  actualizadoEn: Date;
};

/**
 * Devuelve el estado inicial por defecto del catálogo dinámico del workspace (si existe).
 */
export async function getDefaultEstadoInicial(
  workspaceId: string,
  executor: DbExecutor = db,
) {
  const rows = await executor
    .select()
    .from(estadoAvanceUnidadTable)
    .where(
      and(
        eq(estadoAvanceUnidadTable.workspaceId, workspaceId),
        isNull(estadoAvanceUnidadTable.archivadoEn),
      ),
    )
    .orderBy(
      asc(estadoAvanceUnidadTable.orden),
      asc(estadoAvanceUnidadTable.nombre),
    );

  return (
    rows.find((r) => !r.cuentaComoCumplido && !r.excluirDePromedio) ??
    rows[0] ??
    null
  );
}

/**
 * Carga en batch las Grandes Unidades asignadas por tarea con el estado referenciado por FK.
 */
export async function getTaskUnidadesMap(
  taskIds: ReadonlyArray<string>,
): Promise<Map<string, TaskUnidadSummary[]>> {
  const result = new Map<string, TaskUnidadSummary[]>();
  const uniqueIds = [...new Set(taskIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return result;
  }

  const rows = await db
    .select({
      taskId: tareaUnidadTable.taskId,
      granUnidadId: granUnidadTable.id,
      nombre: granUnidadTable.nombre,
      sigla: granUnidadTable.sigla,
      color: granUnidadTable.color,
      insignia: granUnidadTable.insignia,
      orden: granUnidadTable.orden,
      estadoId: tareaUnidadTable.estadoId,
      estadoLegacy: tareaUnidadTable.estado,
      estadoNombre: estadoAvanceUnidadTable.nombre,
      estadoColor: estadoAvanceUnidadTable.color,
      cuentaComoCumplido: estadoAvanceUnidadTable.cuentaComoCumplido,
      excluirDePromedio: estadoAvanceUnidadTable.excluirDePromedio,
      porcentaje: tareaUnidadTable.porcentaje,
      nota: tareaUnidadTable.nota,
      actualizadoEn: tareaUnidadTable.actualizadoEn,
    })
    .from(tareaUnidadTable)
    .innerJoin(
      granUnidadTable,
      eq(tareaUnidadTable.granUnidadId, granUnidadTable.id),
    )
    .leftJoin(
      estadoAvanceUnidadTable,
      eq(tareaUnidadTable.estadoId, estadoAvanceUnidadTable.id),
    )
    .where(inArray(tareaUnidadTable.taskId, uniqueIds))
    .orderBy(asc(granUnidadTable.orden), asc(granUnidadTable.nombre));

  for (const row of rows) {
    const list = result.get(row.taskId) ?? [];
    list.push({
      granUnidadId: row.granUnidadId,
      nombre: row.nombre,
      sigla: row.sigla,
      color: row.color,
      insignia: row.insignia ?? null,
      orden: row.orden,
      estadoId: row.estadoId ?? null,
      estadoNombre: row.estadoNombre ?? (row.estadoLegacy || null),
      estadoColor: row.estadoColor ?? null,
      cuentaComoCumplido: Boolean(row.cuentaComoCumplido),
      excluirDePromedio: Boolean(row.excluirDePromedio),
      porcentaje: row.porcentaje,
      nota: row.nota ?? null,
      actualizadoEn: row.actualizadoEn,
    });
    result.set(row.taskId, list);
  }

  return result;
}

/**
 * Verifica que la tarea exista en el workspace y que el usuario tenga acceso
 * confidencial y operativo sobre ella.
 */
export async function assertTaskAccessibleAndEditable(
  taskId: string,
  userId: string,
  workspaceId: string,
) {
  const [row] = await db
    .select({
      task: taskTable,
      projectConfidentiality: projectTable.confidentialityLevel,
      projectWorkspaceId: projectTable.workspaceId,
    })
    .from(taskTable)
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .where(eq(taskTable.id, taskId))
    .limit(1);

  if (!row || row.projectWorkspaceId !== workspaceId) {
    throw new HTTPException(404, { message: "Tarea no encontrada." });
  }

  const [hasRoleAccess, restrictedResponsable] = await Promise.all([
    canViewConfidentialInWorkspace(userId, workspaceId),
    isRestrictedResponsable(userId, workspaceId),
  ]);

  if (
    !canAccessConfidentialTask({
      userId,
      taskConfidentiality: row.task.confidentialityLevel,
      projectConfidentiality: row.projectConfidentiality,
      assigneeId: row.task.userId,
      createdBy: row.task.createdBy,
      hasRoleAccess,
    })
  ) {
    throw new HTTPException(403, {
      message: "No tienes acceso a esta tarea confidencial.",
    });
  }

  if (restrictedResponsable && row.task.userId !== userId) {
    throw new HTTPException(403, {
      message: "Solo puedes operar sobre las tareas asignadas a tu cargo.",
    });
  }

  return row.task;
}

export async function resolveEjeByIdInWorkspace(
  ejeId: string,
  workspaceId: string,
  executor: DbExecutor = db,
) {
  const [eje] = await executor
    .select()
    .from(ejeAccionTable)
    .where(
      and(
        eq(ejeAccionTable.id, ejeId),
        eq(ejeAccionTable.workspaceId, workspaceId),
      ),
    )
    .limit(1);
  if (!eje) {
    throw new HTTPException(404, { message: "Eje de acción no encontrado" });
  }
  return eje;
}
