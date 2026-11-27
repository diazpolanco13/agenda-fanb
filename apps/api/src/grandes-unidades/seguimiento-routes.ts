import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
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
  taskTable,
  userTable,
} from "../database/schema";
import {
  abreviarGrado,
  resolveMilitarySummaryMeta,
} from "../executive/rank-abbrev";
import { getDefaultTimeZone } from "../institucion/zona-horaria";
import {
  apiRouter,
  type BaseVariables,
  createRoute,
  errorResponse,
  jsonResponse,
  nullableResponseTimestamp,
  responseTimestamp,
  z,
} from "../openapi";
import { assertProjectAccess } from "../project-access/assert-project-access";
import { projectAccessCondition } from "../project-access/project-access-condition";
import { isRestrictedResponsable } from "../utils/is-restricted-responsable";
import { requireUserSession } from "../utils/require-user-session";
import { requireWorkspacePermission } from "../utils/require-workspace-permission";
import { workspaceAccess } from "../utils/workspace-access-middleware";
import {
  calcularSeguimientoPorUnidad,
  rankearSeguimientoUnidades,
} from "./calculo";
import {
  ejeAccionResponseSchema,
  estadoAvanceUnidadResponseSchema,
  getTaskUnidadesMap,
  type TaskUnidadSummary,
} from "./helpers";
import {
  getSemaforoUnidadesConfig,
  upsertSemaforoUnidadesConfig,
} from "./semaforo-config";

export const semaforoUnidadUmbralesSchema = z
  .object({
    verdeMinPct: z.number().int().min(0).max(100),
    ambarMinPct: z.number().int().min(0).max(100),
    ambarDiasAtraso: z.number().int().min(0).max(365),
    rojoDiasAtraso: z.number().int().min(0).max(365),
    rojoMinVencidas: z.number().int().min(0).max(999),
  })
  .openapi("SemaforoUnidadUmbrales");

export const semaforoUnidadConfigResponseSchema = z
  .object({
    umbrales: semaforoUnidadUmbralesSchema,
    origen: z.enum(["espacio", "institucion", "defecto"]),
  })
  .openapi("SemaforoUnidadConfigResponse");

export const ordenMasAtrasadaResumenSchema = z.object({
  taskId: z.string(),
  projectId: z.string(),
  projectSlug: z.string(),
  number: z.number().nullable(),
  orderFolio: z.string().nullable(),
  title: z.string(),
  dueDate: nullableResponseTimestamp,
  diasAtraso: z.number().int(),
  porcentajeUnidad: z.number().int(),
  estadoNombre: z.string().nullable(),
  estadoColor: z.string().nullable(),
});

const seguimientoResponsableSchema = z.object({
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
  cedula: z.string().nullable(),
  cedulaEnmascarada: z.string().nullable().optional(),
  cargo: z.string().nullable(),
  telefono: z.string().nullable(),
  correo: z.string().nullable(),
  nacionalidad: z.string().nullable(),
});

type SeguimientoResponsable = z.infer<typeof seguimientoResponsableSchema>;

const ordenEnUnidadSchema = z.object({
  taskId: z.string(),
  projectId: z.string(),
  projectName: z.string(),
  projectSlug: z.string(),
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
  responsable: seguimientoResponsableSchema.nullable(),
  estadoId: z.string().nullable(),
  estadoNombre: z.string().nullable(),
  estadoColor: z.string().nullable(),
  cuentaComoCumplido: z.boolean(),
  excluirDePromedio: z.boolean(),
  porcentajeUnidad: z.number().int().min(0).max(100),
  ordenCompletadoPct: z.number().int().nullable(),
  nota: z.string().nullable(),
  actualizadoEn: responseTimestamp,
  diasAtraso: z.number().int(),
  estaVencida: z.boolean(),
});

const seguimientoUnidadItemSchema = z
  .object({
    granUnidadId: z.string(),
    nombre: z.string(),
    sigla: z.string(),
    color: z.string(),
    insignia: z.string().nullable(),
    orden: z.number().int(),
    totalAsignadas: z.number().int(),
    completadas: z.number().int(),
    enCurso: z.number().int(),
    pendientes: z.number().int(),
    noCompletadas: z.number().int(),
    vencidas: z.number().int(),
    maxDiasAtraso: z.number().int(),
    porcentajePromedio: z.number().int().nullable(),
    semaforo: z.enum(["verde", "ambar", "rojo", "sin_datos"]),
    semaforoMotivo: z.string(),
    ordenMasAtrasada: ordenMasAtrasadaResumenSchema.nullable(),
    ordenes: z.array(ordenEnUnidadSchema),
  })
  .openapi("SeguimientoUnidadItem");

const seguimientoPorUnidadResponseSchema = z
  .object({
    scope: z.object({
      workspaceId: z.string(),
      projectId: z.string().nullable(),
      projectName: z.string().nullable(),
      projectSlug: z.string().nullable(),
    }),
    umbrales: semaforoUnidadUmbralesSchema,
    umbralesOrigen: z.enum(["espacio", "institucion", "defecto"]),
    estados: z.array(estadoAvanceUnidadResponseSchema),
    ejes: z.array(ejeAccionResponseSchema),
    resumen: z.object({
      totalUnidades: z.number().int(),
      conAsignaciones: z.number().int(),
      sinDatos: z.number().int(),
      verde: z.number().int(),
      ambar: z.number().int(),
      rojo: z.number().int(),
      totalOrdenes: z.number().int(),
      totalVencidas: z.number().int(),
      cumplimientoGlobalPct: z.number().int().nullable(),
    }),
    unidades: z.array(seguimientoUnidadItemSchema),
  })
  .openapi("SeguimientoPorUnidadResponse");

const getSeguimientoPorUnidadRoute = createRoute({
  method: "get",
  operationId: "obtenerSeguimientoPorUnidad",
  path: "/",
  tags: ["GrandesUnidades"],
  summary:
    "Obtener tablero de seguimiento consolidado por Gran Unidad (espacio o proyecto)",
  middleware: [
    requireUserSession,
    workspaceAccess.fromQuery(),
    requireWorkspacePermission({ project: ["read"], task: ["read"] }),
  ] as const,
  request: {
    query: z.object({
      workspaceId: z.string().min(1),
      projectId: z.string().min(1).optional(),
      onlyOrders: z.enum(["true", "false"]).optional(),
      ejeId: z.string().optional(),
      search: z.string().optional(),
    }),
  },
  responses: {
    200: jsonResponse(
      "Seguimiento consolidado por Gran Unidad con semáforo y drill-down",
      seguimientoPorUnidadResponseSchema,
    ),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Proyecto no encontrado"),
  },
});

const getSemaforoConfigRoute = createRoute({
  method: "get",
  operationId: "obtenerConfigSemaforoUnidades",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Obtener umbrales del semáforo de seguimiento por Gran Unidad",
  middleware: [
    requireUserSession,
    workspaceAccess.fromQuery(),
    requireWorkspacePermission({ task: ["read"] }),
  ] as const,
  request: {
    query: z.object({
      workspaceId: z.string().min(1),
    }),
  },
  responses: {
    200: jsonResponse(
      "Umbrales activos del semáforo por unidad",
      semaforoUnidadConfigResponseSchema,
    ),
    403: errorResponse("Permisos insuficientes"),
  },
});

const updateSemaforoConfigRoute = createRoute({
  method: "put",
  operationId: "actualizarConfigSemaforoUnidades",
  path: "/",
  tags: ["GrandesUnidades"],
  summary: "Actualizar umbrales del semáforo por Gran Unidad en el espacio",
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
          schema: semaforoUnidadUmbralesSchema.extend({
            workspaceId: z.string().min(1),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Umbrales del semáforo actualizados",
      semaforoUnidadConfigResponseSchema,
    ),
    400: errorResponse("Umbrales inválidos"),
    403: errorResponse("Permisos insuficientes"),
  },
});

export const seguimientoRouter = apiRouter<
  BaseVariables & { workspaceId: string }
>().openapi(getSeguimientoPorUnidadRoute, async (c) => {
  const { workspaceId, projectId, onlyOrders, ejeId, search } =
    c.req.valid("query");
  const userId = c.get("userId");

  let projectMeta: { id: string; name: string; slug: string } | null = null;
  let projectIds: string[] = [];

  if (projectId) {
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

    if (!project || project.workspaceId !== workspaceId) {
      throw new HTTPException(404, { message: "Proyecto no encontrado" });
    }
    projectMeta = { id: project.id, name: project.name, slug: project.slug };
    projectIds = [project.id];
  } else {
    const accessibleProjects = await db
      .select({ id: projectTable.id })
      .from(projectTable)
      .where(
        and(
          eq(projectTable.workspaceId, workspaceId),
          isNull(projectTable.archivedAt),
          projectAccessCondition(userId, projectTable.id),
        ),
      );
    projectIds = accessibleProjects.map((p) => p.id);
  }

  const [
    canViewConf,
    restrictedResponsable,
    semaforoCfg,
    timeZone,
    unidadesCatalog,
    ejesCatalog,
    estadosCatalog,
  ] = await Promise.all([
    canViewConfidentialInWorkspace(userId, workspaceId),
    isRestrictedResponsable(userId, workspaceId),
    getSemaforoUnidadesConfig(workspaceId),
    getDefaultTimeZone(workspaceId),
    db
      .select()
      .from(granUnidadTable)
      .where(
        and(
          eq(granUnidadTable.workspaceId, workspaceId),
          isNull(granUnidadTable.archivadaEn),
        ),
      )
      .orderBy(asc(granUnidadTable.orden), asc(granUnidadTable.nombre)),
    db
      .select()
      .from(ejeAccionTable)
      .where(
        and(
          eq(ejeAccionTable.workspaceId, workspaceId),
          isNull(ejeAccionTable.archivadoEn),
        ),
      )
      .orderBy(asc(ejeAccionTable.orden), asc(ejeAccionTable.nombre)),
    db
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
      ),
  ]);

  if (projectIds.length === 0) {
    const emptyUnidades =
      calcularSeguimientoPorUnidad<SeguimientoResponsable | null>(
        unidadesCatalog,
        [],
        semaforoCfg.umbrales,
        { timeZone },
      );
    return c.json(
      {
        scope: {
          workspaceId,
          projectId: projectMeta?.id ?? null,
          projectName: projectMeta?.name ?? null,
          projectSlug: projectMeta?.slug ?? null,
        },
        umbrales: semaforoCfg.umbrales,
        umbralesOrigen: semaforoCfg.origen,
        estados: estadosCatalog,
        ejes: ejesCatalog,
        resumen: {
          totalUnidades: emptyUnidades.length,
          conAsignaciones: 0,
          sinDatos: emptyUnidades.length,
          verde: 0,
          ambar: 0,
          rojo: 0,
          totalOrdenes: 0,
          totalVencidas: 0,
          cumplimientoGlobalPct: null,
        },
        unidades: emptyUnidades,
      },
      200,
    );
  }

  const taskConditions = [
    inArray(taskTable.projectId, projectIds),
    ne(taskTable.status, "archived"),
  ];
  const confFilter = taskConfidentialitySqlFilter(userId, canViewConf);
  if (confFilter) taskConditions.push(confFilter);
  if (restrictedResponsable) taskConditions.push(eq(taskTable.userId, userId));
  if (onlyOrders === "true") taskConditions.push(eq(taskTable.isOrder, true));
  const cleanEjeId = ejeId?.trim();
  if (cleanEjeId) taskConditions.push(eq(taskTable.ejeId, cleanEjeId));

  const [columns, rawTasks] = await Promise.all([
    db
      .select({
        id: columnTable.id,
        projectId: columnTable.projectId,
        slug: columnTable.slug,
        name: columnTable.name,
        isFinal: columnTable.isFinal,
      })
      .from(columnTable)
      .where(inArray(columnTable.projectId, projectIds)),
    db
      .select({
        id: taskTable.id,
        projectId: taskTable.projectId,
        projectName: projectTable.name,
        projectSlug: projectTable.slug,
        number: taskTable.number,
        title: taskTable.title,
        status: taskTable.status,
        columnId: taskTable.columnId,
        priority: taskTable.priority,
        dueDate: taskTable.dueDate,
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
      .orderBy(asc(taskTable.dueDate), asc(taskTable.createdAt)),
  ]);

  const taskIds = rawTasks.map((t) => t.id);
  const unidadesMap =
    taskIds.length > 0
      ? await getTaskUnidadesMap(taskIds)
      : new Map<string, TaskUnidadSummary[]>();

  const columnById = new Map(columns.map((col) => [col.id, col]));
  const columnByProjectSlug = new Map<string, (typeof columns)[number]>();
  for (const col of columns) {
    const key = `${col.projectId}::${col.slug}`;
    if (!columnByProjectSlug.has(key)) {
      columnByProjectSlug.set(key, col);
    }
  }

  const searchLower = search?.trim().toLowerCase() ?? "";

  const tareasConAsignaciones = rawTasks
    .map((row) => {
      const col =
        (row.columnId ? columnById.get(row.columnId) : undefined) ??
        columnByProjectSlug.get(`${row.projectId}::${row.status}`);
      const isFinal = col
        ? col.isFinal
        : row.status === "done" || row.status === "completed";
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
              cedulaEnmascarada: meta.cedulaEnmascarada,
              cargo: row.assigneeCargo ?? null,
              telefono: row.assigneeTelefono ?? null,
              correo: row.assigneeCorreo ?? null,
              nacionalidad: row.assigneeNacionalidad ?? null,
            }
          : null;

      return {
        id: row.id,
        projectId: row.projectId,
        projectName: row.projectName,
        projectSlug: row.projectSlug,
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
        asignaciones: unidadesMap.get(row.id) ?? [],
      };
    })
    .filter((t) => {
      if (!searchLower) return true;
      const haystack = [
        t.title,
        t.orderFolio,
        t.projectName,
        t.ejeAccion,
        t.objetivoEstrategico,
        t.responsable?.name,
        ...t.asignaciones.map((u) => `${u.sigla} ${u.nombre}`),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(searchLower);
    });

  const seguimientoRaw = calcularSeguimientoPorUnidad(
    unidadesCatalog,
    tareasConAsignaciones,
    semaforoCfg.umbrales,
    { timeZone },
  );

  const unidadesFiltered = searchLower
    ? seguimientoRaw.filter(
        (u) =>
          u.ordenes.length > 0 ||
          u.sigla.toLowerCase().includes(searchLower) ||
          u.nombre.toLowerCase().includes(searchLower),
      )
    : seguimientoRaw;

  const unidadesRanked = rankearSeguimientoUnidades(
    unidadesFiltered,
    "criticidad",
  );

  const conAsignaciones = unidadesRanked.filter((u) => u.totalAsignadas > 0);
  const cumplimientoGlobalPct =
    conAsignaciones.length > 0
      ? Math.round(
          conAsignaciones.reduce(
            (acc, u) => acc + (u.porcentajePromedio ?? 0),
            0,
          ) / conAsignaciones.length,
        )
      : null;

  const distinctTaskIds = new Set<string>();
  let totalVencidas = 0;
  let verde = 0;
  let ambar = 0;
  let rojo = 0;
  let sinDatos = 0;

  for (const u of unidadesRanked) {
    if (u.semaforo === "verde") verde += 1;
    else if (u.semaforo === "ambar") ambar += 1;
    else if (u.semaforo === "rojo") rojo += 1;
    else sinDatos += 1;

    totalVencidas += u.vencidas;
    for (const o of u.ordenes) {
      distinctTaskIds.add(o.taskId);
    }
  }

  return c.json(
    {
      scope: {
        workspaceId,
        projectId: projectMeta?.id ?? null,
        projectName: projectMeta?.name ?? null,
        projectSlug: projectMeta?.slug ?? null,
      },
      umbrales: semaforoCfg.umbrales,
      umbralesOrigen: semaforoCfg.origen,
      estados: estadosCatalog,
      ejes: ejesCatalog,
      resumen: {
        totalUnidades: unidadesRanked.length,
        conAsignaciones: conAsignaciones.length,
        sinDatos,
        verde,
        ambar,
        rojo,
        totalOrdenes: distinctTaskIds.size,
        totalVencidas,
        cumplimientoGlobalPct,
      },
      unidades: unidadesRanked,
    },
    200,
  );
});

export const semaforoConfigRouter = apiRouter<
  BaseVariables & { workspaceId: string }
>()
  .openapi(getSemaforoConfigRoute, async (c) => {
    const { workspaceId } = c.req.valid("query");
    const cfg = await getSemaforoUnidadesConfig(workspaceId);
    return c.json(cfg, 200);
  })
  .openapi(updateSemaforoConfigRoute, async (c) => {
    const {
      workspaceId,
      verdeMinPct,
      ambarMinPct,
      ambarDiasAtraso,
      rojoDiasAtraso,
      rojoMinVencidas,
    } = c.req.valid("json");
    const userId = c.get("userId");

    const saved = await upsertSemaforoUnidadesConfig(
      workspaceId,
      {
        verdeMinPct,
        ambarMinPct,
        ambarDiasAtraso,
        rojoDiasAtraso,
        rojoMinVencidas,
      },
      userId,
    );
    return c.json(saved, 200);
  });
