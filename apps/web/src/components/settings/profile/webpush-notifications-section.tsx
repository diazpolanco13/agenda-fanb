import {
  BellIcon,
  BellOffIcon,
  BellRingIcon,
  SendIcon,
  SmartphoneIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getVapidPublicKey } from "@/fetchers/webpush";
import {
  useSendWebPushTest,
  useSubscribeWebPush,
  useUnsubscribeWebPush,
  useWebPushStatus,
} from "@/hooks/queries/webpush/use-webpush";
import { ensureServiceWorkerRegistration } from "@/lib/register-sw";
import { toast } from "@/lib/toast";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string | null {
  if (!buffer) return null;
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return window
    .btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function extractSubscriptionKeys(
  subscription: PushSubscription,
): { p256dh: string; auth: string } | null {
  const json = subscription.toJSON();
  const p256dh =
    json.keys?.p256dh ?? arrayBufferToBase64Url(subscription.getKey("p256dh"));
  const auth =
    json.keys?.auth ?? arrayBufferToBase64Url(subscription.getKey("auth"));
  if (!p256dh || !auth) return null;
  return { p256dh, auth };
}

function isWebPushBrowserSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function readPermissionState(): NotificationPermission | "unsupported" {
  if (!isWebPushBrowserSupported()) return "unsupported";
  return Notification.permission;
}

function formatDevicesCount(count: number): string {
  if (count === 0) return "Sin dispositivos registrados";
  if (count === 1) return "1 dispositivo registrado";
  return `${count} dispositivos registrados`;
}

/**
 * Suscripción Web Push nativa del navegador / PWA (junto con ntfy).
 */
export function WebPushNotificationsSection() {
  const { data: status, isLoading } = useWebPushStatus();
  const subscribeMutation = useSubscribeWebPush();
  const unsubscribeMutation = useUnsubscribeWebPush();
  const testMutation = useSendWebPushTest();

  const [browserSupported] = useState<boolean>(isWebPushBrowserSupported);
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >(readPermissionState);
  const [deviceSubscribed, setDeviceSubscribed] = useState<boolean>(false);
  const [activating, setActivating] = useState<boolean>(false);
  const [deactivating, setDeactivating] = useState<boolean>(false);

  const syncLocalSubscription = useCallback(async () => {
    if (!browserSupported) {
      setDeviceSubscribed(false);
      return;
    }
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      if (!registration) {
        setDeviceSubscribed(false);
        return;
      }
      const existing = await registration.pushManager.getSubscription();
      setDeviceSubscribed(Boolean(existing));
      setPermission(readPermissionState());
    } catch {
      setDeviceSubscribed(false);
    }
  }, [browserSupported]);

  useEffect(() => {
    void syncLocalSubscription();
  }, [syncLocalSubscription]);

  const handleActivate = async () => {
    if (!browserSupported) {
      toast.error(
        "Este navegador no admite notificaciones Web Push en este contexto.",
      );
      return;
    }

    setActivating(true);
    try {
      let currentPermission = Notification.permission;
      if (currentPermission !== "granted") {
        currentPermission = await Notification.requestPermission();
      }
      setPermission(currentPermission);

      if (currentPermission !== "granted") {
        toast.error(
          currentPermission === "denied"
            ? "Permiso bloqueado. Habilita las notificaciones en los ajustes del navegador."
            : "Debes conceder permiso de notificaciones para activarlas en este dispositivo.",
        );
        return;
      }

      const registration = await ensureServiceWorkerRegistration();
      if (!registration) {
        toast.error(
          "No se pudo registrar el Service Worker en este navegador.",
        );
        return;
      }

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const { publicKey } = await getVapidPublicKey();
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const keys = extractSubscriptionKeys(subscription);
      if (!keys) {
        toast.error(
          "No se pudieron obtener las claves de cifrado del navegador.",
        );
        return;
      }

      await subscribeMutation.mutateAsync({
        endpoint: subscription.endpoint,
        keys,
        userAgent: navigator.userAgent,
      });

      setDeviceSubscribed(true);
      toast.success("Notificaciones activadas en este dispositivo");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudieron activar las notificaciones en este dispositivo",
      );
    } finally {
      setActivating(false);
    }
  };

  const handleDeactivate = async () => {
    setDeactivating(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();

      if (subscription) {
        await unsubscribeMutation.mutateAsync(subscription.endpoint);
        await subscription.unsubscribe().catch(() => false);
      }

      setDeviceSubscribed(false);
      toast.success("Notificaciones desactivadas en este dispositivo");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudieron desactivar las notificaciones en este dispositivo",
      );
    } finally {
      setDeactivating(false);
    }
  };

  const handleSendTest = async () => {
    try {
      const result = await testMutation.mutateAsync();
      if (result.sent > 0) {
        toast.success("Notificación de prueba enviada a tus dispositivos");
      } else {
        toast.error(
          "Las suscripciones anteriores expiraron. Activa nuevamente este dispositivo.",
        );
        await syncLocalSubscription();
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo enviar la notificación de prueba",
      );
    }
  };

  const subscriptionCount = status?.subscriptionCount ?? 0;
  const isBusy =
    activating ||
    deactivating ||
    subscribeMutation.isPending ||
    unsubscribeMutation.isPending;

  const isDeviceActive = deviceSubscribed && permission === "granted";
  const hasAnyServerSubscription = subscriptionCount > 0;

  return (
    <SettingsSection
      title="Notificaciones en este dispositivo"
      description="Alertas push directas en tu navegador o app instalada (PWA), sin instalar aplicaciones adicionales."
    >
      <SettingsCard className="border-border/80">
        <SettingsRow
          stack
          className="sm:flex-col sm:items-stretch lg:flex-row lg:items-center"
          titleClassName="whitespace-normal"
          icon={
            isDeviceActive ? (
              <BellRingIcon
                className="size-4 text-emerald-600"
                aria-hidden="true"
              />
            ) : hasAnyServerSubscription ? (
              <BellIcon
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            ) : (
              <BellOffIcon className="size-4" aria-hidden="true" />
            )
          }
          title="Alertas push del navegador (PWA)"
          badge={
            isDeviceActive ? (
              <Badge variant="secondary">Activo en este equipo</Badge>
            ) : hasAnyServerSubscription ? (
              <Badge variant="outline">Activo en otro equipo</Badge>
            ) : (
              <Badge variant="outline">Inactivo</Badge>
            )
          }
          description={
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{formatDevicesCount(subscriptionCount)}</span>
              {permission === "denied" && (
                <span className="text-destructive">
                  · Permiso bloqueado en este navegador
                </span>
              )}
            </span>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {!isDeviceActive ? (
              <Button
                type="button"
                size="sm"
                className="min-h-11 xl:min-h-8"
                disabled={
                  isLoading ||
                  isBusy ||
                  !browserSupported ||
                  permission === "denied"
                }
                onClick={() => void handleActivate()}
              >
                <SmartphoneIcon className="size-3.5" aria-hidden="true" />
                {activating ? "Activando..." : "Activar en este dispositivo"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 xl:min-h-8"
                disabled={isBusy}
                onClick={() => void handleDeactivate()}
              >
                {deactivating ? "Desactivando..." : "Desactivar"}
              </Button>
            )}

            {hasAnyServerSubscription && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 xl:min-h-8"
                disabled={isBusy || testMutation.isPending}
                onClick={() => void handleSendTest()}
              >
                <SendIcon className="size-3.5" aria-hidden="true" />
                {testMutation.isPending ? "Enviando..." : "Enviar prueba"}
              </Button>
            )}
          </div>
        </SettingsRow>

        {!browserSupported && (
          <div className="px-4 py-3 text-xs text-muted-foreground">
            Este navegador no soporta notificaciones Web Push en la sesión
            actual.
          </div>
        )}

        {browserSupported && permission === "denied" && (
          <div className="px-4 py-3 text-xs text-amber-700 dark:text-amber-400">
            Bloqueaste el permiso de notificaciones para AGENDA en este
            navegador. Para volver a activarlas, permite las notificaciones
            desde el icono de candado o configuración del sitio en la barra de
            direcciones.
          </div>
        )}

        <div className="bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
          <strong>Nota para iPhone y iPad (iOS 16.4+):</strong> para recibir
          alertas push en iOS debes instalar AGENDA en tu pantalla de inicio
          (botón <em>Compartir → Añadir a pantalla de inicio</em>) y abrirla
          desde ese icono.
        </div>
      </SettingsCard>
    </SettingsSection>
  );
}
