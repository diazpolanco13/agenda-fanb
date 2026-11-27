import { z } from "../openapi";

export const subscribeWebPushNestedSchema = z.object({
  endpoint: z.string().url().min(1),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  userAgent: z.string().max(512).optional(),
});

export const subscribeWebPushFlatSchema = z.object({
  endpoint: z.string().url().min(1),
  p256dh: z.string().min(1),
  auth: z.string().min(1),
  userAgent: z.string().max(512).optional(),
});

export const subscribeWebPushBody = z.union([
  subscribeWebPushNestedSchema,
  subscribeWebPushFlatSchema,
]);

export type SubscribeWebPushInput = z.infer<typeof subscribeWebPushBody>;

export function normalizeSubscribePayload(input: SubscribeWebPushInput): {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
} {
  if ("keys" in input) {
    return {
      endpoint: input.endpoint.trim(),
      p256dh: input.keys.p256dh.trim(),
      auth: input.keys.auth.trim(),
      userAgent: input.userAgent?.trim() || null,
    };
  }

  return {
    endpoint: input.endpoint.trim(),
    p256dh: input.p256dh.trim(),
    auth: input.auth.trim(),
    userAgent: input.userAgent?.trim() || null,
  };
}

export const unsubscribeWebPushBody = z.object({
  endpoint: z.string().url().min(1),
});

export const vapidPublicKeyResponseSchema = z
  .object({
    publicKey: z.string(),
  })
  .openapi("VapidPublicKeyResponse");

export const webPushStatusSchema = z
  .object({
    supported: z.boolean(),
    enabled: z.boolean(),
    subscriptionCount: z.number().int().nonnegative(),
  })
  .openapi("WebPushStatus");

export const webPushSubscribeResponseSchema = z
  .object({
    ok: z.boolean(),
    subscriptionCount: z.number().int().nonnegative(),
  })
  .openapi("WebPushSubscribeResponse");

export const webPushUnsubscribeResponseSchema = z
  .object({
    ok: z.boolean(),
    removed: z.boolean(),
    subscriptionCount: z.number().int().nonnegative(),
  })
  .openapi("WebPushUnsubscribeResponse");

export const webPushTestResponseSchema = z
  .object({
    ok: z.boolean(),
    sent: z.number().int().nonnegative(),
    removed: z.number().int().nonnegative(),
    sentAt: z.string(),
  })
  .openapi("WebPushTestResponse");
