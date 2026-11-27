import { and, eq, inArray, isNotNull, isNull, lte, ne, or } from "drizzle-orm";
import db from "../database";
import {
  columnTable,
  orderEscalationSentTable,
  projectTable,
  taskTable,
  userTable,
  workspaceUserTable,
} from "../database/schema";
import type { EscalationLevelConfig } from "../institucion/defaults";
import { getEscalationLevels } from "../institucion/service";
import {
  dispatchNotification,
  persistNotification,
} from "../notification/controllers/create-notification";
import {
  getRoleCapabilitiesMap,
  resolveRolesHaveCapability,
  type RoleCapabilities,
} from "../roles/capabilities";
import { splitRoles } from "../utils/split-roles";
import { workspaceIsActive } from "../workspace/archive/active-workspace-sql";

const HOUR_MS = 60 * 60 * 1000;

export type OrderEscalationLevel = string;

function sortActiveLevels(
  levels: readonly EscalationLevelConfig[],
): EscalationLevelConfig[] {
  return levels
    .filter((lvl) => lvl.activo)
    .slice()
    .sort((a, b) => {
      if (a.horasTrasVencimiento !== b.horasTrasVencimiento) {
        return a.horasTrasVencimiento - b.horasTrasVencimiento;
      }
      return a.orden - b.orden;
    });
}

/**
 * Clasifica el nivel máximo de escalamiento alcanzado según los niveles configurados.
 */
export function classifyEscalationLevel(
  dueDate: Date,
  now: Date,
  levels: readonly EscalationLevelConfig[],
): EscalationLevelConfig | null {
  const applicable = getApplicableEscalationLevels(dueDate, now, levels);
  return applicable[applicable.length - 1] ?? null;
}

/**
 * Devuelve todos los niveles activos aplicables ordenados por umbral ascendente.
 */
export function getApplicableEscalationLevels(
  dueDate: Date,
  now: Date,
  levels: readonly EscalationLevelConfig[],
): EscalationLevelConfig[] {
  const overdueMs = now.getTime() - dueDate.getTime();
  if (overdueMs < 0) return [];

  return sortActiveLevels(levels).filter(
    (lvl) => overdueMs >= lvl.horasTrasVencimiento * HOUR_MS,
  );
}

function resolveNotificationTypeForLevel(level: EscalationLevelConfig): string {
  if (level.clave === "t0_jefe_despacho") return "order_escalation_t0";
  if (level.clave === "t48_ministro") return "order_escalation_t48";
  return "order_escalation";
}

function resolveEscalationTitleAndBody(params: {
  level: EscalationLevelConfig;
  folio: string | null;
  taskTitle: string;
}): { title: string; content: string } {
  const folioPrefix = params.folio ? `[${params.folio}] ` : "";
  const title = params.level.nombre;
  const content =
    params.level.horasTrasVencimiento > 0
      ? `${folioPrefix}«${params.taskTitle}» superó las ${params.level.horasTrasVencimiento} horas de vencimiento sin aprobación.`
      : `${folioPrefix}«${params.taskTitle}» alcanzó su fecha límite sin aprobación.`;
  return { title, content };
}

function filterRecipientsForLevel(
  members: Array<{ userId: string; role: string }>,
  level: EscalationLevelConfig,
  capabilitiesMap: ReadonlyMap<string, RoleCapabilities>,
): string[] {
  const recipientIds = new Set<string>();
  const explicitRoles = new Set(
    level.rolesDestinatarios.map((r) => r.trim()).filter(Boolean),
  );

  for (const member of members) {
    const roles = splitRoles(member.role);
    if (explicitRoles.size > 0) {
      if (roles.some((role) => explicitRoles.has(role))) {
        recipientIds.add(member.userId);
      }
    } else if (
      resolveRolesHaveCapability(roles, "recibeEscalamiento", capabilitiesMap)
    ) {
      recipientIds.add(member.userId);
    }
  }

  return [...recipientIds];
}

async function claimAndNotifyEscalation(params: {
  taskId: string;
  taskTitle: string;
  folio: string | null;
  dueDate: Date;
  assigneeName: string | null;
  projectId: string;
  workspaceId: string;
  level: EscalationLevelConfig;
  recipientUserId: string;
}): Promise<boolean> {
  const notificationType = resolveNotificationTypeForLevel(params.level);
  const { title, content } = resolveEscalationTitleAndBody({
    level: params.level,
    folio: params.folio,
    taskTitle: params.taskTitle,
  });

  const notification = await db.transaction(async (tx) => {
    const [claimed] = await tx
      .insert(orderEscalationSentTable)
      .values({
        taskId: params.taskId,
        level: params.level.clave,
        levelNombre: params.level.nombre,
        horasUmbral: params.level.horasTrasVencimiento,
        recipientUserId: params.recipientUserId,
      })
      .onConflictDoNothing({
        target: [
          orderEscalationSentTable.taskId,
          orderEscalationSentTable.level,
          orderEscalationSentTable.recipientUserId,
        ],
      })
      .returning();

    if (!claimed) return null;

    const created = await persistNotification(
      {
        userId: params.recipientUserId,
        type: notificationType,
        title,
        content,
        eventData: {
          taskTitle: params.taskTitle,
          folio: params.folio,
          dueDate: params.dueDate.toISOString(),
          assigneeName: params.assigneeName,
          level: params.level.clave,
          levelNombre: params.level.nombre,
          horasUmbral: params.level.horasTrasVencimiento,
          projectId: params.projectId,
          workspaceId: params.workspaceId,
        },
        resourceId: params.taskId,
        resourceType: "task",
      },
      tx,
    );

    if (!created) {
      await tx
        .delete(orderEscalationSentTable)
        .where(eq(orderEscalationSentTable.id, claimed.id));
    }

    return created;
  });

  if (!notification) return false;
  await dispatchNotification(notification);
  return true;
}

/**
 * Revisa órdenes vencidas no aprobadas y despacha escalamientos según los
 * niveles configurados en `ajuste_institucional` y capacidades de roles en BD.
 */
export async function checkOrderEscalations(
  now = new Date(),
): Promise<{ degraded: boolean; sentCount: number }> {
  let degraded = false;
  let sentCount = 0;

  let levels: EscalationLevelConfig[];
  let capabilitiesMap: Map<string, RoleCapabilities>;
  try {
    [levels, capabilitiesMap] = await Promise.all([
      getEscalationLevels(),
      getRoleCapabilitiesMap(),
    ]);
  } catch (error) {
    console.error("Failed to load escalation configuration:", error);
    return { degraded: true, sentCount: 0 };
  }

  if (levels.length === 0) {
    return { degraded: false, sentCount: 0 };
  }

  let overdueOrders: Array<{
    id: string;
    title: string;
    dueDate: Date | null;
    orderFolio: string | null;
    projectId: string;
    workspaceId: string;
    assigneeName: string | null;
  }>;

  try {
    overdueOrders = await db
      .select({
        id: taskTable.id,
        title: taskTable.title,
        dueDate: taskTable.dueDate,
        orderFolio: taskTable.orderFolio,
        projectId: taskTable.projectId,
        workspaceId: projectTable.workspaceId,
        assigneeName: userTable.name,
      })
      .from(taskTable)
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .leftJoin(columnTable, eq(taskTable.columnId, columnTable.id))
      .leftJoin(userTable, eq(taskTable.userId, userTable.id))
      .where(
        and(
          eq(taskTable.isOrder, true),
          ne(taskTable.orderClosureStatus, "aprobada"),
          ne(taskTable.status, "archived"),
          isNull(projectTable.archivedAt),
          isNotNull(taskTable.dueDate),
          lte(taskTable.dueDate, now),
          or(isNull(columnTable.isFinal), eq(columnTable.isFinal, false)),
          workspaceIsActive(projectTable.workspaceId),
        ),
      );
  } catch (error) {
    console.error("Failed to query overdue orders for escalation:", error);
    return { degraded: true, sentCount: 0 };
  }

  if (overdueOrders.length === 0) {
    return { degraded: false, sentCount: 0 };
  }

  const workspaceIds = [...new Set(overdueOrders.map((o) => o.workspaceId))];

  let members: Array<{
    workspaceId: string;
    userId: string;
    role: string;
  }>;
  try {
    members = await db
      .select({
        workspaceId: workspaceUserTable.workspaceId,
        userId: workspaceUserTable.userId,
        role: workspaceUserTable.role,
      })
      .from(workspaceUserTable)
      .where(inArray(workspaceUserTable.workspaceId, workspaceIds));
  } catch (error) {
    console.error("Failed to load workspace escalation recipients:", error);
    return { degraded: true, sentCount: 0 };
  }

  const membersByWorkspace = new Map<
    string,
    Array<{ userId: string; role: string }>
  >();

  for (const member of members) {
    let list = membersByWorkspace.get(member.workspaceId);
    if (!list) {
      list = [];
      membersByWorkspace.set(member.workspaceId, list);
    }
    list.push({ userId: member.userId, role: member.role });
  }

  const workspaceLevelsCache = new Map<string, EscalationLevelConfig[]>();

  for (const order of overdueOrders) {
    if (!order.dueDate) continue;

    let wsLevels = workspaceLevelsCache.get(order.workspaceId);
    if (!wsLevels) {
      wsLevels = await getEscalationLevels(order.workspaceId).catch(
        () => levels,
      );
      workspaceLevelsCache.set(order.workspaceId, wsLevels);
    }

    const applicableLevels = getApplicableEscalationLevels(
      order.dueDate,
      now,
      wsLevels,
    );
    if (applicableLevels.length === 0) continue;

    const wsMembers = membersByWorkspace.get(order.workspaceId) ?? [];
    if (wsMembers.length === 0) continue;

    for (const level of applicableLevels) {
      const targetUserIds = filterRecipientsForLevel(
        wsMembers,
        level,
        capabilitiesMap,
      );

      for (const recipientUserId of targetUserIds) {
        try {
          const sent = await claimAndNotifyEscalation({
            taskId: order.id,
            taskTitle: order.title,
            folio: order.orderFolio,
            dueDate: order.dueDate,
            assigneeName: order.assigneeName,
            projectId: order.projectId,
            workspaceId: order.workspaceId,
            level,
            recipientUserId,
          });
          if (sent) {
            sentCount += 1;
          }
        } catch (error) {
          degraded = true;
          console.error("Failed to send order escalation:", {
            taskId: order.id,
            level: level.clave,
            recipientUserId,
            error,
          });
        }
      }
    }
  }

  return { degraded, sentCount };
}
