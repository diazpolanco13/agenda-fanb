import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
} from "../notification-preferences/secrets";

const mocks = vi.hoisted(() => {
  const selectImpl = vi.fn();
  const insertImpl = vi.fn();
  const updateImpl = vi.fn();
  const deleteImpl = vi.fn();
  const ntfyFindFirst = vi.fn();
  const userPrefFindFirst = vi.fn();
  const sendNotification = vi.fn();
  const generateVAPIDKeysSpy = vi.fn();

  return {
    selectImpl,
    insertImpl,
    updateImpl,
    deleteImpl,
    ntfyFindFirst,
    userPrefFindFirst,
    sendNotification,
    generateVAPIDKeysSpy,
    db: {
      select: selectImpl,
      insert: insertImpl,
      update: updateImpl,
      delete: deleteImpl,
      query: {
        agendaNtfySubscriptionTable: {
          findFirst: ntfyFindFirst,
        },
        userNotificationPreferenceTable: {
          findFirst: userPrefFindFirst,
        },
      },
    },
  };
});

vi.mock("../database", () => ({
  default: mocks.db,
}));

vi.mock("web-push", async (importOriginal) => {
  const actual = await importOriginal<typeof import("web-push")>();
  return {
    ...actual,
    generateVAPIDKeys: (
      ...args: Parameters<typeof actual.generateVAPIDKeys>
    ) => {
      mocks.generateVAPIDKeysSpy(...args);
      return actual.generateVAPIDKeys(...args);
    },
    sendNotification: mocks.sendNotification,
  };
});

import { generateVAPIDKeys } from "web-push";
import {
  deliverWebPushNotification,
  mapNotificationToWebPush,
  sendWebPushToUser,
} from "./deliver";
import { normalizeSubscribePayload } from "./schema";
import { subscribeWebPush, unsubscribeWebPush } from "./service";
import { getOrCreateVapidKeys, resetVapidCacheForTests } from "./vapid";

describe("webpush VAPID, subscriptions, delivery, and event mapping", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NOTIFICATION_SECRET_ENCRYPTION_KEY =
      "test-notification-secret-key-123456";
    process.env.AGENDA_PUBLIC_URL = "https://agenda.mppd.dev";
    resetVapidCacheForTests();
    mocks.selectImpl.mockReset();
    mocks.insertImpl.mockReset();
    mocks.updateImpl.mockReset();
    mocks.deleteImpl.mockReset();
    mocks.ntfyFindFirst.mockReset();
    mocks.userPrefFindFirst.mockReset();
    mocks.sendNotification.mockReset();
    mocks.generateVAPIDKeysSpy.mockReset();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    resetVapidCacheForTests();
  });

  it("generates VAPID keys once, encrypts private key, and caches in memory", async () => {
    let storedRow: {
      vapidPublicKey: string | null;
      vapidPrivateKeyEncrypted: string | null;
      vapidSubject: string | null;
    } | null = null;

    const fakeDb = {
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            limit: vi.fn(async () => (storedRow ? [storedRow] : [])),
          })),
        })),
      })),
      insert: vi.fn(() => ({
        values: vi.fn(() => ({
          onConflictDoNothing: vi.fn(async () => {}),
        })),
      })),
      update: vi.fn(() => ({
        set: vi.fn((vals: NonNullable<typeof storedRow>) => ({
          where: vi.fn(() => ({
            returning: vi.fn(async () => {
              storedRow = {
                vapidPublicKey: vals.vapidPublicKey,
                vapidPrivateKeyEncrypted: vals.vapidPrivateKeyEncrypted,
                vapidSubject: vals.vapidSubject,
              };
              return [storedRow];
            }),
          })),
        })),
      })),
    };

    const first = await getOrCreateVapidKeys(fakeDb as never);
    expect(mocks.generateVAPIDKeysSpy).toHaveBeenCalledTimes(1);
    expect(first.publicKey.length).toBeGreaterThan(20);
    expect(first.privateKey.length).toBeGreaterThan(20);
    expect(first.subject).toBe("mailto:admin@localhost");

    expect(storedRow).not.toBeNull();
    expect(isEncryptedSecret(storedRow!.vapidPrivateKeyEncrypted)).toBe(true);
    expect(decryptSecret(storedRow!.vapidPrivateKeyEncrypted)).toBe(
      first.privateKey,
    );

    // Second call uses in-memory cache without querying DB or generating again
    const second = await getOrCreateVapidKeys(fakeDb as never);
    expect(second).toEqual(first);
    expect(mocks.generateVAPIDKeysSpy).toHaveBeenCalledTimes(1);
    expect(fakeDb.select).toHaveBeenCalledTimes(1);

    // Even after cache reset, reads encrypted row from DB instead of regenerating
    resetVapidCacheForTests();
    const third = await getOrCreateVapidKeys(fakeDb as never);
    expect(third).toEqual(first);
    expect(mocks.generateVAPIDKeysSpy).toHaveBeenCalledTimes(1);
  });

  it("handles concurrent VAPID initialization race by re-reading persisted row", async () => {
    const existingKeys = generateVAPIDKeys();
    const encrypted = encryptSecret(existingKeys.privateKey) as string;

    let selectCount = 0;
    const fakeDb = {
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            limit: vi.fn(async () => {
              selectCount += 1;
              if (selectCount === 1) {
                return [
                  {
                    vapidPublicKey: null,
                    vapidPrivateKeyEncrypted: null,
                    vapidSubject: null,
                  },
                ];
              }
              return [
                {
                  vapidPublicKey: existingKeys.publicKey,
                  vapidPrivateKeyEncrypted: encrypted,
                  vapidSubject: "mailto:despacho@mppd.dev",
                },
              ];
            }),
          })),
        })),
      })),
      insert: vi.fn(() => ({
        values: vi.fn(() => ({
          onConflictDoNothing: vi.fn(async () => {}),
        })),
      })),
      update: vi.fn(() => ({
        set: vi.fn(() => ({
          where: vi.fn(() => ({
            returning: vi.fn(async () => []),
          })),
        })),
      })),
    };

    const keys = await getOrCreateVapidKeys(fakeDb as never);
    expect(keys.publicKey).toBe(existingKeys.publicKey);
    expect(keys.privateKey).toBe(existingKeys.privateKey);
  });

  it("normalizes both nested keys and flat subscribe payloads", () => {
    expect(
      normalizeSubscribePayload({
        endpoint: " https://push.example/sub/1 ",
        keys: { p256dh: " key1 ", auth: " auth1 " },
        userAgent: " Firefox ",
      }),
    ).toEqual({
      endpoint: "https://push.example/sub/1",
      p256dh: "key1",
      auth: "auth1",
      userAgent: "Firefox",
    });

    expect(
      normalizeSubscribePayload({
        endpoint: "https://push.example/sub/2",
        p256dh: "key2",
        auth: "auth2",
      }),
    ).toEqual({
      endpoint: "https://push.example/sub/2",
      p256dh: "key2",
      auth: "auth2",
      userAgent: null,
    });
  });

  it("enforces user ownership on subscribe and unsubscribe", async () => {
    const capturedInserts: Array<Record<string, unknown>> = [];
    const capturedCounts = [1, 0];

    mocks.insertImpl.mockImplementation(() => ({
      values: (vals: Record<string, unknown>) => {
        capturedInserts.push(vals);
        return {
          onConflictDoUpdate: vi.fn(async () => []),
        };
      },
    }));

    mocks.selectImpl.mockImplementation(() => ({
      from: () => ({
        where: vi.fn(async () => [{ value: capturedCounts.shift() ?? 0 }]),
      }),
    }));

    mocks.deleteImpl.mockImplementation(() => ({
      where: () => ({
        returning: vi.fn(async () => []),
      }),
    }));

    const subResult = await subscribeWebPush("user-a", {
      endpoint: "https://push.example/abc",
      keys: { p256dh: "p256dh-val", auth: "auth-val" },
      userAgent: "Chrome",
    });
    expect(subResult).toEqual({ ok: true, subscriptionCount: 1 });
    expect(capturedInserts[0]).toMatchObject({
      userId: "user-a",
      endpoint: "https://push.example/abc",
    });

    // Unsubscribe returning empty (e.g. owned by another user) reports removed: false
    const unsubResult = await unsubscribeWebPush(
      "user-b",
      "https://push.example/abc",
    );
    expect(unsubResult).toEqual({
      ok: true,
      removed: false,
      subscriptionCount: 0,
    });
  });

  it("sends Web Push notifications and cleans up 404/410 expired subscriptions", async () => {
    const subs = [
      {
        id: "sub-active",
        userId: "user-1",
        endpoint: "https://push.example/active",
        p256dh: "p1",
        auth: "a1",
        userAgent: null,
        createdAt: new Date(),
      },
      {
        id: "sub-gone",
        userId: "user-1",
        endpoint: "https://push.example/gone",
        p256dh: "p2",
        auth: "a2",
        userAgent: null,
        createdAt: new Date(),
      },
      {
        id: "sub-404",
        userId: "user-1",
        endpoint: "https://push.example/missing",
        p256dh: "p3",
        auth: "a3",
        userAgent: null,
        createdAt: new Date(),
      },
    ];

    const vapid = generateVAPIDKeys();
    const encrypted = encryptSecret(vapid.privateKey) as string;
    const deletedIds: string[] = [];

    let selectCall = 0;
    mocks.selectImpl.mockImplementation(() => ({
      from: () => ({
        where: () => {
          selectCall += 1;
          if (selectCall === 1) {
            return Promise.resolve(subs);
          }
          return {
            limit: async () => [
              {
                vapidPublicKey: vapid.publicKey,
                vapidPrivateKeyEncrypted: encrypted,
                vapidSubject: "mailto:despacho@mppd.dev",
              },
            ],
          };
        },
      }),
    }));

    mocks.deleteImpl.mockImplementation(() => ({
      where: (condition: unknown) => {
        deletedIds.push(String(condition));
        return Promise.resolve([]);
      },
    }));

    mocks.sendNotification.mockImplementation(
      async (sub: { endpoint: string }) => {
        if (sub.endpoint.endsWith("/gone")) {
          throw Object.assign(new Error("Gone"), { statusCode: 410 });
        }
        if (sub.endpoint.endsWith("/missing")) {
          throw Object.assign(new Error("Not Found"), { statusCode: 404 });
        }
        return { statusCode: 201, body: "", headers: {} };
      },
    );

    const result = await sendWebPushToUser({
      userId: "user-1",
      title: "Orden del Ministro",
      body: "Cumplir en 24h",
      url: "https://agenda.mppd.dev/dashboard/workspace/ws/project/p/task/t",
      tag: "minister_order-t",
      data: { taskId: "t" },
    });

    expect(result).toEqual({ sent: 1, removed: 2 });
    expect(mocks.sendNotification).toHaveBeenCalledTimes(3);
    expect(deletedIds).toHaveLength(2);

    const firstCallArgs = mocks.sendNotification.mock.calls[0]!;
    const parsedPayload = JSON.parse(String(firstCallArgs[1]));
    expect(parsedPayload).toEqual({
      title: "Orden del Ministro",
      body: "Cumplir en 24h",
      url: "https://agenda.mppd.dev/dashboard/workspace/ws/project/p/task/t",
      tag: "minister_order-t",
      icon: "/pwa-192x192.png",
      badge: "/favicon-96x96.png",
      data: { taskId: "t" },
    });
    expect(firstCallArgs[2]).toMatchObject({
      TTL: 86400,
      vapidDetails: {
        subject: "mailto:despacho@mppd.dev",
        publicKey: vapid.publicKey,
        privateKey: vapid.privateKey,
      },
    });
  });

  it("maps all institutional events including task_reminder, escalations, and daily_brief", () => {
    const events: Array<{
      type: string;
      title?: string | null;
      content?: string | null;
      eventData: Record<string, unknown> | null;
      expectedTitle: string;
    }> = [
      {
        type: "task_assignee_changed",
        eventData: { taskTitle: "Plan Operativo" },
        expectedTitle: "Tarea asignada",
      },
      {
        type: "task_created",
        eventData: { taskTitle: "Plan Operativo" },
        expectedTitle: "Tarea asignada",
      },
      {
        type: "task_mention",
        eventData: { taskTitle: "Plan Operativo", mentionerName: "G/B Pérez" },
        expectedTitle: "G/B Pérez te mencionó",
      },
      {
        type: "task_comment",
        eventData: {
          taskTitle: "Plan Operativo",
          commenterName: "Cnel. Díaz",
          commentPreview: "Listo",
        },
        expectedTitle: "Cnel. Díaz comentó en tu tarea",
      },
      {
        type: "due_date_reminder",
        eventData: { taskTitle: "Plan", reminderType: "due_today" },
        expectedTitle: "Vence hoy",
      },
      {
        type: "due_date_reminder",
        eventData: { taskTitle: "Plan", reminderType: "due_tomorrow" },
        expectedTitle: "Vence mañana",
      },
      {
        type: "task_overdue",
        eventData: { taskTitle: "Plan" },
        expectedTitle: "Tarea vencida",
      },
      {
        type: "minister_order",
        eventData: { taskTitle: "Directiva", folio: "ORD-2026-0001" },
        expectedTitle: "Orden del Ministro",
      },
      {
        type: "order_review_requested",
        eventData: { taskTitle: "Directiva", folio: "ORD-2026-0001" },
        expectedTitle: "Orden ORD-2026-0001 para visto bueno",
      },
      {
        type: "order_approved",
        eventData: { taskTitle: "Directiva", folio: "ORD-2026-0001" },
        expectedTitle: "Visto bueno otorgado (ORD-2026-0001)",
      },
      {
        type: "order_returned",
        eventData: {
          taskTitle: "Directiva",
          folio: "ORD-2026-0001",
          comment: "Adjuntar anexo",
        },
        expectedTitle: "Orden devuelta (ORD-2026-0001)",
      },
      {
        type: "order_escalation_t0",
        eventData: { taskTitle: "Directiva", folio: "ORD-2026-0001" },
        expectedTitle: "Escalamiento T+0 (ORD-2026-0001)",
      },
      {
        type: "order_escalation_t48",
        eventData: { taskTitle: "Directiva", folio: "ORD-2026-0001" },
        expectedTitle: "Escalamiento crítico T+48h (ORD-2026-0001)",
      },
      {
        type: "daily_brief",
        title: "Parte diario — Despacho",
        content: "Resumen ejecutivo.",
        eventData: null,
        expectedTitle: "Parte diario — Despacho",
      },
      {
        type: "task_reminder",
        title: "Recordatorio · DSP-12",
        content: "Cnel. Díaz te recuerda revisar el informe.",
        eventData: { taskTitle: "Revisar informe" },
        expectedTitle: "Recordatorio · DSP-12",
      },
    ];

    for (const item of events) {
      const mapped = mapNotificationToWebPush({
        type: item.type,
        title: item.title ?? null,
        content: item.content ?? null,
        eventData: item.eventData,
      });
      expect(mapped).not.toBeNull();
      expect(mapped?.title).toBe(item.expectedTitle);
    }

    expect(
      mapNotificationToWebPush({
        type: "due_date_reminder",
        title: null,
        content: null,
        eventData: { taskTitle: "Plan", reminderType: "configured_before" },
      }),
    ).toBeNull();
  });

  it("respects user_notification_preference and agenda_ntfy_subscription flags", async () => {
    const ntfyRow = {
      eventTaskAssigned: true,
      eventMentionComment: true,
      eventDueTomorrow: true,
      eventDueToday: true,
      eventOverdue: true,
      eventMinisterOrder: false,
      eventEscalation: true,
      eventDailyBrief: true,
    };

    const userPrefRow = {
      taskAssignmentEnabled: true,
      taskCommentEnabled: false,
      dueDateReminderEnabled: false,
    };

    mocks.ntfyFindFirst.mockResolvedValue(ntfyRow);
    mocks.userPrefFindFirst.mockResolvedValue(userPrefRow);

    // Blocked by agenda_ntfy_subscription.eventMinisterOrder = false
    const resOrder = await deliverWebPushNotification({
      userId: "user-1",
      type: "minister_order",
      title: null,
      content: null,
      eventData: { taskTitle: "Directiva" },
      workspaceId: "ws-1",
      projectId: "proj-1",
      taskId: "task-1",
    });
    expect(resOrder).toBe(false);
    expect(mocks.selectImpl).not.toHaveBeenCalled();

    // Blocked by user_notification_preference.taskCommentEnabled = false
    const resComment = await deliverWebPushNotification({
      userId: "user-1",
      type: "task_comment",
      title: null,
      content: null,
      eventData: { taskTitle: "Directiva", commenterName: "Ana" },
      workspaceId: "ws-1",
      projectId: "proj-1",
      taskId: "task-1",
    });
    expect(resComment).toBe(false);
    expect(mocks.selectImpl).not.toHaveBeenCalled();

    // Blocked by user_notification_preference.dueDateReminderEnabled = false
    const resDue = await deliverWebPushNotification({
      userId: "user-1",
      type: "due_date_reminder",
      title: null,
      content: null,
      eventData: { taskTitle: "Directiva", reminderType: "due_today" },
      workspaceId: "ws-1",
      projectId: "proj-1",
      taskId: "task-1",
    });
    expect(resDue).toBe(false);
    expect(mocks.selectImpl).not.toHaveBeenCalled();

    // Allowed when both allow (even if no push subscriptions exist, queries push_subscription)
    mocks.selectImpl.mockImplementation(() => ({
      from: () => ({
        where: async () => [],
      }),
    }));

    const resAssigned = await deliverWebPushNotification({
      userId: "user-1",
      type: "task_assignee_changed",
      title: null,
      content: null,
      eventData: { taskTitle: "Directiva" },
      workspaceId: "ws-1",
      projectId: "proj-1",
      taskId: "task-1",
    });
    expect(resAssigned).toBe(false);
    expect(mocks.selectImpl).toHaveBeenCalledTimes(1);
  });
});
