import {
  apiRouter,
  createRoute,
  errorResponse,
  jsonResponse,
} from "../openapi";
import {
  subscribeWebPushBody,
  unsubscribeWebPushBody,
  vapidPublicKeyResponseSchema,
  webPushStatusSchema,
  webPushSubscribeResponseSchema,
  webPushTestResponseSchema,
  webPushUnsubscribeResponseSchema,
} from "./schema";
import {
  getVapidPublicKey,
  getWebPushStatus,
  sendWebPushTest,
  subscribeWebPush,
  unsubscribeWebPush,
} from "./service";

const getVapidPublicKeyRoute = createRoute({
  method: "get",
  operationId: "getWebPushVapidPublicKey",
  path: "/vapid-public-key",
  tags: ["WebPush"],
  summary: "Obtener clave pública VAPID para suscripción Web Push",
  responses: {
    200: jsonResponse("Clave pública VAPID", vapidPublicKeyResponseSchema),
  },
});

const getWebPushStatusRoute = createRoute({
  method: "get",
  operationId: "getWebPushStatus",
  path: "/status",
  tags: ["WebPush"],
  summary: "Obtener estado y dispositivos Web Push del usuario",
  responses: {
    200: jsonResponse("Estado Web Push", webPushStatusSchema),
  },
});

const subscribeWebPushRoute = createRoute({
  method: "post",
  operationId: "subscribeWebPush",
  path: "/subscribe",
  tags: ["WebPush"],
  summary: "Registrar suscripción Web Push del dispositivo",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: subscribeWebPushBody } },
    },
  },
  responses: {
    200: jsonResponse(
      "Suscripción Web Push registrada",
      webPushSubscribeResponseSchema,
    ),
    400: errorResponse("Suscripción inválida"),
  },
});

const unsubscribeWebPushRoute = createRoute({
  method: "delete",
  operationId: "unsubscribeWebPush",
  path: "/unsubscribe",
  tags: ["WebPush"],
  summary: "Eliminar suscripción Web Push del dispositivo",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: unsubscribeWebPushBody } },
    },
  },
  responses: {
    200: jsonResponse(
      "Suscripción Web Push eliminada",
      webPushUnsubscribeResponseSchema,
    ),
    400: errorResponse("Solicitud inválida"),
  },
});

const testWebPushRoute = createRoute({
  method: "post",
  operationId: "testWebPush",
  path: "/test",
  tags: ["WebPush"],
  summary: "Enviar notificación Web Push de prueba",
  responses: {
    200: jsonResponse("Prueba Web Push enviada", webPushTestResponseSchema),
    400: errorResponse("No hay dispositivos suscritos"),
    502: errorResponse("Error al enviar notificación Web Push"),
  },
});

const webpush = apiRouter()
  .openapi(getVapidPublicKeyRoute, async (c) =>
    c.json(await getVapidPublicKey(), 200),
  )
  .openapi(getWebPushStatusRoute, async (c) =>
    c.json(await getWebPushStatus(c.get("userId")), 200),
  )
  .openapi(subscribeWebPushRoute, async (c) =>
    c.json(
      await subscribeWebPush(
        c.get("userId"),
        c.req.valid("json"),
        c.req.header("user-agent") ?? null,
      ),
      200,
    ),
  )
  .openapi(unsubscribeWebPushRoute, async (c) =>
    c.json(
      await unsubscribeWebPush(c.get("userId"), c.req.valid("json").endpoint),
      200,
    ),
  )
  .openapi(testWebPushRoute, async (c) =>
    c.json(await sendWebPushTest(c.get("userId")), 200),
  );

export default webpush;
