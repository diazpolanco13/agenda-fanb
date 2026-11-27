import { getApiUrl } from "@/fetchers/get-api-url";
import { HttpError } from "@/lib/http-error";

export type VapidPublicKeyResponse = {
  publicKey: string;
};

export type WebPushStatus = {
  supported: boolean;
  enabled: boolean;
  subscriptionCount: number;
};

export type WebPushSubscribeInput = {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
};

export type WebPushSubscribeResponse = {
  ok: boolean;
  subscriptionCount: number;
};

export type WebPushUnsubscribeResponse = {
  ok: boolean;
  removed: boolean;
  subscriptionCount: number;
};

export type WebPushTestResponse = {
  ok: boolean;
  sent: number;
  removed: number;
  sentAt: string;
};

async function webPushRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(getApiUrl(`/webpush${path}`), {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    ...init,
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as T;
}

export function getVapidPublicKey(): Promise<VapidPublicKeyResponse> {
  return webPushRequest<VapidPublicKeyResponse>("/vapid-public-key");
}

export function getWebPushStatus(): Promise<WebPushStatus> {
  return webPushRequest<WebPushStatus>("/status");
}

export function subscribeWebPush(
  payload: WebPushSubscribeInput,
): Promise<WebPushSubscribeResponse> {
  return webPushRequest<WebPushSubscribeResponse>("/subscribe", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function unsubscribeWebPush(
  endpoint: string,
): Promise<WebPushUnsubscribeResponse> {
  return webPushRequest<WebPushUnsubscribeResponse>("/unsubscribe", {
    method: "DELETE",
    body: JSON.stringify({ endpoint }),
  });
}

export function sendWebPushTest(): Promise<WebPushTestResponse> {
  return webPushRequest<WebPushTestResponse>("/test", {
    method: "POST",
  });
}
