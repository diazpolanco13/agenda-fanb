import { isSmtpConfigured, sendNotificationEmail } from "@kaneo/email";
import { and, eq, exists, isNull, or } from "drizzle-orm";
import db from "../database";
import {
  agendaNtfySubscriptionTable,
  dailyBriefSentTable,
  pushSubscriptionTable,
  userTable,
  workspaceTable,
  workspaceUserTable,
} from "../database/schema";
import {
  type DailyBriefScheduleConfig,
  isValidHoraHHmm,
} from "../institucion/defaults";
import { getDailyBriefSchedule } from "../institucion/service";
import {
  getDateKeyInTimeZone,
  getLocalHourMinuteInTimeZone,
  resolveSafeTimeZone,
} from "../institucion/timezone";
import { decryptSecret } from "../notification-preferences/secrets";
import {
  getAgendaPublicUrl,
  isNtfyConfigured,
  publishNtfyMessage,
} from "../ntfy/client";
import { sendWebPushToUser } from "../webpush/deliver";
import {
  type DailyBrief,
  type DailyBriefItem,
  generateDailyBriefForUser,
} from "./generator";

function formatItemLine(item: DailyBriefItem): string {
  const ref = item.orderFolio ?? `${item.projectSlug}-${item.number ?? 0}`;
  return `- [${ref}] ${item.title}`;
}

export function formatDailyBriefText(brief: DailyBrief): string {
  const lines: string[] = [
    `${brief.saludo}`,
    `${brief.fechaLarga}`,
    "",
    brief.parrafoEjecutivo,
    "",
    `Resumen: Vencidas (${brief.contadores.vencidas}) · Vencen hoy (${brief.contadores.venceHoy}) · Órdenes nuevas (${brief.contadores.ordenesNuevas}) · Agenda del día (${brief.contadores.agendaDia}) · Visto bueno (${brief.contadores.pendientesVistoBueno})`,
  ];

  const highlights: DailyBriefItem[] = [];
  const seen = new Set<string>();
  const orderedLists = [
    brief.items.vencidas,
    brief.items.venceHoy,
    brief.items.pendientesVistoBueno,
    brief.items.ordenesNuevas,
    brief.items.agendaDia,
  ];

  for (const list of orderedLists) {
    for (const item of list) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      highlights.push(item);
      if (highlights.length >= 5) break;
    }
    if (highlights.length >= 5) break;
  }

  if (highlights.length > 0) {
    lines.push("", "Prioridades:");
    for (const item of highlights) {
      lines.push(formatItemLine(item));
    }
  }

  return lines.join("\n");
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatDailyBriefHtml(brief: DailyBrief): string {
  const paragraphs = formatDailyBriefText(brief)
    .split("\n")
    .map((line) => (line ? `<p>${escapeHtml(line)}</p>` : "<br />"))
    .join("");
  return `<div>${paragraphs}</div>`;
}

export async function sendDailyBriefEmailHook(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ sent: boolean; reason?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: "smtp_not_configured" };
  }

  try {
    const publicBaseUrl = getAgendaPublicUrl();
    const result = await sendNotificationEmail(input.to, input.subject, {
      title: input.subject,
      message: input.text,
      locale: "es",
      actionUrl: publicBaseUrl ?? undefined,
      actionLabel: "Abrir AGENDA",
    });

    if (result.success) {
      return { sent: true };
    }

    return {
      sent: false,
      reason:
        result.reason === "SMTP_NOT_CONFIGURED"
          ? "smtp_not_configured"
          : (result.reason ?? "smtp_error"),
    };
  } catch (error) {
    return {
      sent: false,
      reason: error instanceof Error ? error.message : "smtp_error",
    };
  }
}

const DAILY_BRIEF_WINDOW_MINUTES = 15;

export function shouldRunDailyBriefNow(
  now: Date,
  schedule: DailyBriefScheduleConfig,
): { shouldRun: boolean; dateKey: string; timeZone: string } {
  const timeZone = resolveSafeTimeZone(schedule.zonaHoraria);
  const { hour, minute, dateKey } = getLocalHourMinuteInTimeZone(now, timeZone);

  if (!schedule.activo || !isValidHoraHHmm(schedule.hora)) {
    return { shouldRun: false, dateKey, timeZone };
  }

  const [targetHStr, targetMStr] = schedule.hora.split(":");
  const targetH = Number.parseInt(targetHStr ?? "0", 10);
  const targetM = Number.parseInt(targetMStr ?? "0", 10);
  const nowMinutes = hour * 60 + minute;
  const targetMinutes = targetH * 60 + targetM;

  const shouldRun =
    nowMinutes >= targetMinutes &&
    nowMinutes < targetMinutes + DAILY_BRIEF_WINDOW_MINUTES;

  return { shouldRun, dateKey, timeZone };
}

export async function checkScheduledDailyBriefs(
  now: Date = new Date(),
): Promise<{ degraded: boolean; sentCount: number }> {
  const schedule = await getDailyBriefSchedule();
  const check = shouldRunDailyBriefNow(now, schedule);
  if (!check.shouldRun) {
    return { degraded: false, sentCount: 0 };
  }
  return runScheduledDailyBriefs(now, check.timeZone);
}

export async function runScheduledDailyBriefs(
  now: Date = new Date(),
  timeZoneOverride?: string | null,
): Promise<{ degraded: boolean; sentCount: number }> {
  const ntfyAvailable = isNtfyConfigured();
  const smtpAvailable = isSmtpConfigured();

  const timeZone = resolveSafeTimeZone(
    timeZoneOverride ?? (await getDailyBriefSchedule()).zonaHoraria,
  );
  const dateKey = getDateKeyInTimeZone(now, timeZone);
  const hasActiveNtfy = and(
    eq(agendaNtfySubscriptionTable.enabled, true),
    eq(agendaNtfySubscriptionTable.eventDailyBrief, true),
  );
  const hasActiveWebPush = and(
    exists(
      db
        .select({ id: pushSubscriptionTable.id })
        .from(pushSubscriptionTable)
        .where(eq(pushSubscriptionTable.userId, userTable.id)),
    ),
    or(
      isNull(agendaNtfySubscriptionTable.id),
      eq(agendaNtfySubscriptionTable.eventDailyBrief, true),
    ),
  );

  const subscriptions = await db
    .select({
      userId: userTable.id,
      userEmail: userTable.email,
      workspaceId: workspaceUserTable.workspaceId,
      workspaceName: workspaceTable.name,
      ntfyEnabled: agendaNtfySubscriptionTable.enabled,
      topicEncrypted: agendaNtfySubscriptionTable.topicEncrypted,
    })
    .from(workspaceUserTable)
    .innerJoin(userTable, eq(workspaceUserTable.userId, userTable.id))
    .innerJoin(
      workspaceTable,
      eq(workspaceTable.id, workspaceUserTable.workspaceId),
    )
    .leftJoin(
      agendaNtfySubscriptionTable,
      eq(agendaNtfySubscriptionTable.userId, userTable.id),
    )
    .where(
      and(
        eq(userTable.banned, false),
        isNull(workspaceTable.archivedAt),
        or(hasActiveNtfy, hasActiveWebPush),
      ),
    );

  let degraded = false;
  let sentCount = 0;

  for (const row of subscriptions) {
    const [claimed] = await db
      .insert(dailyBriefSentTable)
      .values({
        userId: row.userId,
        workspaceId: row.workspaceId,
        dateKey,
        channels: [],
      })
      .onConflictDoNothing({
        target: [
          dailyBriefSentTable.userId,
          dailyBriefSentTable.workspaceId,
          dailyBriefSentTable.dateKey,
        ],
      })
      .returning({ id: dailyBriefSentTable.id });

    if (!claimed) continue;

    try {
      const brief = await generateDailyBriefForUser(
        row.workspaceId,
        row.userId,
        { useLlm: true, now, timeZone },
      );
      const text = formatDailyBriefText(brief);
      const html = formatDailyBriefHtml(brief);
      const channels: string[] = [];
      const agendaBaseUrl = getAgendaPublicUrl();
      const workspaceUrl = agendaBaseUrl
        ? `${agendaBaseUrl}/dashboard/workspace/${row.workspaceId}`
        : `/dashboard/workspace/${row.workspaceId}`;
      const workspaceClickUrl = agendaBaseUrl ? workspaceUrl : null;

      if (ntfyAvailable && row.ntfyEnabled && row.topicEncrypted) {
        const topic = decryptSecret(row.topicEncrypted);
        if (topic) {
          try {
            await publishNtfyMessage({
              topic,
              title: `Parte diario — ${row.workspaceName}`,
              body: text,
              priority: brief.contadores.vencidas > 0 ? 4 : 3,
              tags: "clipboard,calendar",
              clickUrl: workspaceClickUrl,
            });
            channels.push("ntfy");
          } catch (error) {
            degraded = true;
            console.error(
              `[parte-diario] Error enviando ntfy a ${row.userId}:`,
              error,
            );
          }
        }
      }

      try {
        const pushResult = await sendWebPushToUser({
          userId: row.userId,
          title: `Parte diario — ${row.workspaceName}`,
          body: brief.parrafoEjecutivo || text,
          url: workspaceUrl,
          tag: `daily-brief-${dateKey}-${row.workspaceId}`,
          data: {
            type: "daily_brief",
            workspaceId: row.workspaceId,
            dateKey,
            url: workspaceUrl,
          },
        });
        if (pushResult.sent > 0) {
          channels.push("web_push");
        }
      } catch (error) {
        degraded = true;
        console.error(
          `[parte-diario] Error enviando web push a ${row.userId}:`,
          error,
        );
      }

      if (smtpAvailable && row.userEmail) {
        const emailResult = await sendDailyBriefEmailHook({
          to: row.userEmail,
          subject: `Parte diario — ${brief.fechaLarga}`,
          text,
          html,
        });
        if (emailResult.sent) {
          channels.push("email");
        }
      }

      if (channels.length > 0) {
        await db
          .update(dailyBriefSentTable)
          .set({ channels })
          .where(eq(dailyBriefSentTable.id, claimed.id));
        sentCount += 1;
      } else {
        await db
          .delete(dailyBriefSentTable)
          .where(eq(dailyBriefSentTable.id, claimed.id));
      }
    } catch (error) {
      degraded = true;
      await db
        .delete(dailyBriefSentTable)
        .where(eq(dailyBriefSentTable.id, claimed.id))
        .catch(() => {});
      console.error(
        `[parte-diario] Error generando parte para ${row.userId} en ${row.workspaceId}:`,
        error,
      );
    }
  }

  return { degraded, sentCount };
}
