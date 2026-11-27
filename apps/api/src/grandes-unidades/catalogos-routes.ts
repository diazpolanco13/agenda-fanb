import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import db from "../database";
import {
  ejeAccionTable,
  estadoAvanceUnidadTable,
  objetivoMinisterialTable,
  projectTable,
  tareaUnidadTable,
  taskTable,
} from "../database/schema";
import {
  apiRouter,
  type BaseVariables,
  createRoute,
  errorResponse,
  jsonResponse,
  z,
} from "../openapi";
import { assertProjectAccess } from "../project-access/assert-project-access";
import { requireUserSession } from "../utils/require-user-session";
import { requireWorkspacePermission } from "../utils/require-workspace-permission";
import { validateWorkspaceAccess } from "../utils/validate-workspace-access";
import { workspaceAccess } from "../utils/workspace-access-middleware";
import {
  parseCsvBoolean,
  parseCsvOptionalInt,
  parseCsvText,
  pickCsvField,
} from "./csv";
import {
  csvImportResultSchema,
  ejeAccionResponseSchema,
  estadoAvanceUnidadResponseSchema,
  objetivoMinisterialSchema,
  resolveEjeByIdInWorkspace,
} from "./helpers";

export function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; cause?: { code?: string } };
  return err.code === "23505" || err.cause?.code === "23505";
}

function ejeAccessFromParam(idKey = "id") {
  return async (c: Context, next: Next) => {
    const userId = c.get("userId");
    if (!userId) throw new HTTPException(401, { message: "Unauthorized" });
    const id = c.req.param(idKey);
    if (!id) throw new HTTPException(400, { message: "ID de eje requerido" });

    const [row] = await db
      .select({ workspaceId: ejeAccionTable.workspaceId })
      .from(ejeAccionTable)
      .where(eq(ejeAccionTable.id, id))
      .limit(1);
    if (!row) throw new HTTPException(404, { message: "Eje no encontrado" });

    await validateWorkspaceAccess(
      userId,
      row.workspaceId,
      c.get("apiKey")?.id,
      {
        notFoundMessage: "Eje no encontrado",
      },
    );
    c.set("workspaceId", row.workspaceId);
    return next();
  };
}

function estadoAccessFromParam(idKey = "id") {
  return async (c: Context, next: Next) => {
    const userId = c.get("userId");
    if (!userId) throw new HTTPException(401, { message: "Unauthorized" });
    const id = c.req.param(idKey);
    if (!id) {
      throw new HTTPException(400, { message: "ID de estado requerido" });
    }

    const [row] = await db
      .select({ workspaceId: estadoAvanceUnidadTable.workspaceId })
      .from(estadoAvanceUnidadTable)
      .where(eq(estadoAvanceUnidadTable.id, id))
      .limit(1);
    if (!row) {
      throw new HTTPException(404, { message: "Estado no encontrado" });
    }

    await validateWorkspaceAccess(
      userId,
      row.workspaceId,
      c.get("apiKey")?.id,
      {
        notFoundMessage: "Estado no encontrado",
      },
    );
    c.set("workspaceId", row.workspaceId);
    return next();
  };
}

function objetivoAccessFromParam(idKey = "id") {
  return async (c: Context, next: Next) => {
    const userId = c.get("userId");
    if (!userId) throw new HTTPException(401, { message: "Unauthorized" });
    const id = c.req.param(idKey);
    if (!id) {
      throw new HTTPException(400, { message: "ID de objetivo requerido" });
    }

    const [row] = await db
      .select({
        workspaceId: objetivoMinisterialTable.workspaceId,
        projectId: objetivoMinisterialTable.projectId,
      })
      .from(objetivoMinisterialTable)
      .where(eq(objetivoMinisterialTable.id, id))
      .limit(1);
    if (!row) {
      throw new HTTPException(404, { message: "Objetivo no encontrado" });
    }

    await validateWorkspaceAccess(
      userId,
      row.workspaceId,
      c.get("apiKey")?.id,
      {
        notFoundMessage: "Objetivo no encontrado",
      },
    );
    if (row.projectId) {
      await assertProjectAccess(userId, row.projectId);
    }
    c.set("workspaceId", row.workspaceId);
    return next();
  };
}

// ---------- Ejes de acción ----------

const listEjesRoute = createRoute({
  method: "get",
  operationId: "listarEjesAccion",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Listar ejes de acción configurados en el espacio de trabajo",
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
      "Listado de ejes de acción",
      z.object({ ejes: z.array(ejeAccionResponseSchema) }),
    ),
    403: errorResponse("Permisos insuficientes"),
  },
});

const createEjeRoute = createRoute({
  method: "post",
  operationId: "crearEjeAccion",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Crear eje de acción en el espacio de trabajo",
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
            nombre: z.string().trim().min(1).max(200),
            descripcion: z.string().trim().max(500).nullable().optional(),
            color: z.string().trim().min(1).max(32).optional(),
            orden: z.number().int().min(0).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Eje creado", ejeAccionResponseSchema),
    403: errorResponse("Permisos insuficientes"),
    409: errorResponse("Ya existe un eje con ese nombre"),
  },
});

const reordenarEjesRoute = createRoute({
  method: "post",
  operationId: "reordenarEjesAccion",
  path: "/reordenar",
  tags: ["GrandesUnidades"],
  summary: "Reordenar ejes de acción",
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

const importarEjesCsvRoute = createRoute({
  method: "post",
  operationId: "importarEjesAccionCsv",
  path: "/importar",
  tags: ["GrandesUnidades"],
  summary: "Importar ejes de acción desde CSV",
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

const updateEjeRoute = createRoute({
  method: "patch",
  operationId: "actualizarEjeAccion",
  path: "/{id}",
  tags: ["GrandesUnidades"],
  summary: "Actualizar eje de acción",
  middleware: [
    requireUserSession,
    ejeAccessFromParam("id"),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            nombre: z.string().trim().min(1).max(200).optional(),
            descripcion: z.string().trim().max(500).nullable().optional(),
            color: z.string().trim().min(1).max(32).optional(),
            orden: z.number().int().min(0).optional(),
            archivado: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Eje actualizado", ejeAccionResponseSchema),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Eje no encontrado"),
    409: errorResponse("Ya existe un eje con ese nombre"),
  },
});

const deleteEjeRoute = createRoute({
  method: "delete",
  operationId: "eliminarEjeAccion",
  path: "/{id}",
  tags: ["GrandesUnidades"],
  summary: "Archivar o eliminar un eje de acción",
  middleware: [
    requireUserSession,
    ejeAccessFromParam("id"),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    query: z.object({ hard: z.enum(["true", "false"]).optional() }),
  },
  responses: {
    200: jsonResponse(
      "Eje archivado o eliminado",
      z.object({ ok: z.boolean(), id: z.string(), deleted: z.boolean() }),
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Eje no encontrado"),
  },
});

export const ejesRouter = apiRouter<BaseVariables & { workspaceId: string }>()
  .openapi(listEjesRoute, async (c) => {
    const { workspaceId, includeArchived } = c.req.valid("query");
    const conditions = [eq(ejeAccionTable.workspaceId, workspaceId)];
    if (includeArchived !== "true") {
      conditions.push(isNull(ejeAccionTable.archivadoEn));
    }
    const ejes = await db
      .select()
      .from(ejeAccionTable)
      .where(and(...conditions))
      .orderBy(asc(ejeAccionTable.orden), asc(ejeAccionTable.nombre));

    return c.json({ ejes }, 200);
  })
  .openapi(createEjeRoute, async (c) => {
    const { workspaceId, nombre, descripcion, color, orden } =
      c.req.valid("json");
    let resolvedOrden = orden;
    if (resolvedOrden === undefined) {
      const [maxRow] = await db
        .select({
          maxOrden: sql<number>`coalesce(max(${ejeAccionTable.orden}), 0)`,
        })
        .from(ejeAccionTable)
        .where(eq(ejeAccionTable.workspaceId, workspaceId));
      resolvedOrden = Number(maxRow?.maxOrden ?? 0) + 1;
    }
    try {
      const [created] = await db
        .insert(ejeAccionTable)
        .values({
          workspaceId,
          nombre,
          descripcion: descripcion ?? null,
          color: color || "#475569",
          orden: resolvedOrden,
        })
        .returning();
      if (!created) {
        throw new HTTPException(500, { message: "No se pudo crear el eje" });
      }
      return c.json(created, 200);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new HTTPException(409, {
          message: "Ya existe un eje de acción con ese nombre en este espacio.",
        });
      }
      throw error;
    }
  })
  .openapi(reordenarEjesRoute, async (c) => {
    const { workspaceId, orderedIds } = c.req.valid("json");
    const uniqueIds = [...new Set(orderedIds)];
    const updated = await db.transaction(async (tx) => {
      let countUpdated = 0;
      for (const [index, id] of uniqueIds.entries()) {
        const res = await tx
          .update(ejeAccionTable)
          .set({ orden: index + 1 })
          .where(
            and(
              eq(ejeAccionTable.id, id),
              eq(ejeAccionTable.workspaceId, workspaceId),
            ),
          )
          .returning({ id: ejeAccionTable.id });
        countUpdated += res.length;
      }
      return countUpdated;
    });
    return c.json({ ok: true, updated }, 200);
  })
  .openapi(importarEjesCsvRoute, async (c) => {
    const { workspaceId, csv } = c.req.valid("json");
    const parsed = parseCsvText(csv);
    if (parsed.headers.length === 0) {
      throw new HTTPException(400, {
        message: "El CSV de ejes está vacío o no tiene encabezados.",
      });
    }

    const existing = await db
      .select()
      .from(ejeAccionTable)
      .where(eq(ejeAccionTable.workspaceId, workspaceId));
    const byName = new Map(
      existing.map((e) => [e.nombre.trim().toLowerCase(), e]),
    );
    let nextOrden = existing.reduce((max, e) => Math.max(max, e.orden), 0);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const errors: Array<{ line: number; message: string }> = [];

    for (const row of parsed.rows) {
      const nombre = pickCsvField(row.record, [
        "nombre",
        "eje",
        "eje_accion",
        "name",
      ]);
      if (!nombre) {
        errors.push({
          line: row.lineNumber,
          message: "Falta el campo nombre.",
        });
        skipped += 1;
        continue;
      }
      const descripcion =
        pickCsvField(row.record, ["descripcion", "description"]) || null;
      const color = pickCsvField(row.record, ["color"]) || "#475569";
      const ordenRaw = parseCsvOptionalInt(
        pickCsvField(row.record, ["orden", "order"]),
      );

      const match = byName.get(nombre.toLowerCase());
      if (match) {
        const [saved] = await db
          .update(ejeAccionTable)
          .set({
            nombre,
            ...(descripcion !== null ? { descripcion } : {}),
            color,
            ...(ordenRaw !== null ? { orden: ordenRaw } : {}),
            archivadoEn: null,
          })
          .where(eq(ejeAccionTable.id, match.id))
          .returning();
        if (saved) byName.set(nombre.toLowerCase(), saved);
        updated += 1;
      } else {
        nextOrden += 1;
        const [created] = await db
          .insert(ejeAccionTable)
          .values({
            workspaceId,
            nombre,
            descripcion,
            color,
            orden: ordenRaw ?? nextOrden,
          })
          .returning();
        if (created) byName.set(nombre.toLowerCase(), created);
        inserted += 1;
      }
    }

    return c.json({ inserted, updated, skipped, errors }, 200);
  })
  .openapi(updateEjeRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const updates: Partial<typeof ejeAccionTable.$inferInsert> = {};
    if (body.nombre !== undefined) updates.nombre = body.nombre;
    if (body.descripcion !== undefined) updates.descripcion = body.descripcion;
    if (body.color !== undefined) updates.color = body.color;
    if (body.orden !== undefined) updates.orden = body.orden;
    if (body.archivado !== undefined) {
      updates.archivadoEn = body.archivado ? new Date() : null;
    }

    try {
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(ejeAccionTable)
          .set(updates)
          .where(eq(ejeAccionTable.id, id))
          .returning();
        if (!row) return null;
        if (body.nombre !== undefined) {
          await tx
            .update(objetivoMinisterialTable)
            .set({ ejeAccion: row.nombre })
            .where(eq(objetivoMinisterialTable.ejeId, row.id));
          await tx
            .update(taskTable)
            .set({ ejeAccion: row.nombre })
            .where(eq(taskTable.ejeId, row.id));
        }
        return row;
      });
      if (!updated) {
        throw new HTTPException(404, { message: "Eje no encontrado" });
      }
      return c.json(updated, 200);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new HTTPException(409, {
          message: "Ya existe un eje de acción con ese nombre en este espacio.",
        });
      }
      throw error;
    }
  })
  .openapi(deleteEjeRoute, async (c) => {
    const { id } = c.req.valid("param");
    const { hard } = c.req.valid("query");
    if (hard === "true") {
      const [deleted] = await db
        .delete(ejeAccionTable)
        .where(eq(ejeAccionTable.id, id))
        .returning({ id: ejeAccionTable.id });
      if (!deleted) {
        throw new HTTPException(404, { message: "Eje no encontrado" });
      }
      return c.json({ ok: true, id: deleted.id, deleted: true }, 200);
    }
    const [archived] = await db
      .update(ejeAccionTable)
      .set({ archivadoEn: new Date() })
      .where(eq(ejeAccionTable.id, id))
      .returning({ id: ejeAccionTable.id });
    if (!archived) {
      throw new HTTPException(404, { message: "Eje no encontrado" });
    }
    return c.json({ ok: true, id: archived.id, deleted: false }, 200);
  });

// ---------- Estados de avance por unidad ----------

const listEstadosRoute = createRoute({
  method: "get",
  operationId: "listarEstadosAvanceUnidad",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Listar catálogo de estados de avance por unidad",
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
      "Catálogo de estados de avance",
      z.object({ estados: z.array(estadoAvanceUnidadResponseSchema) }),
    ),
    403: errorResponse("Permisos insuficientes"),
  },
});

const createEstadoRoute = createRoute({
  method: "post",
  operationId: "crearEstadoAvanceUnidad",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Crear estado de avance por unidad",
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
            color: z.string().trim().min(1).max(32).optional(),
            cuentaComoCumplido: z.boolean().optional(),
            excluirDePromedio: z.boolean().optional(),
            porcentajePorDefecto: z
              .number()
              .int()
              .min(0)
              .max(100)
              .nullable()
              .optional(),
            orden: z.number().int().min(0).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Estado creado", estadoAvanceUnidadResponseSchema),
    403: errorResponse("Permisos insuficientes"),
    409: errorResponse("Ya existe un estado con ese nombre"),
  },
});

const reordenarEstadosRoute = createRoute({
  method: "post",
  operationId: "reordenarEstadosAvanceUnidad",
  path: "/reordenar",
  tags: ["GrandesUnidades"],
  summary: "Reordenar estados de avance",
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

const importarEstadosCsvRoute = createRoute({
  method: "post",
  operationId: "importarEstadosAvanceCsv",
  path: "/importar",
  tags: ["GrandesUnidades"],
  summary: "Importar catálogo de estados de avance desde CSV",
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

const updateEstadoRoute = createRoute({
  method: "patch",
  operationId: "actualizarEstadoAvanceUnidad",
  path: "/{id}",
  tags: ["GrandesUnidades"],
  summary: "Actualizar estado de avance",
  middleware: [
    requireUserSession,
    estadoAccessFromParam("id"),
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
            color: z.string().trim().min(1).max(32).optional(),
            cuentaComoCumplido: z.boolean().optional(),
            excluirDePromedio: z.boolean().optional(),
            porcentajePorDefecto: z
              .number()
              .int()
              .min(0)
              .max(100)
              .nullable()
              .optional(),
            orden: z.number().int().min(0).optional(),
            archivado: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Estado actualizado", estadoAvanceUnidadResponseSchema),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Estado no encontrado"),
    409: errorResponse("Ya existe un estado con ese nombre"),
  },
});

const deleteEstadoRoute = createRoute({
  method: "delete",
  operationId: "eliminarEstadoAvanceUnidad",
  path: "/{id}",
  tags: ["GrandesUnidades"],
  summary: "Archivar o eliminar estado de avance",
  middleware: [
    requireUserSession,
    estadoAccessFromParam("id"),
    requireWorkspacePermission({ workspace: ["update"] }),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    query: z.object({ hard: z.enum(["true", "false"]).optional() }),
  },
  responses: {
    200: jsonResponse(
      "Estado archivado o eliminado",
      z.object({ ok: z.boolean(), id: z.string(), deleted: z.boolean() }),
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Estado no encontrado"),
  },
});

export const estadosRouter = apiRouter<
  BaseVariables & { workspaceId: string }
>()
  .openapi(listEstadosRoute, async (c) => {
    const { workspaceId, includeArchived } = c.req.valid("query");
    const conditions = [eq(estadoAvanceUnidadTable.workspaceId, workspaceId)];
    if (includeArchived !== "true") {
      conditions.push(isNull(estadoAvanceUnidadTable.archivadoEn));
    }
    const estados = await db
      .select()
      .from(estadoAvanceUnidadTable)
      .where(and(...conditions))
      .orderBy(
        asc(estadoAvanceUnidadTable.orden),
        asc(estadoAvanceUnidadTable.nombre),
      );
    return c.json({ estados }, 200);
  })
  .openapi(createEstadoRoute, async (c) => {
    const {
      workspaceId,
      nombre,
      color,
      cuentaComoCumplido,
      excluirDePromedio,
      porcentajePorDefecto,
      orden,
    } = c.req.valid("json");

    let resolvedOrden = orden;
    if (resolvedOrden === undefined) {
      const [maxRow] = await db
        .select({
          maxOrden: sql<number>`coalesce(max(${estadoAvanceUnidadTable.orden}), 0)`,
        })
        .from(estadoAvanceUnidadTable)
        .where(eq(estadoAvanceUnidadTable.workspaceId, workspaceId));
      resolvedOrden = Number(maxRow?.maxOrden ?? 0) + 1;
    }

    try {
      const [created] = await db
        .insert(estadoAvanceUnidadTable)
        .values({
          workspaceId,
          nombre,
          color: color || "#64748B",
          cuentaComoCumplido: Boolean(cuentaComoCumplido),
          excluirDePromedio: Boolean(excluirDePromedio),
          porcentajePorDefecto: porcentajePorDefecto ?? null,
          orden: resolvedOrden,
        })
        .returning();
      if (!created) {
        throw new HTTPException(500, {
          message: "No se pudo crear el estado",
        });
      }
      return c.json(created, 200);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new HTTPException(409, {
          message: "Ya existe un estado con ese nombre en este espacio.",
        });
      }
      throw error;
    }
  })
  .openapi(reordenarEstadosRoute, async (c) => {
    const { workspaceId, orderedIds } = c.req.valid("json");
    const uniqueIds = [...new Set(orderedIds)];
    const updated = await db.transaction(async (tx) => {
      let countUpdated = 0;
      for (const [index, id] of uniqueIds.entries()) {
        const res = await tx
          .update(estadoAvanceUnidadTable)
          .set({ orden: index + 1 })
          .where(
            and(
              eq(estadoAvanceUnidadTable.id, id),
              eq(estadoAvanceUnidadTable.workspaceId, workspaceId),
            ),
          )
          .returning({ id: estadoAvanceUnidadTable.id });
        countUpdated += res.length;
      }
      return countUpdated;
    });
    return c.json({ ok: true, updated }, 200);
  })
  .openapi(importarEstadosCsvRoute, async (c) => {
    const { workspaceId, csv } = c.req.valid("json");
    const parsed = parseCsvText(csv);
    if (parsed.headers.length === 0) {
      throw new HTTPException(400, {
        message: "El CSV de estados está vacío o no tiene encabezados.",
      });
    }

    const existing = await db
      .select()
      .from(estadoAvanceUnidadTable)
      .where(eq(estadoAvanceUnidadTable.workspaceId, workspaceId));
    const byName = new Map(
      existing.map((e) => [e.nombre.trim().toLowerCase(), e]),
    );
    let nextOrden = existing.reduce((max, e) => Math.max(max, e.orden), 0);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const errors: Array<{ line: number; message: string }> = [];

    for (const row of parsed.rows) {
      const nombre = pickCsvField(row.record, ["nombre", "estado", "name"]);
      if (!nombre) {
        errors.push({
          line: row.lineNumber,
          message: "Falta el campo nombre.",
        });
        skipped += 1;
        continue;
      }
      const color = pickCsvField(row.record, ["color"]) || "#64748B";
      const cuentaComoCumplido = parseCsvBoolean(
        pickCsvField(row.record, [
          "cuenta_como_cumplido",
          "cumplido",
          "cuenta_cumplido",
        ]),
        false,
      );
      const excluirDePromedio = parseCsvBoolean(
        pickCsvField(row.record, [
          "excluir_de_promedio",
          "excluir_promedio",
          "excluir",
          "no_aplica",
        ]),
        false,
      );
      const pctDefectoRaw = parseCsvOptionalInt(
        pickCsvField(row.record, ["porcentaje_por_defecto", "porcentaje"]),
      );
      const porcentajePorDefecto =
        pctDefectoRaw !== null
          ? Math.max(0, Math.min(100, pctDefectoRaw))
          : null;
      const ordenRaw = parseCsvOptionalInt(
        pickCsvField(row.record, ["orden", "order"]),
      );

      const match = byName.get(nombre.toLowerCase());
      if (match) {
        const [saved] = await db
          .update(estadoAvanceUnidadTable)
          .set({
            nombre,
            color,
            cuentaComoCumplido,
            excluirDePromedio,
            ...(porcentajePorDefecto !== null ? { porcentajePorDefecto } : {}),
            ...(ordenRaw !== null ? { orden: ordenRaw } : {}),
            archivadoEn: null,
          })
          .where(eq(estadoAvanceUnidadTable.id, match.id))
          .returning();
        if (saved) byName.set(nombre.toLowerCase(), saved);
        updated += 1;
      } else {
        nextOrden += 1;
        const [created] = await db
          .insert(estadoAvanceUnidadTable)
          .values({
            workspaceId,
            nombre,
            color,
            cuentaComoCumplido,
            excluirDePromedio,
            porcentajePorDefecto,
            orden: ordenRaw ?? nextOrden,
          })
          .returning();
        if (created) byName.set(nombre.toLowerCase(), created);
        inserted += 1;
      }
    }

    return c.json({ inserted, updated, skipped, errors }, 200);
  })
  .openapi(updateEstadoRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const updates: Partial<typeof estadoAvanceUnidadTable.$inferInsert> = {};
    if (body.nombre !== undefined) updates.nombre = body.nombre;
    if (body.color !== undefined) updates.color = body.color;
    if (body.cuentaComoCumplido !== undefined) {
      updates.cuentaComoCumplido = body.cuentaComoCumplido;
    }
    if (body.excluirDePromedio !== undefined) {
      updates.excluirDePromedio = body.excluirDePromedio;
    }
    if (body.porcentajePorDefecto !== undefined) {
      updates.porcentajePorDefecto = body.porcentajePorDefecto;
    }
    if (body.orden !== undefined) updates.orden = body.orden;
    if (body.archivado !== undefined) {
      updates.archivadoEn = body.archivado ? new Date() : null;
    }

    try {
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(estadoAvanceUnidadTable)
          .set(updates)
          .where(eq(estadoAvanceUnidadTable.id, id))
          .returning();
        if (!row) return null;
        if (body.nombre !== undefined) {
          await tx
            .update(tareaUnidadTable)
            .set({ estado: row.nombre })
            .where(eq(tareaUnidadTable.estadoId, row.id));
        }
        return row;
      });
      if (!updated) {
        throw new HTTPException(404, { message: "Estado no encontrado" });
      }
      return c.json(updated, 200);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new HTTPException(409, {
          message: "Ya existe un estado con ese nombre en este espacio.",
        });
      }
      throw error;
    }
  })
  .openapi(deleteEstadoRoute, async (c) => {
    const { id } = c.req.valid("param");
    const { hard } = c.req.valid("query");
    if (hard === "true") {
      const [deleted] = await db
        .delete(estadoAvanceUnidadTable)
        .where(eq(estadoAvanceUnidadTable.id, id))
        .returning({ id: estadoAvanceUnidadTable.id });
      if (!deleted) {
        throw new HTTPException(404, { message: "Estado no encontrado" });
      }
      return c.json({ ok: true, id: deleted.id, deleted: true }, 200);
    }
    const [archived] = await db
      .update(estadoAvanceUnidadTable)
      .set({ archivadoEn: new Date() })
      .where(eq(estadoAvanceUnidadTable.id, id))
      .returning({ id: estadoAvanceUnidadTable.id });
    if (!archived) {
      throw new HTTPException(404, { message: "Estado no encontrado" });
    }
    return c.json({ ok: true, id: archived.id, deleted: false }, 200);
  });

// ---------- Objetivos estratégicos ----------

const listObjetivosRoute = createRoute({
  method: "get",
  operationId: "listarObjetivosMinisteriales",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Listar ejes y objetivos estratégicos del espacio de trabajo",
  middleware: [
    requireUserSession,
    workspaceAccess.fromQuery(),
    requireWorkspacePermission({ task: ["read"] }),
  ] as const,
  request: {
    query: z.object({
      workspaceId: z.string().min(1),
      projectId: z.string().min(1).optional(),
      includeArchived: z.enum(["true", "false"]).optional(),
    }),
  },
  responses: {
    200: jsonResponse(
      "Ejes y objetivos estratégicos",
      z.object({
        ejes: z.array(ejeAccionResponseSchema),
        objetivos: z.array(objetivoMinisterialSchema),
      }),
    ),
    403: errorResponse("Permisos insuficientes"),
  },
});

const createObjetivoRoute = createRoute({
  method: "post",
  operationId: "crearObjetivoMinisterial",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Crear objetivo estratégico",
  middleware: [
    requireUserSession,
    workspaceAccess.fromBody(),
    requireWorkspacePermission({ task: ["create"] }),
  ] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            workspaceId: z.string().min(1),
            projectId: z.string().min(1).nullable().optional(),
            ejeId: z.string().min(1),
            objetivo: z.string().trim().min(1).max(500),
            orden: z.number().int().min(0).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Objetivo creado", objetivoMinisterialSchema),
    400: errorResponse("Datos inválidos"),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Eje o proyecto no encontrado"),
  },
});

const reordenarObjetivosRoute = createRoute({
  method: "post",
  operationId: "reordenarObjetivosMinisteriales",
  path: "/reordenar",
  tags: ["GrandesUnidades"],
  summary: "Reordenar objetivos estratégicos",
  middleware: [
    requireUserSession,
    workspaceAccess.fromBody(),
    requireWorkspacePermission({ task: ["update"] }),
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

const importarObjetivosCsvRoute = createRoute({
  method: "post",
  operationId: "importarObjetivosCsv",
  path: "/importar",
  tags: ["GrandesUnidades"],
  summary: "Importar objetivos estratégicos desde CSV",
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
            projectId: z.string().min(1).nullable().optional(),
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

const updateObjetivoRoute = createRoute({
  method: "patch",
  operationId: "actualizarObjetivoMinisterial",
  path: "/{id}",
  tags: ["GrandesUnidades"],
  summary: "Actualizar objetivo estratégico",
  middleware: [
    requireUserSession,
    objetivoAccessFromParam("id"),
    requireWorkspacePermission({ task: ["update"] }),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            projectId: z.string().min(1).nullable().optional(),
            ejeId: z.string().min(1).optional(),
            objetivo: z.string().trim().min(1).max(500).optional(),
            orden: z.number().int().min(0).optional(),
            archivado: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Objetivo actualizado", objetivoMinisterialSchema),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Objetivo o eje no encontrado"),
  },
});

const deleteObjetivoRoute = createRoute({
  method: "delete",
  operationId: "archivarObjetivoMinisterial",
  path: "/{id}",
  tags: ["GrandesUnidades"],
  summary: "Archivar o eliminar objetivo estratégico",
  middleware: [
    requireUserSession,
    objetivoAccessFromParam("id"),
    requireWorkspacePermission({ task: ["delete"] }),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    query: z.object({ hard: z.enum(["true", "false"]).optional() }),
  },
  responses: {
    200: jsonResponse(
      "Objetivo archivado o eliminado",
      z.object({ ok: z.boolean(), id: z.string(), deleted: z.boolean() }),
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Objetivo no encontrado"),
  },
});

export const objetivosRouter = apiRouter<
  BaseVariables & { workspaceId: string }
>()
  .openapi(listObjetivosRoute, async (c) => {
    const { workspaceId, projectId, includeArchived } = c.req.valid("query");
    const userId = c.get("userId");

    if (projectId) {
      await assertProjectAccess(userId, projectId);
    }

    const ejeConditions = [eq(ejeAccionTable.workspaceId, workspaceId)];
    const objConditions = [
      eq(objetivoMinisterialTable.workspaceId, workspaceId),
    ];
    if (includeArchived !== "true") {
      ejeConditions.push(isNull(ejeAccionTable.archivadoEn));
      objConditions.push(isNull(objetivoMinisterialTable.archivadoEn));
    }
    if (projectId) {
      const scopeCond = or(
        eq(objetivoMinisterialTable.projectId, projectId),
        isNull(objetivoMinisterialTable.projectId),
      );
      if (scopeCond) objConditions.push(scopeCond);
    }

    const [ejes, rawObjetivos] = await Promise.all([
      db
        .select()
        .from(ejeAccionTable)
        .where(and(...ejeConditions))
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
        .where(and(...objConditions))
        .orderBy(
          asc(objetivoMinisterialTable.orden),
          asc(objetivoMinisterialTable.createdAt),
        ),
    ]);

    return c.json({ ejes, objetivos: rawObjetivos }, 200);
  })
  .openapi(createObjetivoRoute, async (c) => {
    const { workspaceId, projectId, ejeId, objetivo, orden } =
      c.req.valid("json");
    const userId = c.get("userId");

    if (projectId) {
      const [proj] = await db
        .select({ id: projectTable.id, workspaceId: projectTable.workspaceId })
        .from(projectTable)
        .where(eq(projectTable.id, projectId))
        .limit(1);
      if (!proj || proj.workspaceId !== workspaceId) {
        throw new HTTPException(404, { message: "Proyecto no encontrado" });
      }
      await assertProjectAccess(userId, projectId);
    }

    const eje = await resolveEjeByIdInWorkspace(ejeId, workspaceId);

    let resolvedOrden = orden;
    if (resolvedOrden === undefined) {
      const [maxRow] = await db
        .select({
          maxOrden: sql<number>`coalesce(max(${objetivoMinisterialTable.orden}), 0)`,
        })
        .from(objetivoMinisterialTable)
        .where(eq(objetivoMinisterialTable.workspaceId, workspaceId));
      resolvedOrden = Number(maxRow?.maxOrden ?? 0) + 1;
    }

    const [created] = await db
      .insert(objetivoMinisterialTable)
      .values({
        workspaceId,
        projectId: projectId ?? null,
        ejeId: eje.id,
        ejeAccion: eje.nombre,
        objetivo,
        orden: resolvedOrden,
      })
      .returning();

    if (!created) {
      throw new HTTPException(500, {
        message: "No se pudo crear el objetivo estratégico",
      });
    }

    return c.json({ ...created, ejeColor: eje.color }, 200);
  })
  .openapi(reordenarObjetivosRoute, async (c) => {
    const { workspaceId, orderedIds } = c.req.valid("json");
    const uniqueIds = [...new Set(orderedIds)];
    const updated = await db.transaction(async (tx) => {
      let countUpdated = 0;
      for (const [index, id] of uniqueIds.entries()) {
        const res = await tx
          .update(objetivoMinisterialTable)
          .set({ orden: index + 1 })
          .where(
            and(
              eq(objetivoMinisterialTable.id, id),
              eq(objetivoMinisterialTable.workspaceId, workspaceId),
            ),
          )
          .returning({ id: objetivoMinisterialTable.id });
        countUpdated += res.length;
      }
      return countUpdated;
    });
    return c.json({ ok: true, updated }, 200);
  })
  .openapi(importarObjetivosCsvRoute, async (c) => {
    const { workspaceId, projectId, csv } = c.req.valid("json");
    const userId = c.get("userId");

    if (projectId) {
      const [proj] = await db
        .select({ id: projectTable.id, workspaceId: projectTable.workspaceId })
        .from(projectTable)
        .where(eq(projectTable.id, projectId))
        .limit(1);
      if (!proj || proj.workspaceId !== workspaceId) {
        throw new HTTPException(404, { message: "Proyecto no encontrado" });
      }
      await assertProjectAccess(userId, projectId);
    }

    const parsed = parseCsvText(csv);
    if (parsed.headers.length === 0) {
      throw new HTTPException(400, {
        message: "El CSV de objetivos está vacío o no tiene encabezados.",
      });
    }

    return c.json(
      await db.transaction(async (tx) => {
        const [ejes, objetivos] = await Promise.all([
          tx
            .select()
            .from(ejeAccionTable)
            .where(eq(ejeAccionTable.workspaceId, workspaceId)),
          tx
            .select()
            .from(objetivoMinisterialTable)
            .where(eq(objetivoMinisterialTable.workspaceId, workspaceId)),
        ]);

        const ejesByName = new Map(
          ejes.map((e) => [e.nombre.trim().toLowerCase(), e]),
        );
        let nextEjeOrden = ejes.reduce((m, e) => Math.max(m, e.orden), 0);
        let nextObjOrden = objetivos.reduce((m, o) => Math.max(m, o.orden), 0);

        const objKey = (ejeId: string, obj: string) =>
          `${ejeId}::${obj.trim().toLowerCase()}`;
        const existingObjByKey = new Map(
          objetivos
            .filter((o) => o.ejeId)
            .map((o) => [objKey(o.ejeId ?? "", o.objetivo), o]),
        );

        let inserted = 0;
        let updated = 0;
        let skipped = 0;
        const errors: Array<{ line: number; message: string }> = [];

        for (const row of parsed.rows) {
          const ejeNombre = pickCsvField(row.record, [
            "eje",
            "eje_accion",
            "eje_de_accion",
          ]);
          const objetivoTexto = pickCsvField(row.record, [
            "objetivo",
            "objetivo_estrategico",
            "nombre",
          ]);
          if (!ejeNombre || !objetivoTexto) {
            errors.push({
              line: row.lineNumber,
              message: "Se requieren las columnas eje y objetivo.",
            });
            skipped += 1;
            continue;
          }

          let eje = ejesByName.get(ejeNombre.toLowerCase());
          if (!eje) {
            nextEjeOrden += 1;
            const [createdEje] = await tx
              .insert(ejeAccionTable)
              .values({
                workspaceId,
                nombre: ejeNombre,
                color: "#475569",
                orden: nextEjeOrden,
              })
              .returning();
            if (!createdEje) {
              errors.push({
                line: row.lineNumber,
                message: "No se pudo crear el eje asociado.",
              });
              skipped += 1;
              continue;
            }
            eje = createdEje;
            ejesByName.set(ejeNombre.toLowerCase(), eje);
          } else if (eje.archivadoEn) {
            await tx
              .update(ejeAccionTable)
              .set({ archivadoEn: null })
              .where(eq(ejeAccionTable.id, eje.id));
          }

          const ordenRaw = parseCsvOptionalInt(
            pickCsvField(row.record, ["orden", "order"]),
          );
          const key = objKey(eje.id, objetivoTexto);
          const matchObj = existingObjByKey.get(key);
          if (matchObj) {
            await tx
              .update(objetivoMinisterialTable)
              .set({
                ejeId: eje.id,
                ejeAccion: eje.nombre,
                objetivo: objetivoTexto,
                ...(ordenRaw !== null ? { orden: ordenRaw } : {}),
                archivadoEn: null,
              })
              .where(eq(objetivoMinisterialTable.id, matchObj.id));
            updated += 1;
          } else {
            nextObjOrden += 1;
            const [createdObj] = await tx
              .insert(objetivoMinisterialTable)
              .values({
                workspaceId,
                projectId: projectId ?? null,
                ejeId: eje.id,
                ejeAccion: eje.nombre,
                objetivo: objetivoTexto,
                orden: ordenRaw ?? nextObjOrden,
              })
              .returning();
            if (createdObj) existingObjByKey.set(key, createdObj);
            inserted += 1;
          }
        }

        return { inserted, updated, skipped, errors };
      }),
      200,
    );
  })
  .openapi(updateObjetivoRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const userId = c.get("userId");
    const workspaceId = c.get("workspaceId");

    if (body.projectId) {
      const [proj] = await db
        .select({ id: projectTable.id, workspaceId: projectTable.workspaceId })
        .from(projectTable)
        .where(eq(projectTable.id, body.projectId))
        .limit(1);
      if (!proj || proj.workspaceId !== workspaceId) {
        throw new HTTPException(404, { message: "Proyecto no encontrado" });
      }
      await assertProjectAccess(userId, body.projectId);
    }

    const updates: Partial<typeof objetivoMinisterialTable.$inferInsert> = {};
    let resolvedEjeColor: string | null = null;
    if (body.projectId !== undefined) updates.projectId = body.projectId;
    if (body.ejeId !== undefined) {
      const eje = await resolveEjeByIdInWorkspace(body.ejeId, workspaceId);
      updates.ejeId = eje.id;
      updates.ejeAccion = eje.nombre;
      resolvedEjeColor = eje.color;
    }
    if (body.objetivo !== undefined) updates.objetivo = body.objetivo;
    if (body.orden !== undefined) updates.orden = body.orden;
    if (body.archivado !== undefined) {
      updates.archivadoEn = body.archivado ? new Date() : null;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(objetivoMinisterialTable)
        .set(updates)
        .where(eq(objetivoMinisterialTable.id, id))
        .returning();
      if (!row) return null;
      if (body.objetivo !== undefined || body.ejeId !== undefined) {
        await tx
          .update(taskTable)
          .set({
            ejeId: row.ejeId,
            ejeAccion: row.ejeAccion,
            objetivoEstrategico: row.objetivo,
          })
          .where(eq(taskTable.objetivoId, row.id));
      }
      return row;
    });

    if (!updated) {
      throw new HTTPException(404, { message: "Objetivo no encontrado" });
    }

    return c.json({ ...updated, ejeColor: resolvedEjeColor }, 200);
  })
  .openapi(deleteObjetivoRoute, async (c) => {
    const { id } = c.req.valid("param");
    const { hard } = c.req.valid("query");
    if (hard === "true") {
      const [deleted] = await db
        .delete(objetivoMinisterialTable)
        .where(eq(objetivoMinisterialTable.id, id))
        .returning({ id: objetivoMinisterialTable.id });
      if (!deleted) {
        throw new HTTPException(404, { message: "Objetivo no encontrado" });
      }
      return c.json({ ok: true, id: deleted.id, deleted: true }, 200);
    }
    const [archived] = await db
      .update(objetivoMinisterialTable)
      .set({ archivadoEn: new Date() })
      .where(eq(objetivoMinisterialTable.id, id))
      .returning({ id: objetivoMinisterialTable.id });
    if (!archived) {
      throw new HTTPException(404, { message: "Objetivo no encontrado" });
    }
    return c.json({ ok: true, id: archived.id, deleted: false }, 200);
  });
