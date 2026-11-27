import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import {
  getConfidentialAuthorizedWorkspaceIds,
  taskConfidentialitySqlFilter,
} from "../../confidentiality/access";
import db from "../../database";
import {
  columnTable,
  labelTable,
  militarPerfilTable,
  personaSigefanbTable,
  projectTable,
  taskTable,
  userTable,
  workspaceTable,
} from "../../database/schema";
import { projectAccessCondition } from "../../project-access/project-access-condition";
import { calcularPorcentajeOrden } from "../../grandes-unidades/calculo";
import {
  getTaskUnidadesMap,
  type TaskUnidadSummary,
} from "../../grandes-unidades/helpers";
import { getDayBoundsInTimeZone } from "../../institucion/timezone";
import { maskTaskAssigneeFields } from "../mask-assignee-fields";
import { getDefaultTimeZone } from "../../institucion/zona-horaria";
import { taskIsCompleted } from "../task-is-completed";
import { resolveReadableTaskWorkspaces } from "./resolve-accessible-workspaces";

// Home and My tasks render this list whole, so it stays one bounded page.
export const ASSIGNED_TASKS_LIMIT = 100;
export const ASSIGNED_TASKS_RICH_LIMIT = 250;

const DAY_MS = 24 * 60 * 60 * 1000;

function getInstitutionalDayBounds(timeZone: string, now = new Date()) {
  const { startToday: startOfToday, endToday: endOfToday } =
    getDayBoundsInTimeZone(now, timeZone);
  const sevenDaysAgo = new Date(startOfToday.getTime() - 7 * DAY_MS);
  const thirtyDaysAgo = new Date(startOfToday.getTime() - 30 * DAY_MS);
  return { startOfToday, endOfToday, sevenDaysAgo, thirtyDaysAgo };
}

const priorityRank = sql<number>`CASE
  WHEN ${taskTable.priority} = 'urgent' THEN 4
  WHEN ${taskTable.priority} = 'high' THEN 3
  WHEN ${taskTable.priority} = 'medium' THEN 2
  WHEN ${taskTable.priority} = 'low' THEN 1
  ELSE 0
END`;

const isTaskFinalExpr = sql<boolean>`coalesce((
  select ${columnTable.isFinal} from ${columnTable}
  where ${columnTable.id} = ${taskTable.columnId}
    and ${columnTable.projectId} = ${taskTable.projectId}
), ${taskIsCompleted})`;

export type GetAssignedTasksOptions = {
  includeCompleted?: boolean;
  allWorkspaces?: boolean;
};

async function getAssignedTasks(
  workspaceId: string,
  userId: string,
  countOnly = false,
  options: GetAssignedTasksOptions = {},
) {
  const includeCompleted = options.includeCompleted === true;
  const allWorkspaces = options.allWorkspaces === true;

  const [targetWorkspaceIds, authorizedConfWsIds, timeZone] = await Promise.all(
    [
      resolveReadableTaskWorkspaces(workspaceId, userId, allWorkspaces),
      getConfidentialAuthorizedWorkspaceIds(userId),
      getDefaultTimeZone(workspaceId),
    ],
  );

  const authorizedConfList = [...authorizedConfWsIds];
  const confFilter =
    authorizedConfList.length > 0
      ? or(
          inArray(projectTable.workspaceId, authorizedConfList),
          taskConfidentialitySqlFilter(userId, false),
        )
      : taskConfidentialitySqlFilter(userId, false);

  const openCondition = sql`not ${isTaskFinalExpr}`;
  const { startOfToday, endOfToday, sevenDaysAgo, thirtyDaysAgo } =
    getInstitutionalDayBounds(timeZone);

  const workspaceScope =
    targetWorkspaceIds.length === 1
      ? eq(projectTable.workspaceId, targetWorkspaceIds[0]!)
      : inArray(projectTable.workspaceId, targetWorkspaceIds);

  const openAndMine = and(
    workspaceScope,
    isNull(projectTable.archivedAt),
    isNull(workspaceTable.archivedAt),
    eq(taskTable.userId, userId),
    ne(taskTable.status, "archived"),
    openCondition,
    projectAccessCondition(userId, projectTable.id),
    confFilter,
  );

  const totalsQuery = db
    .select({ total: count() })
    .from(taskTable)
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .innerJoin(workspaceTable, eq(projectTable.workspaceId, workspaceTable.id))
    .where(openAndMine);

  if (countOnly) {
    const [totals] = await totalsQuery;
    return { tasks: [], total: Number(totals?.total ?? 0) };
  }

  const listWhere = includeCompleted
    ? and(
        workspaceScope,
        isNull(projectTable.archivedAt),
        isNull(workspaceTable.archivedAt),
        eq(taskTable.userId, userId),
        ne(taskTable.status, "archived"),
        or(
          openCondition,
          and(isTaskFinalExpr, gte(taskTable.updatedAt, thirtyDaysAgo)),
        ),
        projectAccessCondition(userId, projectTable.id),
        confFilter,
      )
    : openAndMine;

  // Existing databases may contain duplicate slugs from concurrent column
  // creation. A lateral lookup must return at most one decoration per task.
  const statusColumn = db
    .select({
      name: columnTable.name,
      icon: columnTable.icon,
      isFinal: columnTable.isFinal,
    })
    .from(columnTable)
    .where(
      and(
        eq(columnTable.projectId, taskTable.projectId),
        eq(columnTable.slug, taskTable.status),
      ),
    )
    .orderBy(
      sql`case when ${columnTable.id} = ${taskTable.columnId} then 0 else 1 end`,
      asc(columnTable.position),
      asc(columnTable.createdAt),
      asc(columnTable.id),
    )
    .limit(1)
    .as("assigned_status_column");

  const limit = includeCompleted
    ? ASSIGNED_TASKS_RICH_LIMIT
    : ASSIGNED_TASKS_LIMIT;

  const [tasks, [totals], kpiRows] = await Promise.all([
    db
      .select({
        id: taskTable.id,
        projectId: taskTable.projectId,
        workspaceId: workspaceTable.id,
        workspaceName: workspaceTable.name,
        number: taskTable.number,
        title: taskTable.title,
        status: taskTable.status,
        columnId: taskTable.columnId,
        position: taskTable.position,
        statusName: statusColumn.name,
        statusIcon: statusColumn.icon,
        isFinal: sql<boolean>`coalesce(${statusColumn.isFinal}, false)`,
        priority: taskTable.priority,
        startDate: taskTable.startDate,
        dueDate: taskTable.dueDate,
        createdAt: taskTable.createdAt,
        updatedAt: taskTable.updatedAt,
        userId: taskTable.userId,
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
        projectName: projectTable.name,
        projectSlug: projectTable.slug,
        projectIcon: projectTable.icon,
        assigneeCedula: sql<
          string | null
        >`coalesce(${militarPerfilTable.cedula}, ${personaSigefanbTable.cedula})`,
        assigneeGrado: sql<
          string | null
        >`coalesce(${militarPerfilTable.grado}, ${personaSigefanbTable.grado})`,
        assigneeComponente: sql<
          string | null
        >`coalesce(${militarPerfilTable.componente}, ${personaSigefanbTable.componente})`,
        assigneeUnidad: sql<
          string | null
        >`coalesce(${militarPerfilTable.unidad}, ${personaSigefanbTable.unidad})`,
        assigneeCargo: sql<
          string | null
        >`coalesce(${militarPerfilTable.cargo}, ${personaSigefanbTable.cargo})`,
        assigneeCategoria: sql<
          string | null
        >`coalesce(${militarPerfilTable.categoria}, ${personaSigefanbTable.categoria})`,
        assigneeNacionalidad: sql<
          string | null
        >`coalesce(${militarPerfilTable.nacionalidad}, ${personaSigefanbTable.nacionalidad})`,
        assigneeTelefono: sql<
          string | null
        >`coalesce(${militarPerfilTable.telefono}, ${personaSigefanbTable.telefono})`,
        assigneeCorreo: sql<
          string | null
        >`coalesce(${militarPerfilTable.correo}, ${personaSigefanbTable.correo})`,
        assigneeEsExterno: sql<boolean>`(${taskTable.userId} IS NULL AND ${taskTable.responsablePersonaId} IS NOT NULL)`,
        projectConfidentialityLevel: projectTable.confidentialityLevel,
        confidentialityLevel: taskTable.confidentialityLevel,
        isOrder: taskTable.isOrder,
        orderFolio: taskTable.orderFolio,
        orderOrigin: taskTable.orderOrigin,
        orderQuote: taskTable.orderQuote,
        orderClosureStatus: taskTable.orderClosureStatus,
        orderEvidenceText: taskTable.orderEvidenceText,
        orderEvidenceAssetId: taskTable.orderEvidenceAssetId,
        orderEvidenceSubmittedAt: taskTable.orderEvidenceSubmittedAt,
        orderEvidenceSubmittedBy: taskTable.orderEvidenceSubmittedBy,
        orderReviewedAt: taskTable.orderReviewedAt,
        orderReviewedBy: taskTable.orderReviewedBy,
        orderReviewComment: taskTable.orderReviewComment,
        orderSealHash: taskTable.orderSealHash,
        ejeId: taskTable.ejeId,
        objetivoId: taskTable.objetivoId,
        ejeAccion: taskTable.ejeAccion,
        objetivoEstrategico: taskTable.objetivoEstrategico,
      })
      .from(taskTable)
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .innerJoin(
        workspaceTable,
        eq(projectTable.workspaceId, workspaceTable.id),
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
      .leftJoinLateral(statusColumn, sql`true`)
      .where(listWhere)
      .orderBy(
        sql`case when coalesce(${statusColumn.isFinal}, false) then 1 else 0 end`,
        sql`${taskTable.dueDate} asc nulls last`,
        desc(priorityRank),
        asc(taskTable.createdAt),
        asc(taskTable.id),
      )
      .limit(limit),
    totalsQuery,
    db
      .select({
        isFinal: isTaskFinalExpr,
        dueDate: taskTable.dueDate,
        updatedAt: taskTable.updatedAt,
      })
      .from(taskTable)
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .innerJoin(
        workspaceTable,
        eq(projectTable.workspaceId, workspaceTable.id),
      )
      .where(
        and(
          workspaceScope,
          isNull(projectTable.archivedAt),
          isNull(workspaceTable.archivedAt),
          eq(taskTable.userId, userId),
          ne(taskTable.status, "archived"),
          or(
            openCondition,
            and(isTaskFinalExpr, gte(taskTable.updatedAt, thirtyDaysAgo)),
          ),
          projectAccessCondition(userId, projectTable.id),
          confFilter,
        ),
      ),
  ]);

  const projectIds = [...new Set(tasks.map((task) => task.projectId))];
  const taskIds = tasks.map((task) => task.id);

  const [labels, projectColumns, taskUnidadesMap] = await Promise.all([
    taskIds.length
      ? db
          .select({
            id: labelTable.id,
            name: labelTable.name,
            color: labelTable.color,
            taskId: labelTable.taskId,
          })
          .from(labelTable)
          .where(inArray(labelTable.taskId, taskIds))
          .orderBy(asc(labelTable.name), asc(labelTable.id))
      : [],
    projectIds.length
      ? db
          .select({
            id: columnTable.id,
            projectId: columnTable.projectId,
            slug: columnTable.slug,
            name: columnTable.name,
            icon: columnTable.icon,
            isFinal: columnTable.isFinal,
            position: columnTable.position,
          })
          .from(columnTable)
          .where(inArray(columnTable.projectId, projectIds))
          .orderBy(asc(columnTable.position), asc(columnTable.createdAt))
      : [],
    taskIds.length
      ? getTaskUnidadesMap(taskIds)
      : Promise.resolve(new Map<string, TaskUnidadSummary[]>()),
  ]);

  const labelsByTask = new Map<
    string,
    Array<{ id: string; name: string; color: string }>
  >();
  for (const { taskId, ...label } of labels) {
    if (!taskId) continue;
    const taskLabels = labelsByTask.get(taskId) ?? [];
    taskLabels.push(label);
    labelsByTask.set(taskId, taskLabels);
  }

  const columnsByProject: Record<
    string,
    Array<{
      id: string;
      slug: string;
      name: string;
      icon: string | null;
      isFinal: boolean;
      position: number;
    }>
  > = {};
  for (const col of projectColumns) {
    const list = columnsByProject[col.projectId] ?? [];
    list.push({
      id: col.id,
      slug: col.slug,
      name: col.name,
      icon: col.icon,
      isFinal: col.isFinal,
      position: col.position,
    });
    columnsByProject[col.projectId] = list;
  }

  let overdueCount = 0;
  let dueTodayCount = 0;
  let completedThisWeekCount = 0;
  let completedWithDue30d = 0;
  let completedOnTime30d = 0;

  for (const row of kpiRows) {
    if (!row.isFinal) {
      if (row.dueDate) {
        if (row.dueDate < startOfToday) {
          overdueCount++;
        } else if (row.dueDate >= startOfToday && row.dueDate < endOfToday) {
          dueTodayCount++;
        }
      }
    } else {
      if (row.updatedAt >= sevenDaysAgo) {
        completedThisWeekCount++;
      }
      if (row.updatedAt >= thirtyDaysAgo && row.dueDate) {
        completedWithDue30d++;
        // End of the due day in the configured institutional timezone counts as on time.
        const { endToday: dueEnd } = getDayBoundsInTimeZone(
          row.dueDate,
          timeZone,
        );
        if (row.updatedAt <= dueEnd) {
          completedOnTime30d++;
        }
      }
    }
  }

  const onTimeRate30d =
    completedWithDue30d > 0
      ? Math.round((completedOnTime30d / completedWithDue30d) * 100)
      : null;

  return {
    tasks: tasks.map((task) => {
      const unidades = taskUnidadesMap.get(task.id) ?? [];
      return {
        ...task,
        ...maskTaskAssigneeFields(task),
        labels: labelsByTask.get(task.id) ?? [],
        unidades,
        unidadesCompletadoPct: calcularPorcentajeOrden(unidades).completadoPct,
      };
    }),
    total: Number(totals?.total ?? 0),
    kpis: {
      overdueCount,
      dueTodayCount,
      completedThisWeekCount,
      completedOnTime30d,
      completedWithDue30d,
      onTimeRate30d,
    },
    columnsByProject,
  };
}

export default getAssignedTasks;
