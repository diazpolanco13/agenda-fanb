import { eq } from "drizzle-orm";
import { sendNotification } from "web-push";
import db from "../database";
import {
  agendaNtfySubscriptionTable,
  pushSubscriptionTable,
  userNotificationPreferenceTable,
} from "../database/schema";
import {
  type AgendaNtfyPayload,
  buildPublicTaskClickUrl,
  mapNotificationToAgendaNtfy,
} from "../ntfy/deliver";
import { getOrCreateVapidKeys } from "./vapid";

export type WebPushEventPreferences = {
  eventTaskAssigned: boolean;
  eventMentionComment: boolean;
  eventDueTomorrow: boolean;
  eventDueToday: boolean;
  eventOverdue: boolean;
  eventMinisterOrder: boolean;
  eventEscalation: boolean;
  eventDailyBrief: boolean;
};

const DEFAULT_EVENT_PREFERENCES: WebPushEventPreferences = {
  eventTaskAssigned: true,
  eventMentionComment: true,
  eventDueTomorrow: true,
  eventDueToday: true,
  eventOverdue: true,
  eventMinisterOrder: true,
  eventEscalation: true,
  eventDailyBrief: true,
};

function getString(
  data: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  const val = data?.[key];
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

export function mapNotificationToWebPush(
  notification: {
    type: string;
    title: string | null;
    content: string | null;
    eventData: Record<string, unknown> | null;
  },
  preferences: WebPushEventPreferences = DEFAULT_EVENT_PREFERENCES,
): AgendaNtfyPayload | null {
  if (notification.type === "task_reminder") {
    const taskTitle = getString(notification.eventData, "taskTitle");
    return {
      title: notification.title?.trim() || "Recordatorio de tarea",
      body:
        notification.content?.trim() ||
        (taskTitle
          ? `Recordatorio de seguimiento sobre «${taskTitle}».`
          : "Tienes un recordatorio de seguimiento en AGENDA."),
      priority: 4,
      tags: "bell",
    };
  }

  return mapNotificationToAgendaNtfy(notification, preferences);
}

export async function sendWebPushToUser(input: {
  userId: string;
  title: string;
  body: string;
  url: string;
  tag?: string;
  data?: Record<string, unknown>;
}): Promise<{ sent: number; removed: number }> {
  const subscriptions = await db
    .select()
    .from(pushSubscriptionTable)
    .where(eq(pushSubscriptionTable.userId, input.userId));

  if (subscriptions.length === 0) {
    return { sent: 0, removed: 0 };
  }

  const vapid = await getOrCreateVapidKeys();
  const payload = JSON.stringify({
    title: input.title,
    body: input.body,
    url: input.url,
    tag: input.tag,
    icon: "/pwa-192x192.png",
    badge: "/favicon-96x96.png",
    data: input.data ?? { url: input.url },
  });

  let sent = 0;
  let removed = 0;

  for (const sub of subscriptions) {
    try {
      await sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        payload,
        {
          vapidDetails: {
            subject: vapid.subject,
            publicKey: vapid.publicKey,
            privateKey: vapid.privateKey,
          },
          TTL: 86400,
        },
      );
      sent += 1;
    } catch (error) {
      const statusCode =
        typeof error === "object" &&
        error !== null &&
        "statusCode" in error &&
        typeof (error as { statusCode?: unknown }).statusCode === "number"
          ? (error as { statusCode: number }).statusCode
          : undefined;

      if (statusCode === 404 || statusCode === 410) {
        await db
          .delete(pushSubscriptionTable)
          .where(eq(pushSubscriptionTable.id, sub.id));
        removed += 1;
        continue;
      }

      console.error("Web Push send failed", {
        subscriptionId: sub.id,
        statusCode: statusCode ?? "unknown",
      });
    }
  }

  return { sent, removed };
}

function isSuppressedByUserPreference(
  type: string,
  preference:
    | Pick<
        typeof userNotificationPreferenceTable.$inferSelect,
        | "taskAssignmentEnabled"
        | "taskCommentEnabled"
        | "dueDateReminderEnabled"
      >
    | undefined,
): boolean {
  if (!preference) return false;

  if (
    (type === "task_assignee_changed" ||
      type === "task_created" ||
      type === "minister_order") &&
    preference.taskAssignmentEnabled === false
  ) {
    return true;
  }

  if (
    (type === "task_comment" || type === "task_mention") &&
    preference.taskCommentEnabled === false
  ) {
    return true;
  }

  if (
    (type === "due_date_reminder" || type === "task_overdue") &&
    preference.dueDateReminderEnabled === false
  ) {
    return true;
  }

  return false;
}

export async function deliverWebPushNotification(input: {
  userId: string;
  type: string;
  title: string | null;
  content: string | null;
  eventData: Record<string, unknown> | null;
  workspaceId: string | null;
  projectId: string | null;
  taskId: string | null;
}): Promise<boolean> {
  const [ntfySub, userPref] = await Promise.all([
    db.query.agendaNtfySubscriptionTable.findFirst({
      where: eq(agendaNtfySubscriptionTable.userId, input.userId),
    }),
    db.query.userNotificationPreferenceTable.findFirst({
      where: eq(userNotificationPreferenceTable.userId, input.userId),
    }),
  ]);

  if (isSuppressedByUserPreference(input.type, userPref)) {
    return false;
  }

  const eventPreferences: WebPushEventPreferences = ntfySub
    ? {
        eventTaskAssigned: ntfySub.eventTaskAssigned,
        eventMentionComment: ntfySub.eventMentionComment,
        eventDueTomorrow: ntfySub.eventDueTomorrow,
        eventDueToday: ntfySub.eventDueToday,
        eventOverdue: ntfySub.eventOverdue,
        eventMinisterOrder: ntfySub.eventMinisterOrder,
        eventEscalation: ntfySub.eventEscalation,
        eventDailyBrief: ntfySub.eventDailyBrief,
      }
    : DEFAULT_EVENT_PREFERENCES;

  const mapped = mapNotificationToWebPush(
    {
      type: input.type,
      title: input.title,
      content: input.content,
      eventData: input.eventData,
    },
    eventPreferences,
  );
  if (!mapped) {
    return false;
  }

  const workspaceId =
    input.workspaceId ?? getString(input.eventData, "workspaceId");
  const projectId = input.projectId ?? getString(input.eventData, "projectId");
  const relativeFallbackUrl =
    workspaceId && projectId && input.taskId
      ? `/dashboard/workspace/${workspaceId}/project/${projectId}/task/${input.taskId}`
      : "/dashboard";
  const url =
    buildPublicTaskClickUrl({
      workspaceId,
      projectId,
      taskId: input.taskId,
    }) ?? relativeFallbackUrl;

  const result = await sendWebPushToUser({
    userId: input.userId,
    title: mapped.title,
    body: mapped.body,
    url,
    tag: input.taskId ? `${input.type}-${input.taskId}` : input.type,
    data: {
      type: input.type,
      workspaceId,
      projectId,
      taskId: input.taskId,
      url,
    },
  });

  return result.sent > 0;
}
