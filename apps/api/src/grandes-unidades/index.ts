import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import {
  canViewConfidentialInWorkspace,
  taskConfidentialitySqlFilter,
} from "../confidentiality/access";
import db from "../database";
import {
  columnTable,
  ejeAccionTable,
  estadoAvanceUnidadTable,
  granUnidadTable,
  militarPerfilTable,
  objetivoMinisterialTable,
  personaSigefanbTable,
  projectTable,
  tareaUnidadTable,
  taskTable,
  userTable,
} from "../database/schema";
import { publishEvent } from "../events";
import {
  abreviarGrado,
  resolveMilitarySummaryMeta,
} from "../executive/rank-abbrev";
import {
  apiRouter,
  type BaseVariables,
  createRoute,
  errorResponse,
  jsonResponse,
  nullableResponseTimestamp,
  z,
} from "../openapi";
import { assertProjectAccess } from "../project-access/assert-project-access";
import { isRestrictedResponsable } from "../utils/is-restricted-responsable";
import { requireUserSession } from "../utils/require-user-session";
import { requireWorkspacePermission } from "../utils/require-workspace-permission";
import { validateWorkspaceAccess } from "../utils/validate-workspace-access";
import { workspaceAccess } from "../utils/workspace-access-middleware";
import {
  calcularPorcentajeOrden,
  calcularTotalesPorUnidad,
  normalizePorcentajeConEstado,
} from "./calculo";
import {
  ejesRouter,
  estadosRouter,
  isUniqueConstraintError,
  objetivosRouter,
} from "./catalogos-routes";
import { parseCsvOptionalInt, parseCsvText, pickCsvField } from "./csv";
import { seguimientoRouter, semaforoConfigRouter } from "./seguimiento-routes";
import {
  assertTaskAccessibleAndEditable,
  csvImportResultSchema,
  ejeAccionResponseSchema,
  estadoAvanceUnidadResponseSchema,
  getDefaultEstadoInicial,
  getTaskUnidadesMap,
  granUnidadResponseSchema,
  objetivoMinisterialSchema,
  resolveEjeByIdInWorkspace,
  taskUnidadSummarySchema,
} from "./helpers";

function granUnidadAccessFromParam(idKey = "id") {
  return async (c: Context, next: Next) => {
    const userId = c.get("userId");
    if (!userId) {
      throw new HTTPException(401, { message: "Unauthorized" });
    }
    const id = c.req.param(idKey);
    if (!id) {
      throw new HTTPException(400, { message: "ID de Gran Unidad requerido" });
    }
    const [row] = await db
      .select({ workspaceId: granUnidadTable.workspaceId })
      .from(granUnidadTable)
      .where(eq(granUnidadTable.id, id))
      .limit(1);
    if (!row) {
      throw new HTTPException(404, { message: "Gran unidad no encontrada" });
    }
    await validateWorkspaceAccess(
      userId,
      row.workspaceId,
      c.get("apiKey")?.id,
      {
        notFoundMessage: "Gran unidad no encontrada",
      },
    );
    c.set("workspaceId", row.workspaceId);
    return next();
  };
}

const listGrandesUnidadesRoute = createRoute({
  method: "get",
  operationId: "listarGrandesUnidades",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Listar Grandes Unidades y catálogos del espacio de trabajo",
  middleware: [
    requireUserSession,
    workspaceAccess.fromQuery(),
    requireWorkspacePermission({ task: ["read"] }),
  ] as const,
  request: {
    query: z.object({
      workspaceId: z.string().min(1),
      includeArchived: z.enum(["true", "false"]).optional(),
    }),
  },
  responses: {
    200: jsonResponse(
      "Catálogo de Grandes Unidades, ejes y estados de avance",
      z.object({
        unidades: z.array(granUnidadResponseSchema),
        ejes: z.array(ejeAccionResponseSchema),
        estados: z.array(estadoAvanceUnidadResponseSchema),
      }),
    ),
    403: errorResponse("Permisos insuficientes"),
  },
});

const createGranUnidadRoute = createRoute({
  method: "post",
  operationId: "crearGranUnidad",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Crear Gran Unidad en el espacio de trabajo",
  middleware: [
    requireUserSession,
    workspaceAccess.fromBody(),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            workspaceId: z.string().min(1),
            nombre: z.string().trim().min(1).max(120),
            sigla: z.string().trim().min(1).max(24),
            color: z.string().trim().min(1).max(32).optional(),
            insignia: z.string().trim().max(255).nullable().optional(),
            orden: z.number().int().min(0).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Gran Unidad creada", granUnidadResponseSchema),
    400: errorResponse("Solicitud inválida"),
    403: errorResponse("Permisos insuficientes"),
    409: errorResponse("Sigla duplicada en el espacio de trabajo"),
  },
});

const reordenarGrandesUnidadesRoute = createRoute({
  method: "post",
  operationId: "reordenarGrandesUnidades",
  path: "/reordenar",
  tags: ["GrandesUnidades"],
  summary: "Reordenar Grandes Unidades del espacio de trabajo",
  middleware: [
    requireUserSession,
    workspaceAccess.fromBody(),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            workspaceId: z.string().min(1),
            orderedIds: z.array(z.string().min(1)).min(1),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Orden actualizado",
      z.object({ ok: z.boolean(), updated: z.number().int() }),
    ),
    403: errorResponse("Permisos insuficientes"),
  },
});

const importarGrandesUnidadesCsvRoute = createRoute({
  method: "post",
  operationId: "importarGrandesUnidadesCsv",
  path: "/importar",
  tags: ["GrandesUnidades"],
  summary: "Importar Grandes Unidades desde CSV",
  middleware: [
    requireUserSession,
    workspaceAccess.fromBody(),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            workspaceId: z.string().min(1),
            csv: z.string().min(1).max(500_000),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Resultado de importación CSV", csvImportResultSchema),
    400: errorResponse("CSV inválido"),
    403: errorResponse("Permisos insuficientes"),
  },
});

const taskUnidadesResponseSchema = z
  .object({
    taskId: z.string(),
    unidades: z.array(taskUnidadSummarySchema),
    completadoPct: z.number().int().nullable(),
    faltantePct: z.number().int().nullable(),
    aplicables: z.number().int(),
    cumplidas: z.number().int(),
  })
  .openapi("TaskUnidadesResponse");

const updateTaskUnidadCellResponseSchema = z
  .object({
    taskId: z.string(),
    celda: taskUnidadSummarySchema,
    unidades: z.array(taskUnidadSummarySchema),
    completadoPct: z.number().int().nullable(),
    faltantePct: z.number().int().nullable(),
    aplicables: z.number().int(),
    cumplidas: z.number().int(),
  })
  .openapi("UpdateTaskUnidadCellResponse");

const getTaskUnidadesRoute = createRoute({
  method: "get",
  operationId: "obtenerUnidadesDeTarea",
  path: "/tarea/{taskId}",
  tags: ["GrandesUnidades"],
  summary: "Obtener Grandes Unidades asignadas a una tarea/orden",
  middleware: [
    requireUserSession,
    workspaceAccess.fromTaskId("taskId"),
    requireWorkspacePermission({ task: ["read"] }),
  ] as const,
  request: {
    params: z.object({ taskId: z.string().min(1) }),
  },
  responses: {
    200: jsonResponse(
      "Unidades asignadas y porcentaje global",
      taskUnidadesResponseSchema,
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Tarea no encontrada"),
  },
});

const syncTaskUnidadesRoute = createRoute({
  method: "put",
  operationId: "sincronizarUnidadesDeTarea",
  path: "/tarea/{taskId}",
  tags: ["GrandesUnidades"],
  summary: "Sincronizar Grandes Unidades asignadas a una tarea/orden",
  middleware: [
    requireUserSession,
    workspaceAccess.fromTaskId("taskId"),
    requireWorkspacePermission({ task: ["update"] }),
  ] as const,
  request: {
    params: z.object({ taskId: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            granUnidadIds: z.array(z.string().min(1)).max(100),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Unidades sincronizadas y porcentaje global",
      taskUnidadesResponseSchema,
    ),
    400: errorResponse("Unidades inválidas para este espacio de trabajo"),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Tarea no encontrada"),
  },
});

const upsertTaskUnidadCellRoute = createRoute({
  method: "patch",
  operationId: "actualizarCeldaTareaUnidad",
  path: "/tarea/{taskId}/unidad/{granUnidadId}",
  tags: ["GrandesUnidades"],
  summary: "Actualizar estado y porcentaje de una unidad en una tarea/orden",
  middleware: [
    requireUserSession,
    workspaceAccess.fromTaskId("taskId"),
    requireWorkspacePermission({ task: ["update"] }),
  ] as const,
  request: {
    params: z.object({
      taskId: z.string().min(1),
      granUnidadId: z.string().min(1),
    }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            estadoId: z.string().min(1).nullable().optional(),
            porcentaje: z.number().int().min(0).max(100).optional(),
            nota: z.string().max(1000).nullable().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Celda actualizada y porcentaje global recalculado",
      updateTaskUnidadCellResponseSchema,
    ),
    400: errorResponse("Gran unidad o estado inválido"),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Tarea, Gran Unidad o estado no encontrado"),
  },
});

const deleteTaskUnidadCellRoute = createRoute({
  method: "delete",
  operationId: "eliminarCeldaTareaUnidad",
  path: "/tarea/{taskId}/unidad/{granUnidadId}",
  tags: ["GrandesUnidades"],
  summary: "Desasignar una Gran Unidad de una tarea/orden",
  middleware: [
    requireUserSession,
    workspaceAccess.fromTaskId("taskId"),
    requireWorkspacePermission({ task: ["update"] }),
  ] as const,
  request: {
    params: z.object({
      taskId: z.string().min(1),
      granUnidadId: z.string().min(1),
    }),
  },
  responses: {
    200: jsonResponse(
      "Unidad desasignada y porcentaje global recalculado",
      taskUnidadesResponseSchema,
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Tarea no encontrada"),
  },
});

const updateTaskClasificacionRoute = createRoute({
  method: "patch",
  operationId: "actualizarClasificacionTarea",
  path: "/tarea/{taskId}/clasificacion",
  tags: ["GrandesUnidades"],
  summary: "Actualizar eje de acción y objetivo estratégico de una tarea/orden",
  middleware: [
    requireUserSession,
    workspaceAccess.fromTaskId("taskId"),
    requireWorkspacePermission({ task: ["update"] }),
  ] as const,
  request: {
    params: z.object({ taskId: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            ejeId: z.string().min(1).nullable().optional(),
            objetivoId: z.string().min(1).nullable().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Clasificación actualizada",
      z.object({
        taskId: z.string(),
        ejeId: z.string().nullable(),
        objetivoId: z.string().nullable(),
        ejeAccion: z.string().nullable(),
        objetivoEstrategico: z.string().nullable(),
      }),
    ),
    400: errorResponse("Objetivo o eje incompatible con la tarea"),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Tarea, eje u objetivo no encontrado"),
  },
});

const matrizResponsableSchema = z.object({
  userId: z.string().nullable(),
  personaId: z.string().nullable(),
  esExterno: z.boolean(),
  name: z.string(),
  nombres: z.string().nullable().optional(),
  apellidos: z.string().nullable().optional(),
  fotoUrl: z.string().nullable(),
  grado: z.string().nullable(),
  gradoCorto: z.string().nullable(),
  insignia: z.string().nullable(),
  categoria: z.string().nullable().optional(),
  componente: z.string().nullable(),
  unidad: z.string().nullable(),
  cedula: z.string().nullable().optional(),
  nacionalidad: z.string().nullable().optional(),
  cargo: z.string().nullable().optional(),
  telefono: z.string().nullable().optional(),
  correo: z.string().nullable().optional(),
});

const matrizFilaSchema = z.object({
  id: z.string(),
  number: z.number().nullable(),
  title: z.string(),
  status: z.string(),
  statusName: z.string().nullable(),
  isFinal: z.boolean(),
  priority: z.string(),
  dueDate: nullableResponseTimestamp,
  isOrder: z.boolean(),
  orderFolio: z.string().nullable(),
  orderClosureStatus: z.string(),
  ejeId: z.string().nullable(),
  ejeAccion: z.string().nullable(),
  objetivoId: z.string().nullable(),
  objetivoEstrategico: z.string().nullable(),
  responsable: matrizResponsableSchema.nullable(),
  unidades: z.array(taskUnidadSummarySchema),
  completadoPct: z.number().int().nullable(),
  faltantePct: z.number().int().nullable(),
});

const totalPorUnidadSchema = z.object({
  granUnidadId: z.string(),
  nombre: z.string(),
  sigla: z.string(),
  color: z.string(),
  orden: z.number().int(),
  totalAsignadas: z.number().int(),
  completadas: z.number().int(),
  noCompletadas: z.number().int(),
  porcentajePromedio: z.number().int().nullable(),
});

const matrizObjetivosResponseSchema = z
  .object({
    project: z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      workspaceId: z.string(),
    }),
    unidades: z.array(granUnidadResponseSchema),
    ejes: z.array(ejeAccionResponseSchema),
    objetivos: z.array(objetivoMinisterialSchema),
    estados: z.array(estadoAvanceUnidadResponseSchema),
    filas: z.array(matrizFilaSchema),
    totalesPorUnidad: z.array(totalPorUnidadSchema),
    resumenGlobal: z.object({
      totalTareas: z.number().int(),
      totalOrdenes: z.number().int(),
      conUnidades: z.number().int(),
      sinUnidades: z.number().int(),
      completadoPromedioPct: z.number().int().nullable(),
      unidadesActivas: z.number().int(),
    }),
  })
  .openapi("MatrizObjetivosResponse");

const getMatrizProyectoRoute = createRoute({
  method: "get",
  operationId: "obtenerMatrizObjetivosProyecto",
  path: "/matriz/{projectId}",
  tags: ["GrandesUnidades"],
  summary: "Obtener matriz de objetivos ministeriales vs Grandes Unidades",
  middleware: [
    requireUserSession,
    workspaceAccess.fromProject("projectId"),
    requireWorkspacePermission({ project: ["read"], task: ["read"] }),
  ] as const,
  request: {
    params: z.object({ projectId: z.string().min(1) }),
    query: z.object({
      onlyOrders: z.enum(["true", "false"]).optional(),
      ejeId: z.string().optional(),
      granUnidadId: z.string().optional(),
      search: z.string().optional(),
    }),
  },
  responses: {
    200: jsonResponse(
      "Matriz de seguimiento por objetivos y Grandes Unidades",
      matrizObjetivosResponseSchema,
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Proyecto no encontrado"),
  },
});

const updateGranUnidadRoute = createRoute({
  method: "patch",
  operationId: "actualizarGranUnidad",
  path: "/{id}",
  tags: ["GrandesUnidades"],
  summary: "Actualizar datos de una Gran Unidad",
  middleware: [
    requireUserSession,
    granUnidadAccessFromParam("id"),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            nombre: z.string().trim().min(1).max(120).optional(),
            sigla: z.string().trim().min(1).max(24).optional(),
            color: z.string().trim().min(1).max(32).optional(),
            insignia: z.string().trim().max(255).nullable().optional(),
            orden: z.number().int().min(0).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Gran Unidad actualizada", granUnidadResponseSchema),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Gran Unidad no encontrada"),
    409: errorResponse("Sigla duplicada en el espacio de trabajo"),
  },
});

const archivarGranUnidadRoute = createRoute({
  method: "post",
  operationId: "archivarGranUnidad",
  path: "/{id}/archivar",
  tags: ["GrandesUnidades"],
  summary: "Archivar o restaurar una Gran Unidad",
  middleware: [
    requireUserSession,
    granUnidadAccessFromParam("id"),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            archivada: z.boolean(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Estado de archivo actualizado",
      granUnidadResponseSchema,
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Gran Unidad no encontrada"),
  },
});

const deleteGranUnidadRoute = createRoute({
  method: "delete",
  operationId: "eliminarGranUnidad",
  path: "/{id}",
  tags: ["GrandesUnidades"],
  summary: "Archivar o eliminar una Gran Unidad",
  middleware: [
    requireUserSession,
    granUnidadAccessFromParam("id"),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    query: z.object({ hard: z.enum(["true", "false"]).optional() }),
  },
  responses: {
    200: jsonResponse(
      "Gran Unidad archivada o eliminada",
      z.object({ ok: z.boolean(), id: z.string(), deleted: z.boolean() }),
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Gran Unidad no encontrada"),
  },
});

async function buildTaskUnidadesResponse(taskId: string) {
  const map = await getTaskUnidadesMap([taskId]);
  const unidades = map.get(taskId) ?? [];
  const pct = calcularPorcentajeOrden(unidades);
  return {
    taskId,
    unidades,
    ...pct,
  };
}

export const grandesUnidades = apiRouter<
  BaseVariables & { workspaceId: string }
>()
  .openapi(listGrandesUnidadesRoute, async (c) => {
    const { workspaceId, includeArchived } = c.req.valid("query");
    const guCond = [eq(granUnidadTable.workspaceId, workspaceId)];
    const ejeCond = [eq(ejeAccionTable.workspaceId, workspaceId)];
    const estCond = [eq(estadoAvanceUnidadTable.workspaceId, workspaceId)];

    if (includeArchived !== "true") {
      guCond.push(isNull(granUnidadTable.archivadaEn));
      ejeCond.push(isNull(ejeAccionTable.archivadoEn));
      estCond.push(isNull(estadoAvanceUnidadTable.archivadoEn));
    }

    const [unidades, ejes, estados] = await Promise.all([
      db
        .select()
        .from(granUnidadTable)
        .where(and(...guCond))
        .orderBy(asc(granUnidadTable.orden), asc(granUnidadTable.nombre)),
      db
        .select()
        .from(ejeAccionTable)
        .where(and(...ejeCond))
        .orderBy(asc(ejeAccionTable.orden), asc(ejeAccionTable.nombre)),
      db
        .select()
        .from(estadoAvanceUnidadTable)
        .where(and(...estCond))
        .orderBy(
          asc(estadoAvanceUnidadTable.orden),
          asc(estadoAvanceUnidadTable.nombre),
        ),
    ]);

    return c.json({ unidades, ejes, estados }, 200);
  })
  .openapi(createGranUnidadRoute, async (c) => {
    const { workspaceId, nombre, sigla, color, insignia, orden } =
      c.req.valid("json");

    let resolvedOrden = orden;
    if (resolvedOrden === undefined) {
      const [maxRow] = await db
        .select({
          maxOrden: sql<number>`coalesce(max(${granUnidadTable.orden}), 0)`,
        })
        .from(granUnidadTable)
        .where(eq(granUnidadTable.workspaceId, workspaceId));
      resolvedOrden = Number(maxRow?.maxOrden ?? 0) + 1;
    }

    try {
      const [created] = await db
        .insert(granUnidadTable)
        .values({
          workspaceId,
          nombre,
          sigla,
          color: color || "#4B5D3A",
          insignia: insignia ?? null,
          orden: resolvedOrden,
        })
        .returning();

      if (!created) {
        throw new HTTPException(500, {
          message: "No se pudo crear la Gran Unidad",
        });
      }

      return c.json(created, 200);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new HTTPException(409, {
          message:
            "Ya existe una Gran Unidad con esa sigla en este espacio de trabajo.",
        });
      }
      throw error;
    }
  })
  .openapi(reordenarGrandesUnidadesRoute, async (c) => {
    const { workspaceId, orderedIds } = c.req.valid("json");
    const uniqueOrderedIds = [...new Set(orderedIds)];

    const updated = await db.transaction(async (tx) => {
      let countUpdated = 0;
      for (const [index, id] of uniqueOrderedIds.entries()) {
        const res = await tx
          .update(granUnidadTable)
          .set({ orden: index + 1 })
          .where(
            and(
              eq(granUnidadTable.id, id),
              eq(granUnidadTable.workspaceId, workspaceId),
            ),
          )
          .returning({ id: granUnidadTable.id });
        countUpdated += res.length;
      }
      return countUpdated;
    });

    return c.json({ ok: true, updated }, 200);
  })
  .openapi(importarGrandesUnidadesCsvRoute, async (c) => {
    const { workspaceId, csv } = c.req.valid("json");
    const parsed = parseCsvText(csv);
    if (parsed.headers.length === 0) {
      throw new HTTPException(400, {
        message: "El CSV de unidades está vacío o no tiene encabezados.",
      });
    }

    const existing = await db
      .select()
      .from(granUnidadTable)
      .where(eq(granUnidadTable.workspaceId, workspaceId));
    const bySigla = new Map(
      existing.map((u) => [u.sigla.trim().toLowerCase(), u]),
    );
    let nextOrden = existing.reduce((max, u) => Math.max(max, u.orden), 0);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const errors: Array<{ line: number; message: string }> = [];

    for (const row of parsed.rows) {
      const nombre = pickCsvField(row.record, ["nombre", "name", "unidad"]);
      const sigla = pickCsvField(row.record, [
        "sigla",
        "codigo",
        "abreviatura",
        "code",
      ]);
      if (!nombre || !sigla) {
        errors.push({
          line: row.lineNumber,
          message: "Se requieren las columnas nombre y sigla.",
        });
        skipped += 1;
        continue;
      }

      const color = pickCsvField(row.record, ["color"]) || "#4B5D3A";
      const insignia = pickCsvField(row.record, ["insignia"]) || null;
      const ordenRaw = parseCsvOptionalInt(
        pickCsvField(row.record, ["orden", "order"]),
      );

      const match = bySigla.get(sigla.toLowerCase());
      if (match) {
        const [saved] = await db
          .update(granUnidadTable)
          .set({
            nombre,
            sigla,
            color,
            ...(insignia !== null ? { insignia } : {}),
            ...(ordenRaw !== null ? { orden: ordenRaw } : {}),
            archivadaEn: null,
          })
          .where(eq(granUnidadTable.id, match.id))
          .returning();
        if (saved) bySigla.set(sigla.toLowerCase(), saved);
        updated += 1;
      } else {
        nextOrden += 1;
        const [created] = await db
          .insert(granUnidadTable)
          .values({
            workspaceId,
            nombre,
            sigla,
            color,
            insignia,
            orden: ordenRaw ?? nextOrden,
          })
          .returning();
        if (created) bySigla.set(sigla.toLowerCase(), created);
        inserted += 1;
      }
    }

    return c.json({ inserted, updated, skipped, errors }, 200);
  })
  .route("/ejes", ejesRouter)
  .route("/estados", estadosRouter)
  .route("/objetivos", objetivosRouter)
  .route("/seguimiento", seguimientoRouter)
  .route("/semaforo-config", semaforoConfigRouter)
  .openapi(getTaskUnidadesRoute, async (c) => {
    const { taskId } = c.req.valid("param");
    const userId = c.get("userId");
    const workspaceId = c.get("workspaceId");

    await assertTaskAccessibleAndEditable(taskId, userId, workspaceId);
    return c.json(await buildTaskUnidadesResponse(taskId), 200);
  })
  .openapi(syncTaskUnidadesRoute, async (c) => {
    const { taskId } = c.req.valid("param");
    const { granUnidadIds } = c.req.valid("json");
    const userId = c.get("userId");
    const workspaceId = c.get("workspaceId");

    const task = await assertTaskAccessibleAndEditable(
      taskId,
      userId,
      workspaceId,
    );

    const uniqueIds = [...new Set(granUnidadIds)];

    if (uniqueIds.length > 0) {
      const validUnits = await db
        .select({ id: granUnidadTable.id })
        .from(granUnidadTable)
        .where(
          and(
            eq(granUnidadTable.workspaceId, workspaceId),
            inArray(granUnidadTable.id, uniqueIds),
          ),
        );
      if (validUnits.length !== uniqueIds.length) {
        throw new HTTPException(400, {
          message:
            "Una o más Grandes Unidades no pertenecen a este espacio de trabajo.",
        });
      }
    }

    await db.transaction(async (tx) => {
      const [existing, defaultEstado] = await Promise.all([
        tx
          .select({
            id: tareaUnidadTable.id,
            granUnidadId: tareaUnidadTable.granUnidadId,
          })
          .from(tareaUnidadTable)
          .where(eq(tareaUnidadTable.taskId, taskId)),
        getDefaultEstadoInicial(workspaceId, tx),
      ]);

      const targetSet = new Set(uniqueIds);
      const existingSet = new Set(existing.map((row) => row.granUnidadId));

      const toDelete = existing
        .filter((row) => !targetSet.has(row.granUnidadId))
        .map((row) => row.id);
      if (toDelete.length > 0) {
        await tx
          .delete(tareaUnidadTable)
          .where(inArray(tareaUnidadTable.id, toDelete));
      }

      const toInsert = uniqueIds.filter((id) => !existingSet.has(id));
      if (toInsert.length > 0) {
        const defaultPct = normalizePorcentajeConEstado(defaultEstado);
        await tx.insert(tareaUnidadTable).values(
          toInsert.map((granUnidadId) => ({
            taskId,
            granUnidadId,
            estadoId: defaultEstado?.id ?? null,
            estado: defaultEstado?.nombre ?? "",
            porcentaje: defaultPct,
            actualizadoPor: userId,
          })),
        );
      }
    });

    await publishEvent("task.updated", {
      taskId,
      projectId: task.projectId,
      userId,
      type: "task_units_updated",
    });

    return c.json(await buildTaskUnidadesResponse(taskId), 200);
  })
  .openapi(upsertTaskUnidadCellRoute, async (c) => {
    const { taskId, granUnidadId } = c.req.valid("param");
    const body = c.req.valid("json");
    const userId = c.get("userId");
    const workspaceId = c.get("workspaceId");

    const task = await assertTaskAccessibleAndEditable(
      taskId,
      userId,
      workspaceId,
    );

    const [unidad] = await db
      .select({
        id: granUnidadTable.id,
        workspaceId: granUnidadTable.workspaceId,
      })
      .from(granUnidadTable)
      .where(eq(granUnidadTable.id, granUnidadId))
      .limit(1);

    if (!unidad) {
      throw new HTTPException(404, { message: "Gran Unidad no encontrada" });
    }
    if (unidad.workspaceId !== workspaceId) {
      throw new HTTPException(400, {
        message:
          "La Gran Unidad no pertenece al espacio de trabajo de la tarea.",
      });
    }

    let resolvedEstado: typeof estadoAvanceUnidadTable.$inferSelect | null =
      null;

    if (body.estadoId) {
      const [estadoRow] = await db
        .select()
        .from(estadoAvanceUnidadTable)
        .where(
          and(
            eq(estadoAvanceUnidadTable.id, body.estadoId),
            eq(estadoAvanceUnidadTable.workspaceId, workspaceId),
          ),
        )
        .limit(1);
      if (!estadoRow) {
        throw new HTTPException(404, {
          message: "Estado de avance no encontrado en este espacio.",
        });
      }
      resolvedEstado = estadoRow;
    } else if (body.estadoId === undefined) {
      resolvedEstado = await getDefaultEstadoInicial(workspaceId);
    }

    const porcentajeNormalizado = normalizePorcentajeConEstado(
      resolvedEstado,
      body.porcentaje,
    );

    await db
      .insert(tareaUnidadTable)
      .values({
        taskId,
        granUnidadId,
        estadoId: resolvedEstado?.id ?? null,
        estado: resolvedEstado?.nombre ?? "",
        porcentaje: porcentajeNormalizado,
        nota: body.nota !== undefined ? body.nota : null,
        actualizadoPor: userId,
      })
      .onConflictDoUpdate({
        target: [tareaUnidadTable.taskId, tareaUnidadTable.granUnidadId],
        set: {
          estadoId: resolvedEstado?.id ?? null,
          estado: resolvedEstado?.nombre ?? "",
          porcentaje: porcentajeNormalizado,
          ...(body.nota !== undefined ? { nota: body.nota } : {}),
          actualizadoPor: userId,
          actualizadoEn: new Date(),
        },
      });

    await publishEvent("task.updated", {
      taskId,
      projectId: task.projectId,
      userId,
      type: "task_unit_progress_updated",
    });

    const response = await buildTaskUnidadesResponse(taskId);
    const celda = response.unidades.find(
      (item) => item.granUnidadId === granUnidadId,
    );
    if (!celda) {
      throw new HTTPException(500, {
        message: "No se pudo leer la celda actualizada",
      });
    }

    return c.json({ ...response, celda }, 200);
  })
  .openapi(deleteTaskUnidadCellRoute, async (c) => {
    const { taskId, granUnidadId } = c.req.valid("param");
    const userId = c.get("userId");
    const workspaceId = c.get("workspaceId");

    const task = await assertTaskAccessibleAndEditable(
      taskId,
      userId,
      workspaceId,
    );

    await db
      .delete(tareaUnidadTable)
      .where(
        and(
          eq(tareaUnidadTable.taskId, taskId),
          eq(tareaUnidadTable.granUnidadId, granUnidadId),
        ),
      );

    await publishEvent("task.updated", {
      taskId,
      projectId: task.projectId,
      userId,
      type: "task_unit_removed",
    });

    return c.json(await buildTaskUnidadesResponse(taskId), 200);
  })
  .openapi(updateTaskClasificacionRoute, async (c) => {
    const { taskId } = c.req.valid("param");
    const body = c.req.valid("json");
    const userId = c.get("userId");
    const workspaceId = c.get("workspaceId");

    const task = await assertTaskAccessibleAndEditable(
      taskId,
      userId,
      workspaceId,
    );

    let nextEjeId: string | null = task.ejeId;
    let nextObjetivoId: string | null = task.objetivoId;
    let nextEjeAccion: string | null = task.ejeAccion;
    let nextObjetivoEstrategico: string | null = task.objetivoEstrategico;

    if (typeof body.objetivoId === "string") {
      const [objetivo] = await db
        .select()
        .from(objetivoMinisterialTable)
        .where(
          and(
            eq(objetivoMinisterialTable.id, body.objetivoId),
            eq(objetivoMinisterialTable.workspaceId, workspaceId),
          ),
        )
        .limit(1);
      if (!objetivo) {
        throw new HTTPException(404, {
          message: "Objetivo estratégico no encontrado",
        });
      }
      if (objetivo.projectId && objetivo.projectId !== task.projectId) {
        throw new HTTPException(400, {
          message: "El objetivo pertenece a otro proyecto.",
        });
      }
      nextObjetivoId = objetivo.id;
      nextEjeId = objetivo.ejeId;
      nextEjeAccion = objetivo.ejeAccion;
      nextObjetivoEstrategico = objetivo.objetivo;
      if (objetivo.ejeId) {
        const [eje] = await db
          .select({ nombre: ejeAccionTable.nombre })
          .from(ejeAccionTable)
          .where(eq(ejeAccionTable.id, objetivo.ejeId))
          .limit(1);
        if (eje) nextEjeAccion = eje.nombre;
      }
    } else {
      if (body.objetivoId === null) {
        nextObjetivoId = null;
        nextObjetivoEstrategico = null;
      }
      if (typeof body.ejeId === "string") {
        const eje = await resolveEjeByIdInWorkspace(body.ejeId, workspaceId);
        nextEjeId = eje.id;
        nextEjeAccion = eje.nombre;
        if (nextObjetivoId) {
          nextObjetivoId = null;
          nextObjetivoEstrategico = null;
        }
      } else if (body.ejeId === null) {
        nextEjeId = null;
        nextEjeAccion = null;
        nextObjetivoId = null;
        nextObjetivoEstrategico = null;
      }
    }

    const [updated] = await db
      .update(taskTable)
      .set({
        ejeId: nextEjeId,
        objetivoId: nextObjetivoId,
        ejeAccion: nextEjeAccion,
        objetivoEstrategico: nextObjetivoEstrategico,
      })
      .where(eq(taskTable.id, taskId))
      .returning({
        id: taskTable.id,
        ejeId: taskTable.ejeId,
        objetivoId: taskTable.objetivoId,
        ejeAccion: taskTable.ejeAccion,
        objetivoEstrategico: taskTable.objetivoEstrategico,
      });

    if (!updated) {
      throw new HTTPException(404, { message: "Tarea no encontrada" });
    }

    await publishEvent("task.updated", {
      taskId,
      projectId: task.projectId,
      userId,
      type: "task_classification_updated",
    });

    return c.json(
      {
        taskId: updated.id,
        ejeId: updated.ejeId ?? null,
        objetivoId: updated.objetivoId ?? null,
        ejeAccion: updated.ejeAccion ?? null,
        objetivoEstrategico: updated.objetivoEstrategico ?? null,
      },
      200,
    );
  })
  .openapi(getMatrizProyectoRoute, async (c) => {
    const { projectId } = c.req.valid("param");
    const { onlyOrders, ejeId, granUnidadId, search } = c.req.valid("query");
    const userId = c.get("userId");

    await assertProjectAccess(userId, projectId);

    const [project] = await db
      .select({
        id: projectTable.id,
        name: projectTable.name,
        slug: projectTable.slug,
        workspaceId: projectTable.workspaceId,
      })
      .from(projectTable)
      .where(eq(projectTable.id, projectId))
      .limit(1);

    if (!project) {
      throw new HTTPException(404, { message: "Proyecto no encontrado" });
    }

    const [canViewConf, restrictedResponsable] = await Promise.all([
      canViewConfidentialInWorkspace(userId, project.workspaceId),
      isRestrictedResponsable(userId, project.workspaceId),
    ]);

    const taskConditions = [
      eq(taskTable.projectId, projectId),
      ne(taskTable.status, "archived"),
    ];
    const confFilter = taskConfidentialitySqlFilter(userId, canViewConf);
    if (confFilter) taskConditions.push(confFilter);
    if (restrictedResponsable)
      taskConditions.push(eq(taskTable.userId, userId));
    if (onlyOrders === "true") taskConditions.push(eq(taskTable.isOrder, true));
    const cleanEjeId = ejeId?.trim();
    if (cleanEjeId) taskConditions.push(eq(taskTable.ejeId, cleanEjeId));

    const [unidades, ejes, objetivos, estados, columns, rawTasks] =
      await Promise.all([
        db
          .select()
          .from(granUnidadTable)
          .where(
            and(
              eq(granUnidadTable.workspaceId, project.workspaceId),
              isNull(granUnidadTable.archivadaEn),
            ),
          )
          .orderBy(asc(granUnidadTable.orden), asc(granUnidadTable.nombre)),
        db
          .select()
          .from(ejeAccionTable)
          .where(
            and(
              eq(ejeAccionTable.workspaceId, project.workspaceId),
              isNull(ejeAccionTable.archivadoEn),
            ),
          )
          .orderBy(asc(ejeAccionTable.orden), asc(ejeAccionTable.nombre)),
        db
          .select({
            id: objetivoMinisterialTable.id,
            workspaceId: objetivoMinisterialTable.workspaceId,
            projectId: objetivoMinisterialTable.projectId,
            ejeId: objetivoMinisterialTable.ejeId,
            ejeAccion: sql<string>`coalesce(${ejeAccionTable.nombre}, ${objetivoMinisterialTable.ejeAccion})`,
            ejeColor: ejeAccionTable.color,
            objetivo: objetivoMinisterialTable.objetivo,
            orden: objetivoMinisterialTable.orden,
            archivadoEn: objetivoMinisterialTable.archivadoEn,
            createdAt: objetivoMinisterialTable.createdAt,
            updatedAt: objetivoMinisterialTable.updatedAt,
          })
          .from(objetivoMinisterialTable)
          .leftJoin(
            ejeAccionTable,
            eq(objetivoMinisterialTable.ejeId, ejeAccionTable.id),
          )
          .where(
            and(
              eq(objetivoMinisterialTable.workspaceId, project.workspaceId),
              isNull(objetivoMinisterialTable.archivadoEn),
              or(
                eq(objetivoMinisterialTable.projectId, projectId),
                isNull(objetivoMinisterialTable.projectId),
              ),
            ),
          )
          .orderBy(
            asc(objetivoMinisterialTable.orden),
            asc(objetivoMinisterialTable.createdAt),
          ),
        db
          .select()
          .from(estadoAvanceUnidadTable)
          .where(
            and(
              eq(estadoAvanceUnidadTable.workspaceId, project.workspaceId),
              isNull(estadoAvanceUnidadTable.archivadoEn),
            ),
          )
          .orderBy(
            asc(estadoAvanceUnidadTable.orden),
            asc(estadoAvanceUnidadTable.nombre),
          ),
        db
          .select({
            id: columnTable.id,
            slug: columnTable.slug,
            name: columnTable.name,
            isFinal: columnTable.isFinal,
          })
          .from(columnTable)
          .where(eq(columnTable.projectId, projectId)),
        db
          .select({
            id: taskTable.id,
            number: taskTable.number,
            title: taskTable.title,
            status: taskTable.status,
            columnId: taskTable.columnId,
            priority: taskTable.priority,
            dueDate: taskTable.dueDate,
            createdAt: taskTable.createdAt,
            isOrder: taskTable.isOrder,
            orderFolio: taskTable.orderFolio,
            orderClosureStatus: taskTable.orderClosureStatus,
            ejeId: taskTable.ejeId,
            ejeAccion: sql<
              string | null
            >`coalesce(${ejeAccionTable.nombre}, ${taskTable.ejeAccion})`,
            objetivoId: taskTable.objetivoId,
            objetivoEstrategico: sql<
              string | null
            >`coalesce(${objetivoMinisterialTable.objetivo}, ${taskTable.objetivoEstrategico})`,
            assigneeId: taskTable.userId,
            responsablePersonaId: taskTable.responsablePersonaId,
            assigneeName: sql<
              string | null
            >`coalesce(${userTable.name}, ${personaSigefanbTable.nombreCompleto})`,
            assigneeNombres: sql<
              string | null
            >`coalesce(${militarPerfilTable.nombres}, ${personaSigefanbTable.nombres})`,
            assigneeApellidos: sql<
              string | null
            >`coalesce(${militarPerfilTable.apellidos}, ${personaSigefanbTable.apellidos})`,
            assigneeImage: userTable.image,
            assigneeCedula: sql<
              string | null
            >`coalesce(${militarPerfilTable.cedula}, ${personaSigefanbTable.cedula})`,
            assigneeNacionalidad: sql<
              string | null
            >`coalesce(${militarPerfilTable.nacionalidad}, ${personaSigefanbTable.nacionalidad})`,
            assigneeGrado: sql<
              string | null
            >`coalesce(${militarPerfilTable.grado}, ${personaSigefanbTable.grado})`,
            assigneeCategoria: sql<
              string | null
            >`coalesce(${militarPerfilTable.categoria}, ${personaSigefanbTable.categoria})`,
            assigneeComponente: sql<
              string | null
            >`coalesce(${militarPerfilTable.componente}, ${personaSigefanbTable.componente})`,
            assigneeUnidad: sql<
              string | null
            >`coalesce(${militarPerfilTable.unidad}, ${personaSigefanbTable.unidad})`,
            assigneeCargo: sql<
              string | null
            >`coalesce(${militarPerfilTable.cargo}, ${personaSigefanbTable.cargo})`,
            assigneeTelefono: sql<
              string | null
            >`coalesce(${militarPerfilTable.telefono}, ${personaSigefanbTable.telefono})`,
            assigneeCorreo: sql<
              string | null
            >`coalesce(${militarPerfilTable.correo}, ${personaSigefanbTable.correo})`,
          })
          .from(taskTable)
          .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
          .leftJoin(ejeAccionTable, eq(taskTable.ejeId, ejeAccionTable.id))
          .leftJoin(
            objetivoMinisterialTable,
            eq(taskTable.objetivoId, objetivoMinisterialTable.id),
          )
          .leftJoin(userTable, eq(taskTable.userId, userTable.id))
          .leftJoin(
            militarPerfilTable,
            eq(taskTable.userId, militarPerfilTable.userId),
          )
          .leftJoin(
            personaSigefanbTable,
            eq(taskTable.responsablePersonaId, personaSigefanbTable.id),
          )
          .where(and(...taskConditions))
          .orderBy(asc(taskTable.position), asc(taskTable.createdAt)),
      ]);

    const taskIds = rawTasks.map((t) => t.id);
    const unidadesMap = await getTaskUnidadesMap(taskIds);

    const columnById = new Map(columns.map((col) => [col.id, col]));
    const columnBySlug = new Map<string, (typeof columns)[number]>();
    for (const col of columns) {
      if (!columnBySlug.has(col.slug)) columnBySlug.set(col.slug, col);
    }

    const searchLower = search?.trim().toLowerCase() ?? "";
    const filterUnitId = granUnidadId?.trim() || "";

    const filas = rawTasks
      .map((row) => {
        const col =
          (row.columnId ? columnById.get(row.columnId) : undefined) ??
          columnBySlug.get(row.status);
        const isFinal = col
          ? col.isFinal
          : row.status === "done" || row.status === "completed";
        const rowUnidades = unidadesMap.get(row.id) ?? [];
        const pct = calcularPorcentajeOrden(rowUnidades);

        const hasResp = Boolean(row.assigneeId || row.responsablePersonaId);
        const meta = hasResp
          ? resolveMilitarySummaryMeta({
              userId: row.assigneeId,
              personaId: row.responsablePersonaId,
              nacionalidad: row.assigneeNacionalidad,
              grado: row.assigneeGrado,
              componente: row.assigneeComponente,
              unidad: row.assigneeUnidad,
              cedula: row.assigneeCedula,
              image: row.assigneeImage,
            })
          : null;

        const responsable =
          hasResp && meta
            ? {
                userId: row.assigneeId ?? null,
                personaId: row.responsablePersonaId ?? null,
                esExterno: Boolean(!row.assigneeId && row.responsablePersonaId),
                name: row.assigneeName ?? "Responsable",
                nombres: row.assigneeNombres ?? null,
                apellidos: row.assigneeApellidos ?? null,
                fotoUrl: meta.fotoUrl,
                grado: meta.grado,
                gradoCorto: abreviarGrado(
                  meta.grado,
                  row.assigneeComponente,
                  row.assigneeUnidad,
                ),
                insignia: meta.insignia,
                categoria: row.assigneeCategoria ?? null,
                componente: row.assigneeComponente ?? null,
                unidad: row.assigneeUnidad ?? null,
                cedula: meta.cedulaEnmascarada,
                nacionalidad: row.assigneeNacionalidad ?? null,
                cargo: row.assigneeCargo ?? null,
                telefono: row.assigneeTelefono ?? null,
                correo: row.assigneeCorreo ?? null,
              }
            : null;

        return {
          id: row.id,
          number: row.number ?? null,
          title: row.title,
          status: row.status,
          statusName: col?.name ?? null,
          isFinal,
          priority: row.priority,
          dueDate: row.dueDate ?? null,
          isOrder: row.isOrder,
          orderFolio: row.orderFolio ?? null,
          orderClosureStatus: row.orderClosureStatus,
          ejeId: row.ejeId ?? null,
          ejeAccion: row.ejeAccion ?? null,
          objetivoId: row.objetivoId ?? null,
          objetivoEstrategico: row.objetivoEstrategico ?? null,
          responsable,
          unidades: rowUnidades,
          completadoPct: pct.completadoPct,
          faltantePct: pct.faltantePct,
        };
      })
      .filter((fila) => {
        if (
          filterUnitId &&
          !fila.unidades.some((u) => u.granUnidadId === filterUnitId)
        ) {
          return false;
        }
        if (searchLower) {
          const haystack = [
            fila.title,
            fila.orderFolio,
            fila.ejeAccion,
            fila.objetivoEstrategico,
            fila.responsable?.name,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(searchLower)) return false;
        }
        return true;
      });

    const totalesPorUnidad = calcularTotalesPorUnidad(
      unidades,
      filas.map((fila) => ({ asignaciones: fila.unidades })),
    );

    const filasConPct = filas.filter((f) => f.completadoPct !== null);
    const completadoPromedioPct =
      filasConPct.length > 0
        ? Math.round(
            filasConPct.reduce((acc, f) => acc + (f.completadoPct ?? 0), 0) /
              filasConPct.length,
          )
        : null;

    return c.json(
      {
        project: {
          id: project.id,
          name: project.name,
          slug: project.slug,
          workspaceId: project.workspaceId,
        },
        unidades,
        ejes,
        objetivos,
        estados,
        filas,
        totalesPorUnidad,
        resumenGlobal: {
          totalTareas: filas.length,
          totalOrdenes: filas.filter((f) => f.isOrder).length,
          conUnidades: filas.filter((f) => f.unidades.length > 0).length,
          sinUnidades: filas.filter((f) => f.unidades.length === 0).length,
          completadoPromedioPct,
          unidadesActivas: unidades.length,
        },
      },
      200,
    );
  })
  // Parametrized /{id} routes registered after literal prefixes
  .openapi(updateGranUnidadRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");

    const updates: Partial<typeof granUnidadTable.$inferInsert> = {};
    if (body.nombre !== undefined) updates.nombre = body.nombre;
    if (body.sigla !== undefined) updates.sigla = body.sigla;
    if (body.color !== undefined) updates.color = body.color;
    if (body.insignia !== undefined) updates.insignia = body.insignia;
    if (body.orden !== undefined) updates.orden = body.orden;

    try {
      const [updated] = await db
        .update(granUnidadTable)
        .set(updates)
        .where(eq(granUnidadTable.id, id))
        .returning();

      if (!updated) {
        throw new HTTPException(404, { message: "Gran Unidad no encontrada" });
      }
      return c.json(updated, 200);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new HTTPException(409, {
          message:
            "Ya existe una Gran Unidad con esa sigla en este espacio de trabajo.",
        });
      }
      throw error;
    }
  })
  .openapi(archivarGranUnidadRoute, async (c) => {
    const { id } = c.req.valid("param");
    const { archivada } = c.req.valid("json");

    const [updated] = await db
      .update(granUnidadTable)
      .set({ archivadaEn: archivada ? new Date() : null })
      .where(eq(granUnidadTable.id, id))
      .returning();

    if (!updated) {
      throw new HTTPException(404, { message: "Gran Unidad no encontrada" });
    }

    return c.json(updated, 200);
  })
  .openapi(deleteGranUnidadRoute, async (c) => {
    const { id } = c.req.valid("param");
    const { hard } = c.req.valid("query");
    if (hard === "true") {
      const [deleted] = await db
        .delete(granUnidadTable)
        .where(eq(granUnidadTable.id, id))
        .returning({ id: granUnidadTable.id });
      if (!deleted) {
        throw new HTTPException(404, { message: "Gran Unidad no encontrada" });
      }
      return c.json({ ok: true, id: deleted.id, deleted: true }, 200);
    }
    const [archived] = await db
      .update(granUnidadTable)
      .set({ archivadaEn: new Date() })
      .where(eq(granUnidadTable.id, id))
      .returning({ id: granUnidadTable.id });
    if (!archived) {
      throw new HTTPException(404, { message: "Gran Unidad no encontrada" });
    }
    return c.json({ ok: true, id: archived.id, deleted: false }, 200);
  });

export default grandesUnidades;
