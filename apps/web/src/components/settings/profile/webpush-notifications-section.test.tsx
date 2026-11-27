import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import type { WebPushStatus } from "@/fetchers/webpush";
import { WebPushNotificationsSection } from "./webpush-notifications-section";

const m = vi.hoisted(() => ({
  status: {
    supported: true,
    enabled: false,
    subscriptionCount: 0,
  } as WebPushStatus,
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  sendTest: vi.fn(),
  getVapidPublicKey: vi.fn(),
  ensureSw: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  getSubscription: vi.fn(),
  pushSubscribe: vi.fn(),
  pushUnsubscribe: vi.fn(),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: m.toastSuccess,
    error: m.toastError,
  },
}));

vi.mock("@/lib/register-sw", () => ({
  ensureServiceWorkerRegistration: m.ensureSw,
}));

vi.mock("@/fetchers/webpush", () => ({
  getVapidPublicKey: m.getVapidPublicKey,
}));

vi.mock("@/hooks/queries/webpush/use-webpush", () => ({
  useWebPushStatus: () => ({ data: m.status, isLoading: false }),
  useSubscribeWebPush: () => ({ mutateAsync: m.subscribe, isPending: false }),
  useUnsubscribeWebPush: () => ({
    mutateAsync: m.unsubscribe,
    isPending: false,
  }),
  useSendWebPushTest: () => ({ mutateAsync: m.sendTest, isPending: false }),
}));

describe("WebPushNotificationsSection", () => {
  let permissionValue: NotificationPermission = "default";
  const requestPermissionMock = vi.fn(async () => permissionValue);

  beforeEach(() => {
    m.status = { supported: true, enabled: false, subscriptionCount: 0 };
    m.subscribe.mockReset();
    m.unsubscribe.mockReset();
    m.sendTest.mockReset();
    m.getVapidPublicKey.mockReset();
    m.ensureSw.mockReset();
    m.toastSuccess.mockReset();
    m.toastError.mockReset();
    m.getSubscription.mockReset();
    m.pushSubscribe.mockReset();
    m.pushUnsubscribe.mockReset();

    permissionValue = "default";
    requestPermissionMock.mockReset();
    requestPermissionMock.mockImplementation(async () => {
      permissionValue = "granted";
      return "granted";
    });

    const fakeSubscription = {
      endpoint: "https://push.example/device-1",
      toJSON: () => ({
        endpoint: "https://push.example/device-1",
        keys: { p256dh: "p256dh-key", auth: "auth-key" },
      }),
      getKey: () => null,
      unsubscribe: m.pushUnsubscribe.mockResolvedValue(true),
    };

    m.getSubscription.mockResolvedValue(null);
    m.pushSubscribe.mockResolvedValue(fakeSubscription);
    m.getVapidPublicKey.mockResolvedValue({
      publicKey:
        "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
    });

    const fakeRegistration = {
      pushManager: {
        getSubscription: m.getSubscription,
        subscribe: m.pushSubscribe,
      },
    };
    m.ensureSw.mockResolvedValue(fakeRegistration);

    Object.defineProperty(window, "PushManager", {
      configurable: true,
      value: function PushManager() {},
    });

    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: {
        get permission() {
          return permissionValue;
        },
        requestPermission: requestPermissionMock,
      },
    });

    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue(fakeRegistration),
        register: vi.fn().mockResolvedValue(fakeRegistration),
        ready: Promise.resolve(fakeRegistration),
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders card title, device count, iOS home-screen note, and activate button", () => {
    render(<WebPushNotificationsSection />);

    expect(screen.getByText("Notificaciones en este dispositivo")).toBeTruthy();
    expect(screen.getByText("Sin dispositivos registrados")).toBeTruthy();
    expect(screen.getByText(/iPhone y iPad \(iOS 16\.4\+\)/i)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Activar en este dispositivo" }),
    ).toBeTruthy();
  });

  it("subscribes device, sends test notification, and unsubscribes", async () => {
    m.subscribe.mockImplementation(async () => {
      m.status = { supported: true, enabled: true, subscriptionCount: 1 };
      return { ok: true, subscriptionCount: 1 };
    });
    m.unsubscribe.mockImplementation(async () => {
      m.status = { supported: true, enabled: false, subscriptionCount: 0 };
      return { ok: true, removed: true, subscriptionCount: 0 };
    });
    m.sendTest.mockResolvedValue({
      ok: true,
      sent: 1,
      removed: 0,
      sentAt: new Date().toISOString(),
    });

    const view = render(<WebPushNotificationsSection />);

    fireEvent.click(
      screen.getByRole("button", { name: "Activar en este dispositivo" }),
    );

    await waitFor(() => expect(m.subscribe).toHaveBeenCalledTimes(1));
    expect(requestPermissionMock).toHaveBeenCalledTimes(1);
    expect(m.ensureSw).toHaveBeenCalledTimes(1);
    expect(m.pushSubscribe).toHaveBeenCalledTimes(1);
    expect(m.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "https://push.example/device-1",
        keys: { p256dh: "p256dh-key", auth: "auth-key" },
      }),
    );

    view.rerender(<WebPushNotificationsSection />);

    expect(screen.getByText("1 dispositivo registrado")).toBeTruthy();
    expect(screen.getByText("Activo en este equipo")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Enviar prueba" }));
    await waitFor(() => expect(m.sendTest).toHaveBeenCalledTimes(1));

    // Mock existing local subscription for deactivate
    m.getSubscription.mockResolvedValue({
      endpoint: "https://push.example/device-1",
      unsubscribe: m.pushUnsubscribe,
    });
    fireEvent.click(screen.getByRole("button", { name: "Desactivar" }));
    await waitFor(() => expect(m.unsubscribe).toHaveBeenCalledTimes(1));
    expect(m.unsubscribe).toHaveBeenCalledWith("https://push.example/device-1");
    expect(m.pushUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it("shows blocked permission guidance when Notification.permission is denied", () => {
    permissionValue = "denied";
    render(<WebPushNotificationsSection />);

    expect(
      screen.getByText(/Bloqueaste el permiso de notificaciones para AGENDA/i),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Activar en este dispositivo" }),
    ).toBeDisabled();
  });
});
