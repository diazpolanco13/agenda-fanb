import { and, count, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../database";
import { pushSubscriptionTable } from "../database/schema";
import { getAgendaPublicUrl } from "../ntfy/client";
import { sendWebPushToUser } from "./deliver";
import {
  normalizeSubscribePayload,
  type SubscribeWebPushInput,
} from "./schema";
import { getOrCreateVapidKeys } from "./vapid";

async function countUserSubscriptions(userId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(pushSubscriptionTable)
    .where(eq(pushSubscriptionTable.userId, userId));

  return Number(row?.value ?? 0);
}

export async function getVapidPublicKey(): Promise<{ publicKey: string }> {
  const keys = await getOrCreateVapidKeys();
  return { publicKey: keys.publicKey };
}

export async function getWebPushStatus(userId: string): Promise<{
  supported: boolean;
  enabled: boolean;
  subscriptionCount: number;
}> {
  const subscriptionCount = await countUserSubscriptions(userId);
  return {
    supported: true,
    enabled: subscriptionCount > 0,
    subscriptionCount,
  };
}

export async function subscribeWebPush(
  userId: string,
  input: SubscribeWebPushInput,
  fallbackUserAgent?: string | null,
): Promise<{ ok: boolean; subscriptionCount: number }> {
  const normalized = normalizeSubscribePayload(input);
  const userAgent =
    normalized.userAgent ?? fallbackUserAgent?.slice(0, 512) ?? null;

  await db
    .insert(pushSubscriptionTable)
    .values({
      userId,
      endpoint: normalized.endpoint,
      p256dh: normalized.p256dh,
      auth: normalized.auth,
      userAgent,
    })
    .onConflictDoUpdate({
      target: pushSubscriptionTable.endpoint,
      set: {
        userId,
        p256dh: normalized.p256dh,
        auth: normalized.auth,
        userAgent,
      },
    });

  const subscriptionCount = await countUserSubscriptions(userId);
  return { ok: true, subscriptionCount };
}

export async function unsubscribeWebPush(
  userId: string,
  endpoint: string,
): Promise<{ ok: boolean; removed: boolean; subscriptionCount: number }> {
  const deleted = await db
    .delete(pushSubscriptionTable)
    .where(
      and(
        eq(pushSubscriptionTable.userId, userId),
        eq(pushSubscriptionTable.endpoint, endpoint.trim()),
      ),
    )
    .returning({ id: pushSubscriptionTable.id });

  const subscriptionCount = await countUserSubscriptions(userId);
  return {
    ok: true,
    removed: deleted.length > 0,
    subscriptionCount,
  };
}

export async function sendWebPushTest(userId: string): Promise<{
  ok: boolean;
  sent: number;
  removed: number;
  sentAt: string;
}> {
  const subscriptionCount = await countUserSubscriptions(userId);
  if (subscriptionCount === 0) {
    throw new HTTPException(400, {
      message: "No hay dispositivos suscritos a notificaciones Web Push.",
    });
  }

  const agendaBaseUrl = getAgendaPublicUrl();
  const dashboardUrl = agendaBaseUrl
    ? `${agendaBaseUrl}/dashboard`
    : "/dashboard";
  const result = await sendWebPushToUser({
    userId,
    title: "Prueba de AGENDA",
    body: "Notificaciones en este dispositivo activadas. Recibirás alertas del Despacho Ministerial aquí.",
    url: dashboardUrl,
    tag: "agenda-webpush-test",
    data: {
      type: "webpush_test",
      url: dashboardUrl,
    },
  });

  if (result.sent === 0 && result.removed === 0) {
    throw new HTTPException(502, {
      message: "No se pudo entregar la notificación de prueba al navegador.",
    });
  }

  return {
    ok: result.sent > 0,
    sent: result.sent,
    removed: result.removed,
    sentAt: new Date().toISOString(),
  };
}
