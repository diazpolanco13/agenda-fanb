import { and, asc, desc, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { redactInaccessibleMoves } from "../../activity/redact-inaccessible-moves";
import {
  canViewConfidentialInWorkspace,
  taskConfidentialitySqlFilter,
} from "../../confidentiality/access";
import db from "../../database";
import {
  activityTable,
  columnTable,
  discursoBorradorTable,
  granUnidadTable,
  labelTable,
  militarPerfilTable,
  personaSigefanbTable,
  projectTable,
  taskTable,
  userTable,
} from "../../database/schema";
import {
  calcularSeguimientoPorUnidad,
  rankearSeguimientoUnidades,
} from "../../grandes-unidades/calculo";
import { getTaskUnidadesMap } from "../../grandes-unidades/helpers";
import { getSemaforoUnidadesConfig } from "../../grandes-unidades/semaforo-config";
import { getDailyBriefSchedule } from "../../institucion/service";
import {
  getDateKeyInTimeZone,
  getDayBoundsInTimeZone,
} from "../../institucion/timezone";
import { getDefaultTimeZone } from "../../institucion/zona-horaria";
import { projectAccessCondition } from "../../project-access/project-access-condition";
import { isRestrictedResponsable } from "../../utils/is-restricted-responsable";
import { validateWorkspaceAccess } from "../../utils/validate-workspace-access";
import {
  abreviarGrado,
  resolveMilitarySummaryMeta,
  shortDisplayName,
} from "../rank-abbrev";

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVITY_WINDOW_DAYS = 14;
const ACTIVITY_SCAN_LIMIT = 250;
const MAX_AGENDA_HOY = 10;
const MAX_ORDENES_RECIENTES = 8;
const MAX_TOP_RESPONSABLES = 5;
const MAX_ACTIVIDAD_COMPACTA = 12;

const PRIORITY_WEIGHT: Record<string, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
  "no-priority": 0,
};

function getInstitutionalWindow(timeZone: string, now = new Date()) {
  const {
    dateKey: todayKey,
    startToday,
    endToday,
  } = getDayBoundsInTimeZone(now, timeZone);
  const inicioHoyCaracas = startToday;
  const finHoyCaracas = endToday;
  const finSemanaCaracas = new Date(startToday.getTime() + 8 * DAY_MS);
  return { todayKey, inicioHoyCaracas, finHoyCaracas, finSemanaCaracas };
}

function priorityScore(priority: string | null | undefined): number {
  return PRIORITY_WEIGHT[priority ?? "no-priority"] ?? 0;
}

function isOrderLabelName(name: string): boolean {
  const normalized = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toUpperCase();
  return (
    normalized === "ORDEN" ||
    normalized === "ORDENES" ||
    normalized === "ORDEN DEL MINISTRO" ||
    normalized === "ORDEN MINISTERIAL"
  );
}

function hasDiscursoOriginDescription(
  description: string | null | undefined,
): boolean {
  if (!description) return false;
  const lower = description.toLowerCase();
  return (
    lower.includes("origen: discurso") ||
    lower.includes("extraído de discurso") ||
    lower.includes("extraida de discurso") ||
    lower.includes("discurso ministerial")
  );
}

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

function buildCompactActivitySummary(params: {
  actorDisplay: string;
  createTaskCount: number;
  createOrderCount: number;
  commentTaskCount: number;
  updateTaskCount: number;
  totalDistinctTasks: number;
}): string {
  const {
    actorDisplay,
    createTaskCount,
    createOrderCount,
    commentTaskCount,
    updateTaskCount,
    totalDistinctTasks,
  } = params;

  if (createTaskCount > 0 && commentTaskCount === 0 && updateTaskCount === 0) {
    if (createOrderCount === createTaskCount) {
      return `${actorDisplay} creó ${createOrderCount} ${pluralize(createOrderCount, "orden", "órdenes")}`;
    }
    return `${actorDisplay} creó ${createTaskCount} ${pluralize(createTaskCount, "tarea", "tareas")}`;
  }

  if (commentTaskCount > 0 && createTaskCount === 0 && updateTaskCount === 0) {
    return `${actorDisplay} comentó en ${commentTaskCount} ${pluralize(commentTaskCount, "tarea", "tareas")}`;
  }

  return `${actorDisplay} actualizó ${totalDistinctTasks} ${pluralize(totalDistinctTasks, "tarea", "tareas")}`;
}

export async function getExecutiveSummary(
  workspaceId: string,
  userId: string,
  apiKeyId?: string,
) {
  await validateWorkspaceAccess(userId, workspaceId, apiKeyId);

  const [
    restrictedResponsable,
    canViewConf,
    [currentUserRow],
    accessibleProjects,
  ] = await Promise.all([
    isRestrictedResponsable(userId, workspaceId),
    canViewConfidentialInWorkspace(userId, workspaceId),
    db
      .select({
        userId: userTable.id,
        name: userTable.name,
        image: userTable.image,
        cedula: militarPerfilTable.cedula,
        nacionalidad: militarPerfilTable.nacionalidad,
        nombres: militarPerfilTable.nombres,
        apellidos: militarPerfilTable.apellidos,
        grado: militarPerfilTable.grado,
        componente: militarPerfilTable.componente,
        unidad: militarPerfilTable.unidad,
      })
      .from(userTable)
      .leftJoin(militarPerfilTable, eq(userTable.id, militarPerfilTable.userId))
      .where(eq(userTable.id, userId))
      .limit(1),
    db
      .select({
        id: projectTable.id,
        name: projectTable.name,
        slug: projectTable.slug,
        icon: projectTable.icon,
      })
      .from(projectTable)
      .where(
        and(
          eq(projectTable.workspaceId, workspaceId),
          isNull(projectTable.archivedAt),
          projectAccessCondition(userId, projectTable.id),
        ),
      ),
  ]);

  const currentUserMeta = resolveMilitarySummaryMeta({
    userId,
    nacionalidad: currentUserRow?.nacionalidad,
    grado: currentUserRow?.grado,
    componente: currentUserRow?.componente,
    unidad: currentUserRow?.unidad,
    cedula: currentUserRow?.cedula,
    image: currentUserRow?.image,
  });

  const usuario = {
    userId,
    name: currentUserRow?.name ?? "Usuario",
    nombres: currentUserRow?.nombres ?? null,
    apellidos: currentUserRow?.apellidos ?? null,
    grado: currentUserMeta.grado,
    gradoCorto: abreviarGrado(
      currentUserMeta.grado,
      currentUserRow?.componente,
      currentUserRow?.unidad,
    ),
    componente: currentUserRow?.componente ?? null,
    unidad: currentUserRow?.unidad ?? null,
    cedula: currentUserMeta.cedulaEnmascarada,
    cedulaEnmascarada: currentUserMeta.cedulaEnmascarada,
    insignia: currentUserMeta.insignia,
    fotoUrl: currentUserMeta.fotoUrl,
    restrictedResponsable,
  };

  if (accessibleProjects.length === 0) {
    return {
      usuario,
      kpis: {
        vencidas: 0,
        vencenHoy: 0,
        vencenSemana: 0,
        ordenesPendientes: 0,
        cumplimientoATiempoPct: null as number | null,
        cumplimientoEnPlazo: 0,
        cumplimientoBase: 0,
        totalAbiertas: 0,
        totalCompletadas: 0,
      },
      agendaHoy: [],
      ordenesRecientes: [],
      topResponsables: [],
      cumplimientoPorUnidad: [],
      actividadCompacta: [],
    };
  }

  const projectIds = accessibleProjects.map((project) => project.id);
  const projectById = new Map(
    accessibleProjects.map((project) => [project.id, project]),
  );

  const confTaskFilter = taskConfidentialitySqlFilter(userId, canViewConf);

  const taskConditions = [
    inArray(taskTable.projectId, projectIds),
    ne(taskTable.status, "archived"),
  ];
  if (restrictedResponsable) {
    taskConditions.push(eq(taskTable.userId, userId));
  }
  if (confTaskFilter) {
    taskConditions.push(confTaskFilter);
  }

  const [columns, rawTasks, labelRows, discursoRows, unidadesActivas] =
    await Promise.all([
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
          number: taskTable.number,
          title: taskTable.title,
          description: taskTable.description,
          status: taskTable.status,
          columnId: taskTable.columnId,
          priority: taskTable.priority,
          startDate: taskTable.startDate,
          dueDate: taskTable.dueDate,
          createdAt: taskTable.createdAt,
          isOrder: taskTable.isOrder,
          orderFolio: taskTable.orderFolio,
          orderClosureStatus: taskTable.orderClosureStatus,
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
        .leftJoin(userTable, eq(taskTable.userId, userTable.id))
        .leftJoin(
          militarPerfilTable,
          eq(taskTable.userId, militarPerfilTable.userId),
        )
        .leftJoin(
          personaSigefanbTable,
          eq(taskTable.responsablePersonaId, personaSigefanbTable.id),
        )
        .where(and(...taskConditions)),
      db
        .select({
          taskId: labelTable.taskId,
          name: labelTable.name,
        })
        .from(labelTable)
        .innerJoin(taskTable, eq(labelTable.taskId, taskTable.id))
        .where(inArray(taskTable.projectId, projectIds)),
      db
        .select({
          ordenes: discursoBorradorTable.ordenes,
        })
        .from(discursoBorradorTable)
        .where(
          and(
            eq(discursoBorradorTable.workspaceId, workspaceId),
            eq(discursoBorradorTable.estado, "aprobado"),
          ),
        ),
      db
        .select({
          id: granUnidadTable.id,
          nombre: granUnidadTable.nombre,
          sigla: granUnidadTable.sigla,
          color: granUnidadTable.color,
          orden: granUnidadTable.orden,
        })
        .from(granUnidadTable)
        .where(
          and(
            eq(granUnidadTable.workspaceId, workspaceId),
            isNull(granUnidadTable.archivadaEn),
          ),
        )
        .orderBy(asc(granUnidadTable.orden), asc(granUnidadTable.nombre)),
    ]);

  const columnById = new Map(columns.map((column) => [column.id, column]));
  const columnByProjectSlug = new Map<string, (typeof columns)[number]>();
  for (const column of columns) {
    const key = `${column.projectId}::${column.slug}`;
    if (!columnByProjectSlug.has(key)) {
      columnByProjectSlug.set(key, column);
    }
  }

  const orderTaskIds = new Set<string>();
  for (const label of labelRows) {
    if (label.taskId && isOrderLabelName(label.name)) {
      orderTaskIds.add(label.taskId);
    }
  }
  for (const draft of discursoRows) {
    for (const orden of draft.ordenes ?? []) {
      if (orden.createdTaskId) {
        orderTaskIds.add(orden.createdTaskId);
      }
    }
  }

  const timeZone = await getDefaultTimeZone(workspaceId);
  const { inicioHoyCaracas, finHoyCaracas, finSemanaCaracas } =
    getInstitutionalWindow(timeZone);

  const enrichedTasks = rawTasks.map((task) => {
    const column =
      (task.columnId ? columnById.get(task.columnId) : undefined) ??
      columnByProjectSlug.get(`${task.projectId}::${task.status}`);
    const isCompleted = column
      ? column.isFinal
      : task.status === "done" || task.status === "completed";
    const esOrden =
      Boolean(task.isOrder) ||
      orderTaskIds.has(task.id) ||
      hasDiscursoOriginDescription(task.description);
    const project = projectById.get(task.projectId);

    const hasAssignee = Boolean(task.assigneeId || task.responsablePersonaId);
    const assigneeMeta = hasAssignee
      ? resolveMilitarySummaryMeta({
          userId: task.assigneeId,
          personaId: task.responsablePersonaId,
          nacionalidad: task.assigneeNacionalidad,
          grado: task.assigneeGrado,
          componente: task.assigneeComponente,
          unidad: task.assigneeUnidad,
          cedula: task.assigneeCedula,
          image: task.assigneeImage,
        })
      : null;

    return {
      id: task.id,
      projectId: task.projectId,
      projectName: project?.name ?? "Proyecto",
      projectSlug: project?.slug ?? "PRJ",
      projectIcon: project?.icon ?? null,
      number: task.number,
      title: task.title,
      status: task.status,
      statusName: column?.name ?? null,
      priority: task.priority,
      startDate: task.startDate,
      dueDate: task.dueDate,
      createdAt: task.createdAt,
      isCompleted,
      esOrden,
      orderFolio: task.orderFolio,
      orderClosureStatus: task.orderClosureStatus,
      responsable:
        hasAssignee && assigneeMeta
          ? {
              userId: task.assigneeId ?? null,
              personaId: task.responsablePersonaId ?? null,
              esExterno: Boolean(!task.assigneeId && task.responsablePersonaId),
              name: task.assigneeName ?? "Responsable",
              nombres: task.assigneeNombres ?? null,
              apellidos: task.assigneeApellidos ?? null,
              grado: assigneeMeta.grado,
              categoria: task.assigneeCategoria ?? null,
              componente: task.assigneeComponente ?? null,
              unidad: task.assigneeUnidad ?? null,
              cedula: assigneeMeta.cedulaEnmascarada,
              cedulaEnmascarada: assigneeMeta.cedulaEnmascarada,
              cargo: task.assigneeCargo ?? null,
              telefono: task.assigneeTelefono ?? null,
              correo: task.assigneeCorreo ?? null,
              nacionalidad: task.assigneeNacionalidad ?? null,
              fotoUrl: assigneeMeta.fotoUrl,
              insignia: assigneeMeta.insignia,
            }
          : null,
    };
  });

  // KPIs
  let vencidas = 0;
  let vencenHoy = 0;
  let vencenSemana = 0;
  let ordenesPendientes = 0;
  let totalAbiertas = 0;
  let totalCompletadas = 0;
  let tasksWithDueCount = 0;
  let tasksWithDueOnTimeCount = 0;

  for (const task of enrichedTasks) {
    const isOrderClosed =
      task.isCompleted || task.orderClosureStatus === "cerrada";

    if (task.esOrden && !isOrderClosed) {
      ordenesPendientes += 1;
    }

    if (task.isCompleted) {
      totalCompletadas += 1;
    } else {
      totalAbiertas += 1;
      if (task.dueDate) {
        if (task.dueDate < inicioHoyCaracas) {
          vencidas += 1;
        } else if (task.dueDate < finHoyCaracas) {
          vencenHoy += 1;
        }
        if (
          task.dueDate >= inicioHoyCaracas &&
          task.dueDate < finSemanaCaracas
        ) {
          vencenSemana += 1;
        }
      }
    }

    if (task.dueDate) {
      tasksWithDueCount += 1;
      if (task.isCompleted || task.dueDate >= inicioHoyCaracas) {
        tasksWithDueOnTimeCount += 1;
      }
    }
  }

  let cumplimientoBase = 0;
  let cumplimientoEnPlazo = 0;
  let cumplimientoATiempoPct: number | null = null;
  if (tasksWithDueCount > 0) {
    cumplimientoBase = tasksWithDueCount;
    cumplimientoEnPlazo = tasksWithDueOnTimeCount;
    cumplimientoATiempoPct = Math.round(
      (tasksWithDueOnTimeCount / tasksWithDueCount) * 100,
    );
  } else if (enrichedTasks.length > 0) {
    cumplimientoBase = enrichedTasks.length;
    cumplimientoEnPlazo = totalCompletadas;
    cumplimientoATiempoPct = Math.round(
      (totalCompletadas / enrichedTasks.length) * 100,
    );
  }

  // Agenda de hoy (Caracas)
  const isTodayCaracas = (date: Date | null) =>
    date !== null && date >= inicioHoyCaracas && date < finHoyCaracas;

  const agendaHoy = enrichedTasks
    .filter(
      (task) => isTodayCaracas(task.dueDate) || isTodayCaracas(task.startDate),
    )
    .sort((a, b) => {
      if (a.isCompleted !== b.isCompleted) {
        return a.isCompleted ? 1 : -1;
      }
      const priorityDiff =
        priorityScore(b.priority) - priorityScore(a.priority);
      if (priorityDiff !== 0) return priorityDiff;
      const aTime = (a.dueDate ?? a.startDate)?.getTime() ?? 0;
      const bTime = (b.dueDate ?? b.startDate)?.getTime() ?? 0;
      return aTime - bTime;
    })
    .slice(0, MAX_AGENDA_HOY)
    .map((task) => ({
      id: task.id,
      projectId: task.projectId,
      projectName: task.projectName,
      projectSlug: task.projectSlug,
      projectIcon: task.projectIcon,
      number: task.number,
      title: task.title,
      status: task.status,
      statusName: task.statusName,
      priority: task.priority,
      completada: task.isCompleted,
      esOrden: task.esOrden,
      startDate: task.startDate,
      dueDate: task.dueDate,
      responsable: task.responsable,
    }));

  // Órdenes recientes del Ministro (solo tareas clasificadas como orden, pendientes primero)
  const ordenesRecientes = enrichedTasks
    .filter((task) => task.esOrden)
    .sort((a, b) => {
      const aClosed = a.isCompleted || a.orderClosureStatus === "cerrada";
      const bClosed = b.isCompleted || b.orderClosureStatus === "cerrada";
      if (aClosed !== bClosed) {
        return aClosed ? 1 : -1;
      }
      return b.createdAt.getTime() - a.createdAt.getTime();
    })
    .slice(0, MAX_ORDENES_RECIENTES)
    .map((task) => ({
      id: task.id,
      projectId: task.projectId,
      projectName: task.projectName,
      projectSlug: task.projectSlug,
      number: task.number,
      title: task.title,
      status: task.status,
      statusName: task.statusName,
      priority: task.priority,
      completada: task.isCompleted || task.orderClosureStatus === "cerrada",
      esOrden: task.esOrden,
      orderFolio: task.orderFolio,
      orderClosureStatus: task.orderClosureStatus,
      dueDate: task.dueDate,
      createdAt: task.createdAt,
      responsable: task.responsable,
    }));

  // Top 5 responsables con más pendientes
  const statsByResponsable = new Map<
    string,
    {
      userId: string | null;
      personaId: string | null;
      esExterno: boolean;
      name: string;
      nombres: string | null;
      apellidos: string | null;
      grado: string | null;
      categoria: string | null;
      componente: string | null;
      unidad: string | null;
      cedula: string | null;
      cargo: string | null;
      telefono: string | null;
      correo: string | null;
      nacionalidad: string | null;
      fotoUrl: string | null;
      insignia: string | null;
      abiertas: number;
      vencidas: number;
      completadas: number;
    }
  >();

  for (const task of enrichedTasks) {
    if (!task.responsable) continue;
    const respKey = task.responsable.userId
      ? `u:${task.responsable.userId}`
      : `p:${task.responsable.personaId}`;
    let entry = statsByResponsable.get(respKey);
    if (!entry) {
      const created = {
        ...task.responsable,
        abiertas: 0,
        vencidas: 0,
        completadas: 0,
      };
      statsByResponsable.set(respKey, created);
      entry = created;
    }
    if (task.isCompleted) {
      entry.completadas += 1;
    } else {
      entry.abiertas += 1;
      if (task.dueDate && task.dueDate < inicioHoyCaracas) {
        entry.vencidas += 1;
      }
    }
  }

  const topResponsables = Array.from(statsByResponsable.values())
    .filter((item) => item.abiertas > 0)
    .sort((a, b) => {
      if (b.abiertas !== a.abiertas) return b.abiertas - a.abiertas;
      if (b.vencidas !== a.vencidas) return b.vencidas - a.vencidas;
      return a.name.localeCompare(b.name, "es-VE");
    })
    .slice(0, MAX_TOP_RESPONSABLES);

  // Actividad compacta (últimos 14 días agrupada por actor + día Caracas)
  const since14Days = new Date(
    inicioHoyCaracas.getTime() - (ACTIVITY_WINDOW_DAYS - 1) * DAY_MS,
  );
  const activityConditions = [
    inArray(taskTable.projectId, projectIds),
    gte(activityTable.createdAt, since14Days),
  ];
  if (restrictedResponsable) {
    activityConditions.push(eq(taskTable.userId, userId));
  }
  if (confTaskFilter) {
    activityConditions.push(confTaskFilter);
  }

  const rawActivities = await db
    .select({
      id: activityTable.id,
      type: activityTable.type,
      createdAt: activityTable.createdAt,
      eventData: activityTable.eventData,
      userId: activityTable.userId,
      userName: userTable.name,
      userImage: userTable.image,
      actorCedula: militarPerfilTable.cedula,
      actorNacionalidad: militarPerfilTable.nacionalidad,
      actorNombres: militarPerfilTable.nombres,
      actorApellidos: militarPerfilTable.apellidos,
      actorGrado: militarPerfilTable.grado,
      actorCategoria: militarPerfilTable.categoria,
      actorComponente: militarPerfilTable.componente,
      actorUnidad: militarPerfilTable.unidad,
      actorCargo: militarPerfilTable.cargo,
      actorTelefono: militarPerfilTable.telefono,
      actorCorreo: militarPerfilTable.correo,
      externalUserName: activityTable.externalUserName,
      externalUserAvatar: activityTable.externalUserAvatar,
      taskId: taskTable.id,
      taskTitle: taskTable.title,
      taskNumber: taskTable.number,
      projectId: projectTable.id,
      projectSlug: projectTable.slug,
    })
    .from(activityTable)
    .innerJoin(taskTable, eq(activityTable.taskId, taskTable.id))
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .leftJoin(userTable, eq(activityTable.userId, userTable.id))
    .leftJoin(
      militarPerfilTable,
      eq(activityTable.userId, militarPerfilTable.userId),
    )
    .where(and(...activityConditions))
    .orderBy(desc(activityTable.createdAt), desc(activityTable.id))
    .limit(ACTIVITY_SCAN_LIMIT);

  const activities = await redactInaccessibleMoves(userId, rawActivities);

  type ActivityBucket = {
    key: string;
    actorUserId: string | null;
    actorNombre: string;
    actorNombres: string | null;
    actorApellidos: string | null;
    actorGrado: string | null;
    actorCategoria: string | null;
    actorComponente: string | null;
    actorUnidad: string | null;
    actorCargo: string | null;
    actorTelefono: string | null;
    actorCorreo: string | null;
    actorNacionalidad: string | null;
    actorFotoUrl: string | null;
    actorCedula: string | null;
    actorDisplay: string;
    dia: string;
    ultimaHora: Date;
    ultimaTarea: {
      id: string;
      number: number | null;
      title: string;
      projectId: string;
      projectSlug: string;
    };
    distinctTasks: Set<string>;
    createdTasks: Set<string>;
    createdOrders: Set<string>;
    commentedTasks: Set<string>;
    updatedTasks: Set<string>;
  };

  const buckets = new Map<string, ActivityBucket>();

  for (const row of activities) {
    const actorKey = row.userId
      ? `u:${row.userId}`
      : row.externalUserName
        ? `ext:${row.externalUserName}`
        : "system";
    const dia = getDateKeyInTimeZone(row.createdAt, timeZone);
    const bucketKey = `${actorKey}::${dia}`;

    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      const actorNombre = row.userName || row.externalUserName || "Sistema";
      const actorMeta = resolveMilitarySummaryMeta({
        userId: row.userId,
        nacionalidad: row.actorNacionalidad,
        grado: row.actorGrado,
        componente: row.actorComponente,
        unidad: row.actorUnidad,
        cedula: row.actorCedula,
        image: row.userImage ?? row.externalUserAvatar,
      });
      const gradoCorto = abreviarGrado(
        actorMeta.grado,
        row.actorComponente,
        row.actorUnidad,
      );
      const shortName = shortDisplayName(actorNombre) || actorNombre;
      const actorDisplay = gradoCorto
        ? `${gradoCorto} ${shortName}`
        : shortName;

      bucket = {
        key: bucketKey,
        actorUserId: row.userId ?? null,
        actorNombre,
        actorNombres: row.actorNombres ?? null,
        actorApellidos: row.actorApellidos ?? null,
        actorGrado: actorMeta.grado,
        actorCategoria: row.actorCategoria ?? null,
        actorComponente: row.actorComponente ?? null,
        actorUnidad: row.actorUnidad ?? null,
        actorCargo: row.actorCargo ?? null,
        actorTelefono: row.actorTelefono ?? null,
        actorCorreo: row.actorCorreo ?? null,
        actorNacionalidad: row.actorNacionalidad ?? null,
        actorFotoUrl: actorMeta.fotoUrl,
        actorCedula: actorMeta.cedulaEnmascarada,
        actorDisplay,
        dia,
        ultimaHora: row.createdAt,
        ultimaTarea: {
          id: row.taskId,
          number: row.taskNumber,
          title: row.taskTitle,
          projectId: row.projectId,
          projectSlug: row.projectSlug,
        },
        distinctTasks: new Set(),
        createdTasks: new Set(),
        createdOrders: new Set(),
        commentedTasks: new Set(),
        updatedTasks: new Set(),
      };
      buckets.set(bucketKey, bucket);
    }

    bucket.distinctTasks.add(row.taskId);
    if (
      row.type === "create" ||
      row.type === "created" ||
      row.type === "task"
    ) {
      bucket.createdTasks.add(row.taskId);
      if (orderTaskIds.has(row.taskId)) {
        bucket.createdOrders.add(row.taskId);
      }
    } else if (row.type === "comment") {
      bucket.commentedTasks.add(row.taskId);
    } else {
      bucket.updatedTasks.add(row.taskId);
    }
  }

  const actividadCompacta = Array.from(buckets.values())
    .sort((a, b) => b.ultimaHora.getTime() - a.ultimaHora.getTime())
    .slice(0, MAX_ACTIVIDAD_COMPACTA)
    .map((bucket) => ({
      id: bucket.key,
      actorUserId: bucket.actorUserId,
      actorNombre: bucket.actorNombre,
      actorNombres: bucket.actorNombres,
      actorApellidos: bucket.actorApellidos,
      actorGrado: bucket.actorGrado,
      actorCategoria: bucket.actorCategoria,
      actorComponente: bucket.actorComponente,
      actorUnidad: bucket.actorUnidad,
      actorCargo: bucket.actorCargo,
      actorTelefono: bucket.actorTelefono,
      actorCorreo: bucket.actorCorreo,
      actorNacionalidad: bucket.actorNacionalidad,
      actorFotoUrl: bucket.actorFotoUrl,
      actorCedula: bucket.actorCedula,
      dia: bucket.dia,
      resumen: buildCompactActivitySummary({
        actorDisplay: bucket.actorDisplay,
        createTaskCount: bucket.createdTasks.size,
        createOrderCount: bucket.createdOrders.size,
        commentTaskCount: bucket.commentedTasks.size,
        updateTaskCount: bucket.updatedTasks.size,
        totalDistinctTasks: bucket.distinctTasks.size,
      }),
      cantidad: bucket.distinctTasks.size,
      ultimaHora: bucket.ultimaHora,
      ultimaTarea: bucket.ultimaTarea,
    }));

  const [taskUnidadesMap, semaforoCfg, scheduleCfg] = await Promise.all([
    unidadesActivas.length > 0 && enrichedTasks.length > 0
      ? getTaskUnidadesMap(enrichedTasks.map((t) => t.id))
      : Promise.resolve(new Map()),
    getSemaforoUnidadesConfig(workspaceId),
    getDailyBriefSchedule(),
  ]);

  const seguimientoUnidades = calcularSeguimientoPorUnidad(
    unidadesActivas,
    enrichedTasks.map((t) => ({
      id: t.id,
      projectId: t.projectId,
      projectName: t.projectName,
      projectSlug: t.projectSlug,
      number: t.number,
      title: t.title,
      status: t.status,
      statusName: t.statusName,
      isFinal: t.isCompleted,
      priority: t.priority,
      dueDate: t.dueDate,
      isOrder: t.esOrden,
      orderFolio: t.orderFolio,
      orderClosureStatus: t.orderClosureStatus,
      ejeId: null,
      ejeAccion: null,
      objetivoId: null,
      objetivoEstrategico: null,
      responsable: t.responsable,
      asignaciones: taskUnidadesMap.get(t.id) ?? [],
    })),
    semaforoCfg.umbrales,
    { timeZone: scheduleCfg.zonaHoraria },
  );

  const cumplimientoPorUnidad = rankearSeguimientoUnidades(
    seguimientoUnidades,
    "cumplimiento",
  ).map((u) => ({
    granUnidadId: u.granUnidadId,
    nombre: u.nombre,
    sigla: u.sigla,
    color: u.color,
    orden: u.orden,
    totalAsignadas: u.totalAsignadas,
    completadas: u.completadas,
    noCompletadas: u.noCompletadas,
    porcentajePromedio: u.porcentajePromedio,
    vencidas: u.vencidas,
    maxDiasAtraso: u.maxDiasAtraso,
    semaforo: u.semaforo,
    semaforoMotivo: u.semaforoMotivo,
    ordenMasAtrasada: u.ordenMasAtrasada
      ? {
          taskId: u.ordenMasAtrasada.taskId,
          projectId: u.ordenMasAtrasada.projectId,
          orderFolio: u.ordenMasAtrasada.orderFolio,
          title: u.ordenMasAtrasada.title,
          diasAtraso: u.ordenMasAtrasada.diasAtraso,
        }
      : null,
  }));

  return {
    usuario,
    kpis: {
      vencidas,
      vencenHoy,
      vencenSemana,
      ordenesPendientes,
      cumplimientoATiempoPct,
      cumplimientoEnPlazo,
      cumplimientoBase,
      totalAbiertas,
      totalCompletadas,
    },
    agendaHoy,
    ordenesRecientes,
    topResponsables,
    cumplimientoPorUnidad,
    actividadCompacta,
  };
}
