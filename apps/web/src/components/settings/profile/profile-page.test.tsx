import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import type { SigefanbPersonalItem } from "@/fetchers/sigefanb";
import type { CurrentUserProfile, MilitarProfile } from "@/types/user";
import { ProfilePage } from "./profile-page";

const m = vi.hoisted(() => ({
  syncMutate: vi.fn(),
  syncPending: false,
  linkMutateAsync: vi.fn(),
  linkPending: false,
  obtenerPersonalSigefanb: vi.fn(),
  permissions: [] as string[],
  currentUser: undefined as CurrentUserProfile | undefined,
  authUser: {
    id: "user-1",
    name: "Carlos Díaz",
    email: "carlos@mppd.gob.ve",
    image: null as string | null,
    role: "responsable" as string | null,
    militar: null as MilitarProfile | null,
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      resolvedLanguage: "es-VE",
      language: "es-VE",
      changeLanguage: vi.fn(),
    },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children?: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/providers/auth-provider/hooks/use-auth", () => ({
  default: () => ({ user: m.authUser, refetchUser: vi.fn() }),
}));

vi.mock("@/hooks/queries/user/use-current-user", () => ({
  useCurrentUser: () => ({ data: m.currentUser, isLoading: false }),
  useSyncSigefanbProfile: () => ({
    mutate: m.syncMutate,
    isPending: m.syncPending,
  }),
  default: () => ({ data: m.currentUser, isLoading: false }),
}));

vi.mock("@/hooks/queries/admin/use-admin-access", () => ({
  default: () => ({
    permissions: m.permissions,
    can: (permission: string) => m.permissions.includes(permission),
  }),
}));

vi.mock("@/hooks/queries/user/use-managed-profile-fields", () => ({
  default: () => [],
}));

vi.mock("@/hooks/use-locale", () => ({
  useLocale: () => ({ locale: "es", setLocale: vi.fn() }),
}));

vi.mock(
  "@/components/account/change-password/change-password-settings",
  () => ({
    ChangePasswordSettings: () => (
      <div data-testid="change-password-settings">Cambio de contraseña</div>
    ),
  }),
);

vi.mock("@/components/account/sessions/active-sessions-settings", () => ({
  ActiveSessionsSettings: () => (
    <div data-testid="active-sessions-settings">Sesiones activas</div>
  ),
}));

vi.mock("@/hooks/mutations/admin/use-link-admin-user-sigefanb", () => ({
  default: () => ({
    mutateAsync: m.linkMutateAsync,
    isPending: m.linkPending,
  }),
}));

vi.mock("@/fetchers/sigefanb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/fetchers/sigefanb")>()),
  obtenerPersonalSigefanb: m.obtenerPersonalSigefanb,
}));

vi.mock("@/components/sigefanb/sigefanb-person-search", () => ({
  SigefanbPersonSearch: ({
    onSelect,
  }: {
    onSelect: (item: SigefanbPersonalItem) => void;
  }) => (
    <div data-testid="sigefanb-person-search">
      <button
        type="button"
        onClick={() =>
          onSelect({
            cedula: "V-••••5666",
            cedulaEnmascarada: "V-••••5666",
            personaToken: "tok-self-14555666",
            nacionalidad: "V",
            nombreCompleto: "Andrés Felipe Rivas Mendoza",
            grado: "Coronel",
            categoria: "Oficial Superior",
            componente: "EJB",
            unidad: "Despacho del Ministro",
            cargo: "Director",
            sexo: "M",
            insignia: null,
            fotoUrl: "/api/sigefanb/foto/t/tok-self-14555666",
            tieneCuentaAgenda: false,
          })
        }
      >
        Seleccionar resultado prueba
      </button>
    </div>
  ),
}));

vi.mock("@/components/settings/profile/ntfy-notifications-section", () => ({
  NtfyNotificationsSection: () => (
    <div data-testid="ntfy-notifications-section">Notificaciones móviles</div>
  ),
}));

vi.mock("@/components/settings/profile/webpush-notifications-section", () => ({
  WebPushNotificationsSection: () => (
    <div data-testid="webpush-notifications-section">
      Notificaciones en este dispositivo
    </div>
  ),
}));

const MILITAR_FIXTURE: MilitarProfile = {
  cedula: "V-••••5678",
  cedulaEnmascarada: "V-••••5678",
  nacionalidad: "V",
  grado: "General de Brigada",
  componente: "EJB",
  unidad: "Dirección General de Despacho",
  sexo: "M",
  insignia: null,
  fotoUrl: "/api/sigefanb/foto/u/user-1",
  pendiente: false,
  sincronizadoEn: "2026-11-25T10:30:00.000Z",
};

describe("ProfilePage (Ficha Militar)", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  beforeEach(() => {
    m.syncMutate.mockReset();
    m.syncPending = false;
    m.linkMutateAsync.mockReset();
    m.linkMutateAsync.mockResolvedValue({ id: "admin-1" });
    m.linkPending = false;
    m.obtenerPersonalSigefanb.mockReset();
    m.permissions = [];
    m.authUser = {
      id: "user-1",
      name: "Carlos Díaz",
      email: "carlos@mppd.gob.ve",
      image: null,
      role: "ministro",
      militar: null,
    };
    m.currentUser = undefined;
  });

  it("renders the military header, read-only SIGEFANB fields, AGENDA preferences, and security section", () => {
    m.currentUser = {
      id: "user-1",
      name: "Carlos Díaz",
      email: "carlos@mppd.gob.ve",
      image: null,
      role: "ministro",
      managedProfileFields: [],
      militar: MILITAR_FIXTURE,
    };

    render(<ProfilePage />);

    expect(screen.getByRole("heading", { name: "Ficha Militar" })).toBeTruthy();
    const fichaFoto = document.querySelector(
      '[data-slot="persona-foto"][data-size="ficha"][data-formato="retrato"]',
    );
    expect(fichaFoto).not.toBeNull();
    expect(fichaFoto?.className).toContain("aspect-[3/4]");
    expect(fichaFoto?.className).not.toContain("rounded-full");
    expect(screen.getByText("Carlos Díaz")).toBeTruthy();
    expect(screen.getAllByText("Oficial General").length).toBeGreaterThan(0);
    expect(screen.getAllByText("V-••••5678").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Activo").length).toBeGreaterThan(0);
    expect(screen.getByText("Ministro")).toBeTruthy();
    expect(screen.getAllByText("Ejército Bolivariano").length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getAllByText("Dirección General de Despacho").length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("G/B")).toBeTruthy();

    // No editable inputs for military fields
    expect(screen.queryByRole("textbox")).toBeNull();

    // Sync button calls mutation
    fireEvent.click(
      screen.getByRole("button", { name: "Sincronizar con SIGEFANB" }),
    );
    expect(m.syncMutate).toHaveBeenCalledTimes(1);

    // AGENDA preferences and security sections
    expect(screen.getByText("Preferencias de AGENDA")).toBeTruthy();
    expect(screen.getByText("Zona horaria")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Configurar notificaciones/i }),
    ).toHaveAttribute("href", "/dashboard/settings/account/notifications");
    expect(screen.getByTestId("change-password-settings")).toBeTruthy();
    expect(screen.getByTestId("active-sessions-settings")).toBeTruthy();
    expect(screen.getByTestId("webpush-notifications-section")).toBeTruthy();
    expect(screen.getByTestId("ntfy-notifications-section")).toBeTruthy();
  });

  it("shows a DEMO preview when a QA/demo account has no linked cedula", () => {
    m.authUser.email = "qa@agenda.mppd.dev";
    m.currentUser = {
      id: "qa-1",
      name: "Usuario QA",
      email: "qa@agenda.mppd.dev",
      image: null,
      role: "responsable",
      managedProfileFields: [],
      militar: null,
    };

    render(<ProfilePage />);

    expect(screen.getAllByText("DEMO").length).toBeGreaterThan(0);
    expect(screen.getAllByText("V-00.***.000 (DEMO)").length).toBeGreaterThan(
      0,
    );
    expect(
      screen.queryByRole("button", {
        name: "settings:profile.sigefanbLink.openButton",
      }),
    ).toBeNull();
  });

  it("persists timezone selection and renders theme options in AGENDA preferences", () => {
    m.currentUser = {
      id: "user-1",
      name: "Carlos Díaz",
      email: "carlos@mppd.gob.ve",
      image: null,
      role: "ministro",
      managedProfileFields: [],
      militar: MILITAR_FIXTURE,
    };

    render(<ProfilePage />);

    const timezoneTrigger = screen.getByRole("combobox", {
      name: "Zona horaria",
    });
    expect(timezoneTrigger).toHaveTextContent("UTC (UTC+0)");
    fireEvent.click(timezoneTrigger);
    const bogotaOption = screen.getByRole("option", {
      name: /America\/Bogota/,
    });
    fireEvent.pointerDown(bogotaOption);
    fireEvent.click(bogotaOption);

    expect(window.localStorage.getItem("agenda.timezone")).toBe(
      "America/Bogota",
    );
  });

  it("allows admins without linked cedula to search/select and self-link via Vincular a mi cuenta", async () => {
    m.permissions = ["users:update"];
    m.currentUser = {
      id: "admin-1",
      name: "Admin Despacho",
      email: "admin@mppd.gob.ve",
      image: null,
      role: "admin",
      managedProfileFields: [],
      militar: null,
    };

    render(<ProfilePage />);

    expect(
      screen.getByText("settings:profile.sigefanbLink.emptyTitle"),
    ).toBeTruthy();
    const linkButton = screen.getByRole("button", {
      name: "settings:profile.sigefanbLink.openButton",
    });
    fireEvent.click(linkButton);

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("settings:profile.sigefanbLink.dialogTitle"),
    ).toBeTruthy();
    expect(within(dialog).getByTestId("sigefanb-person-search")).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Seleccionar resultado prueba",
      }),
    );

    expect(
      within(dialog).getByText("Andrés Felipe Rivas Mendoza"),
    ).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:profile.sigefanbLink.linkSelfAction",
      }),
    );

    await waitFor(() =>
      expect(m.linkMutateAsync).toHaveBeenCalledWith({
        userId: "admin-1",
        nacionalidad: "V",
        personaToken: "tok-self-14555666",
      }),
    );
  });

  it("allows admins without linked cedula to consult a cedula directly and self-link", async () => {
    m.permissions = ["users:update"];
    m.currentUser = {
      id: "admin-1",
      name: "Admin Despacho",
      email: "admin@mppd.gob.ve",
      image: null,
      role: "admin",
      managedProfileFields: [],
      militar: null,
    };
    m.obtenerPersonalSigefanb.mockResolvedValue({
      cedula: "14555666",
      nacionalidad: "V",
      nombreCompleto: "Andrés Felipe Rivas Mendoza",
      grado: "Coronel",
      categoria: "Oficial Superior",
      componente: "EJB",
      unidad: "Despacho del Ministro",
      cargo: "Director",
      sexo: "M",
      insignia: null,
      fotoUrl: "/api/sigefanb/foto/t/tok",
      tieneCuentaAgenda: false,
    });

    render(<ProfilePage />);
    fireEvent.click(
      screen.getByRole("button", {
        name: "settings:profile.sigefanbLink.openButton",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.create.cedulaLabel"),
      { target: { value: "14555666" } },
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.consultAction",
      }),
    );

    await waitFor(() =>
      expect(m.obtenerPersonalSigefanb).toHaveBeenCalledWith("14555666"),
    );

    fireEvent.click(
      await within(dialog).findByRole("button", {
        name: "settings:profile.sigefanbLink.linkSelfAction",
      }),
    );

    await waitFor(() =>
      expect(m.linkMutateAsync).toHaveBeenCalledWith({
        userId: "admin-1",
        nacionalidad: "V",
        cedula: "14555666",
      }),
    );
  });

  it("guides non-admin users without linked cedula to request linking", () => {
    m.permissions = [];
    m.currentUser = {
      id: "user-2",
      name: "Analista Despacho",
      email: "analista@mppd.gob.ve",
      image: null,
      role: "responsable",
      managedProfileFields: [],
      militar: null,
    };

    render(<ProfilePage />);

    expect(
      screen.getByText("settings:profile.sigefanbLink.emptyUserDescription"),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", {
        name: "settings:profile.sigefanbLink.openButton",
      }),
    ).toBeNull();
  });
});
