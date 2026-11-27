import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { HttpError } from "@/lib/http-error";
import useAdminUsers, {
  type AdminUser,
} from "@/hooks/queries/admin/use-admin-users";
import UserManagementPanel from "./user-management-panel";

vi.mock("@/hooks/queries/admin/use-admin-access", () => {
  const permissions = [
    "users:read",
    "users:create",
    "users:update",
    "users:disable",
    "users:delete",
    "users:credentials",
    "users:sessions",
    "users:api_keys",
    "workspaces:read",
    "workspaces:manage",
    "workspaces:archive",
    "workspaces:delete",
    "audit:read",
    "system:read",
    "instance:settings",
    "roles:manage",
  ];
  return {
    default: () => ({
      permissions,
      can: (permission: string) => permissions.includes(permission),
    }),
  };
});
vi.mock("@/hooks/queries/admin/use-admin-roles", () => ({
  default: () => ({ data: [] }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/components/providers/auth-provider/hooks/use-auth", () => ({
  default: () => ({ user: { id: "current-user" } }),
}));
vi.mock("@/hooks/queries/admin/use-admin-users", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/hooks/queries/admin/use-admin-users")
  >()),
  default: vi.fn(),
}));
const {
  updateUserMock,
  linkSigefanbMock,
  toggleStatusMock,
  deleteUserMock,
  syncSigefanbMock,
  obtenerPersonalSigefanbMock,
} = vi.hoisted(() => ({
  updateUserMock: vi.fn(),
  linkSigefanbMock: vi.fn(),
  toggleStatusMock: vi.fn(),
  deleteUserMock: vi.fn(),
  syncSigefanbMock: vi.fn(),
  obtenerPersonalSigefanbMock: vi.fn(),
}));
vi.mock("@/fetchers/sigefanb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/fetchers/sigefanb")>()),
  obtenerPersonalSigefanb: obtenerPersonalSigefanbMock,
}));
vi.mock("@/hooks/mutations/admin/use-update-admin-user", () => ({
  default: () => ({ mutateAsync: updateUserMock, isPending: false }),
}));
vi.mock("@/hooks/mutations/admin/use-link-admin-user-sigefanb", () => ({
  default: () => ({ mutateAsync: linkSigefanbMock, isPending: false }),
}));
vi.mock("@/hooks/mutations/admin/use-toggle-admin-user-status", () => ({
  default: () => ({ mutateAsync: toggleStatusMock, isPending: false }),
}));
vi.mock("@/hooks/mutations/admin/use-delete-admin-user", () => ({
  default: () => ({ mutateAsync: deleteUserMock, isPending: false }),
}));
vi.mock("@/hooks/mutations/admin/use-sync-admin-users-sigefanb", () => ({
  default: () => ({ mutate: syncSigefanbMock, isPending: false }),
}));
const { credentialMocks } = vi.hoisted(() => ({
  credentialMocks: {
    sendPasswordReset: vi.fn(),
    sendVerification: vi.fn(),
    markEmailVerified: vi.fn(),
    createUser: vi.fn(),
    generateTemporaryPassword: vi.fn(),
  },
}));
vi.mock("@/hooks/mutations/admin/use-generate-temporary-password", () => ({
  default: () => ({
    mutateAsync: credentialMocks.generateTemporaryPassword,
    isPending: false,
  }),
}));
vi.mock("@/hooks/mutations/admin/use-send-admin-user-password-reset", () => ({
  default: () => ({
    mutateAsync: credentialMocks.sendPasswordReset,
    isPending: false,
  }),
}));
vi.mock(
  "@/hooks/mutations/admin/use-send-admin-user-verification-email",
  () => ({
    default: () => ({
      mutateAsync: credentialMocks.sendVerification,
      isPending: false,
    }),
  }),
);
vi.mock("@/hooks/mutations/admin/use-mark-admin-user-email-verified", () => ({
  default: () => ({
    mutateAsync: credentialMocks.markEmailVerified,
    isPending: false,
  }),
}));
vi.mock("@/hooks/mutations/admin/use-create-admin-user", () => ({
  default: () => ({
    mutateAsync: credentialMocks.createUser,
    isPending: false,
  }),
}));
vi.mock("@/hooks/mutations/admin/use-set-admin-user-avatar", () => ({
  default: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/mutations/admin/use-remove-admin-user-avatar", () => ({
  default: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
const { configMock, workspaceOptionsMock } = vi.hoisted(() => ({
  configMock: {
    data: { hasSmtp: true, disableLoginForm: false } as Record<string, unknown>,
  },
  workspaceOptionsMock: {
    data: {
      defaultWorkspaceId: null as string | null,
      defaultWorkspaceRole: "member",
      workspaces: [] as Array<{
        id: string;
        name: string;
        slug: string;
        roles: string[];
      }>,
    },
    isLoading: false,
  },
}));
vi.mock("@/hooks/queries/config/use-get-config", () => ({
  default: () => configMock,
}));
vi.mock("@/hooks/queries/admin/use-admin-user-workspace-options", () => ({
  default: () => workspaceOptionsMock,
  useAdminUserWorkspaceOptions: () => workspaceOptionsMock,
}));

const useAdminUsersMock = vi.mocked(useAdminUsers);

function user(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: "user-1",
    name: "Ada Lovelace",
    email: "ada@example.com",
    emailVerified: true,
    isAnonymous: false,
    image: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    role: "user",
    banned: false,
    banReason: null,
    banExpires: null,
    lastActiveAt: null,
    signInMethods: ["credential"],
    cedula: null,
    nacionalidad: null,
    grado: null,
    categoria: null,
    componente: null,
    unidad: null,
    cargo: null,
    telefono: null,
    correoContacto: null,
    vinculadoSigefanb: false,
    pendiente: null,
    sincronizadoEn: null,
    ...overrides,
  };
}

function success(
  total: number,
  users: AdminUser[] = [user()],
  gradosDisponibles: string[] = [],
) {
  return {
    data: { users, total, gradosDisponibles },
    isLoading: false,
    isFetching: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useAdminUsers>;
}

function failure() {
  return {
    data: undefined,
    isLoading: false,
    isFetching: false,
    isError: true,
    error: new Error("x"),
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useAdminUsers>;
}

function lastPageArgument() {
  const call = useAdminUsersMock.mock.calls.at(-1);
  return call?.[1];
}

function goToThirdPage() {
  const next = screen.getByRole("button", { name: "settings:adminUsers.next" });
  fireEvent.click(next);
  fireEvent.click(next);
  expect(lastPageArgument()).toBe(2);
}

function openRowMenu() {
  fireEvent.click(
    screen.getByRole("button", { name: "settings:adminUsers.actions.open" }),
  );
}

function openEditDialog() {
  openRowMenu();
  fireEvent.click(screen.getByText("settings:adminUsers.actions.edit"));
  const trigger = document.getElementById("admin-user-role");
  expect(trigger).not.toBeNull();
  return trigger as HTMLElement;
}

async function selectRole(trigger: HTMLElement, role: "admin" | "user") {
  fireEvent.click(trigger, { detail: 1 });
  const option = await screen.findByRole("option", {
    name: `settings:adminUsers.roles.${role}`,
  });
  fireEvent.pointerDown(option);
  fireEvent.mouseDown(option);
  fireEvent.pointerUp(option);
  fireEvent.mouseUp(option);
  fireEvent.click(option, { detail: 1 });
}

function submitEdit() {
  fireEvent.click(
    screen.getByRole("button", { name: "settings:adminUsers.edit.save" }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  workspaceOptionsMock.data = {
    defaultWorkspaceId: null,
    defaultWorkspaceRole: "member",
    workspaces: [],
  };
  useAdminUsersMock.mockReset();
  updateUserMock.mockReset();
  updateUserMock.mockResolvedValue(undefined);
  linkSigefanbMock.mockReset();
  toggleStatusMock.mockReset();
  toggleStatusMock.mockResolvedValue(undefined);
  deleteUserMock.mockReset();
  deleteUserMock.mockResolvedValue(undefined);
  syncSigefanbMock.mockReset();
  obtenerPersonalSigefanbMock.mockReset();
  for (const mock of Object.values(credentialMocks)) {
    mock.mockReset();
    mock.mockResolvedValue(undefined);
  }
  credentialMocks.createUser.mockResolvedValue({
    user: user({
      id: "mil-new",
      name: "Simón Bolívar",
      email: "v12345678@agenda.mppd.local",
      cedula: "12345678",
      nacionalidad: "V",
      grado: "Coronel",
      componente: "EJB",
      unidad: "Despacho del Ministro",
      vinculadoSigefanb: true,
    }),
    passwordSetupEmail: "sent",
  });
  credentialMocks.generateTemporaryPassword.mockResolvedValue({
    temporaryPassword: "TempPassword12!",
  });
  configMock.data = { hasSmtp: true, disableLoginForm: false };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("UserManagementPanel", () => {
  it("keeps the current page when the query fails", () => {
    useAdminUsersMock.mockReturnValue(success(60));
    const view = render(<UserManagementPanel />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    goToThirdPage();

    useAdminUsersMock.mockReturnValue(failure());
    view.rerender(<UserManagementPanel />);

    expect(screen.getByText("settings:adminUsers.loadError")).toBeTruthy();
    expect(lastPageArgument()).toBe(2);
  });

  it("clamps an out-of-range page once a smaller result set arrives", () => {
    useAdminUsersMock.mockReturnValue(success(60));
    const view = render(<UserManagementPanel />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    goToThirdPage();

    useAdminUsersMock.mockReturnValue(success(20));
    view.rerender(<UserManagementPanel />);

    expect(lastPageArgument()).toBe(0);
  });

  it("treats a comma-separated role containing admin as an instance admin", () => {
    useAdminUsersMock.mockReturnValue(
      success(1, [user({ role: "user,admin" })]),
    );
    render(<UserManagementPanel />);

    const badges = screen.getAllByText("settings:adminUsers.roles.admin");
    expect(badges.length).toBeGreaterThan(0);
    for (const badge of badges) {
      expect(badge.closest('[data-slot="badge"]')).not.toBeNull();
    }

    const trigger = openEditDialog();
    expect(trigger.textContent).toContain("settings:adminUsers.roles.admin");
    expect(trigger.textContent).not.toContain("settings:adminUsers.roles.user");
  });

  it("omits the role when a multi-role account is edited without changing it", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(
      success(1, [user({ role: "user,admin" })]),
    );
    render(<UserManagementPanel />);

    openEditDialog();
    submitEdit();

    await waitFor(() => expect(updateUserMock).toHaveBeenCalledTimes(1));
    expect(updateUserMock).toHaveBeenCalledWith({
      userId: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
    });
    expect(updateUserMock.mock.calls[0]?.[0]).not.toHaveProperty("role");
  });

  it("gives a demoted multi-role admin the chosen role", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(
      success(1, [user({ role: "user,admin" })]),
    );
    render(<UserManagementPanel />);

    const trigger = openEditDialog();
    await selectRole(trigger, "user");
    submitEdit();

    await waitFor(() => expect(updateUserMock).toHaveBeenCalledTimes(1));
    expect(updateUserMock).toHaveBeenCalledWith({
      userId: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      role: "user",
    });
  });

  it("gives a promoted user the admin role", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(success(1, [user({ role: "user" })]));
    render(<UserManagementPanel />);

    const trigger = openEditDialog();
    await selectRole(trigger, "admin");
    submitEdit();

    await waitFor(() => expect(updateUserMock).toHaveBeenCalledTimes(1));
    expect(updateUserMock).toHaveBeenCalledWith({
      userId: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      role: "admin",
    });
  });

  it("edits a SIGEFANB-linked user with read-only profile and never sends name", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(
      success(1, [
        user({
          name: "Carlos Díaz",
          email: "v12345678@agenda.mppd.local",
          role: "responsable",
          cedula: "12345678",
          nacionalidad: "V",
          grado: "Coronel",
          categoria: "Oficial Superior",
          componente: "EJB",
          unidad: "Despacho del Ministro",
          cargo: "Director",
          telefono: "0414-0000000",
          correoContacto: "cdiaz@mppd.gob.ve",
          vinculadoSigefanb: true,
        }),
      ]),
    );
    render(<UserManagementPanel />);

    openEditDialog();
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("settings:adminUsers.edit.sigefanbReadonlyNote"),
    ).toBeTruthy();
    expect(
      within(dialog).queryByLabelText("settings:adminUsers.edit.name"),
    ).toBeNull();

    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.edit.telefono"),
      { target: { value: "0412-5551122" } },
    );
    submitEdit();

    await waitFor(() => expect(updateUserMock).toHaveBeenCalledTimes(1));
    expect(updateUserMock).toHaveBeenCalledWith({
      userId: "user-1",
      telefono: "0412-5551122",
    });
    expect(updateUserMock.mock.calls[0]?.[0]).not.toHaveProperty("name");
  });

  it("shows the total next to the title and the match count while searching", () => {
    useAdminUsersMock.mockReturnValue(success(128));
    render(<UserManagementPanel />);
    expect(screen.getByText("128")).toBeTruthy();

    fireEvent.change(
      screen.getByRole("searchbox", {
        name: "settings:adminUsers.searchLabel",
      }),
      { target: { value: "ada" } },
    );
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByText("settings:adminUsers.searchCount")).toBeTruthy();
    expect(useAdminUsersMock.mock.calls.at(-1)?.[0]).toBe("ada");
  });

  it("offers to clear an empty search", () => {
    useAdminUsersMock.mockReturnValue(success(0, []));
    render(<UserManagementPanel />);
    fireEvent.change(
      screen.getByRole("searchbox", {
        name: "settings:adminUsers.searchLabel",
      }),
      { target: { value: "nobody" } },
    );

    expect(screen.getByText("settings:adminUsers.emptyTitle")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "settings:adminUsers.next" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "settings:adminUsers.clearSearch" }),
    );

    expect(
      (
        screen.getByRole("searchbox", {
          name: "settings:adminUsers.searchLabel",
        }) as HTMLInputElement
      ).value,
    ).toBe("");
  });

  it("retries after a failed load", () => {
    const result = failure();
    useAdminUsersMock.mockReturnValue(result);
    render(<UserManagementPanel />);

    fireEvent.click(
      screen.getByRole("button", { name: "settings:adminUsers.retry" }),
    );

    expect(result.refetch).toHaveBeenCalledTimes(1);
  });

  it("only offers editing on your own account", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(
      success(1, [user({ id: "current-user" })]),
    );
    render(<UserManagementPanel />);

    expect(screen.getByText("settings:adminUsers.you")).toBeTruthy();
    openRowMenu();

    expect(
      await screen.findByRole("menuitem", {
        name: "settings:adminUsers.actions.edit",
      }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("menuitem", {
        name: "settings:adminUsers.actions.deactivate",
      }),
    ).toBeNull();
    expect(
      screen.queryByRole("menuitem", { name: "common:actions.delete" }),
    ).toBeNull();
  });

  it("deactivates an account only after confirmation", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(success(1));
    render(<UserManagementPanel />);

    openRowMenu();
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: "settings:adminUsers.actions.deactivate",
      }),
    );
    expect(toggleStatusMock).not.toHaveBeenCalled();

    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", {
        name: "settings:adminUsers.confirm.deactivate.action",
      }),
    );

    await waitFor(() =>
      expect(toggleStatusMock).toHaveBeenCalledWith({
        userId: "user-1",
        deactivate: true,
      }),
    );
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it("offers reactivation for a deactivated account", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(success(1, [user({ banned: true })]));
    render(<UserManagementPanel />);

    expect(
      screen.getAllByText("settings:adminUsers.status.deactivated").length,
    ).toBeGreaterThan(0);
    openRowMenu();
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: "settings:adminUsers.actions.reactivate",
      }),
    );
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", {
        name: "settings:adminUsers.confirm.reactivate.action",
      }),
    );

    await waitFor(() =>
      expect(toggleStatusMock).toHaveBeenCalledWith({
        userId: "user-1",
        deactivate: false,
      }),
    );
  });

  it("deletes an account only after confirmation", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(success(1));
    render(<UserManagementPanel />);

    openRowMenu();
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "common:actions.delete" }),
    );
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", {
        name: "settings:adminUsers.confirm.delete.action",
      }),
    );

    await waitFor(() => expect(deleteUserMock).toHaveBeenCalledWith("user-1"));
    expect(toggleStatusMock).not.toHaveBeenCalled();
  });

  it("sends a password reset link only after confirmation", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(success(1));
    render(<UserManagementPanel />);

    openRowMenu();
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: "settings:adminUsers.actions.sendPasswordReset",
      }),
    );
    expect(credentialMocks.sendPasswordReset).not.toHaveBeenCalled();
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", {
        name: "settings:adminUsers.confirm.sendPasswordReset.action",
      }),
    );

    await waitFor(() =>
      expect(credentialMocks.sendPasswordReset).toHaveBeenCalledWith(
        expect.objectContaining({ id: "user-1", email: "ada@example.com" }),
      ),
    );
  });

  it("hides reset links when password sign-in is off", async () => {
    vi.useRealTimers();
    configMock.data = { hasSmtp: true, disableLoginForm: true };
    useAdminUsersMock.mockReturnValue(success(1));
    render(<UserManagementPanel />);

    openRowMenu();
    await screen.findByRole("menuitem", {
      name: "settings:adminUsers.actions.edit",
    });
    expect(
      screen.queryByRole("menuitem", {
        name: "settings:adminUsers.actions.sendPasswordReset",
      }),
    ).toBeNull();
  });

  it("offers verification actions for an unverified address", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(
      success(1, [user({ emailVerified: false })]),
    );
    render(<UserManagementPanel />);

    expect(screen.getByText("settings:adminUsers.unverified")).toBeTruthy();
    openRowMenu();
    expect(
      await screen.findByRole("menuitem", {
        name: "settings:adminUsers.actions.sendVerification",
      }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("menuitem", {
        name: "settings:adminUsers.actions.markEmailVerified",
      }),
    );
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", {
        name: "settings:adminUsers.confirm.markEmailVerified.action",
      }),
    );

    await waitFor(() =>
      expect(credentialMocks.markEmailVerified).toHaveBeenCalledWith(
        expect.objectContaining({ id: "user-1" }),
      ),
    );
    expect(credentialMocks.sendVerification).not.toHaveBeenCalled();
  });

  async function selectFilterOption(label: string, optionLabel: string) {
    fireEvent.click(screen.getByRole("combobox", { name: label }), {
      detail: 1,
    });
    const option = await screen.findByRole("option", { name: optionLabel });
    fireEvent.pointerDown(option);
    fireEvent.mouseDown(option);
    fireEvent.pointerUp(option);
    fireEvent.mouseUp(option);
    fireEvent.click(option, { detail: 1 });
  }

  it("passes filters (status, componente, grado) to the query and returns to the first page", async () => {
    useAdminUsersMock.mockReturnValue(success(60, [user()], ["Coronel"]));
    render(<UserManagementPanel />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    goToThirdPage();
    vi.useRealTimers();

    await selectFilterOption(
      "settings:adminUsers.filters.status",
      "settings:adminUsers.status.deactivated",
    );

    await waitFor(() =>
      expect(useAdminUsersMock.mock.calls.at(-1)?.[2]).toEqual({
        status: "deactivated",
      }),
    );
    expect(lastPageArgument()).toBe(0);

    await selectFilterOption(
      "settings:adminUsers.filters.component",
      "Ejército (EJB)",
    );
    await selectFilterOption("settings:adminUsers.filters.rank", "Coronel");

    await waitFor(() =>
      expect(useAdminUsersMock.mock.calls.at(-1)?.[2]).toEqual({
        status: "deactivated",
        componente: "EJB",
        grado: "Coronel",
      }),
    );
  });

  it("creates a user from SIGEFANB in two steps and handles temporary password", async () => {
    vi.useRealTimers();
    configMock.data = { hasSmtp: false, disableLoginForm: false };
    useAdminUsersMock.mockReturnValue(success(1));
    obtenerPersonalSigefanbMock.mockResolvedValue({
      cedula: "12345678",
      nacionalidad: "V",
      nombreCompleto: "Simón Bolívar",
      grado: "Coronel",
      categoria: "Oficial Superior",
      componente: "EJB",
      unidad: "Despacho del Ministro",
      cargo: "Director General",
      sexo: "M",
      insignia: null,
      fotoUrl: "/api/sigefanb/foto/t/opaque-token",
      tieneCuentaAgenda: false,
    });
    credentialMocks.createUser.mockResolvedValue({
      user: user({
        id: "mil-1",
        name: "Simón Bolívar",
        email: "v12345678@agenda.mppd.local",
        cedula: "12345678",
        nacionalidad: "V",
        vinculadoSigefanb: true,
      }),
      passwordSetupEmail: "not_configured",
      temporaryPassword: "TempPassword12!",
    });

    render(<UserManagementPanel />);

    fireEvent.click(
      screen.getByRole("button", { name: "settings:adminUsers.create.open" }),
    );
    const dialog = await screen.findByRole("dialog");

    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.create.cedulaLabel"),
      { target: { value: "12345678" } },
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.consultAction",
      }),
    );

    await waitFor(() =>
      expect(obtenerPersonalSigefanbMock).toHaveBeenCalledWith("12345678"),
    );

    expect(await within(dialog).findByText("Simón Bolívar")).toBeTruthy();
    expect(within(dialog).getByText("Despacho del Ministro")).toBeTruthy();
    expect(within(dialog).getByText("Director General")).toBeTruthy();

    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.edit.telefono"),
      { target: { value: "0414-1234567" } },
    );
    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.edit.correoContacto"),
      { target: { value: "simon@mppd.gob.ve" } },
    );

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.submit",
      }),
    );

    await waitFor(() =>
      expect(credentialMocks.createUser).toHaveBeenCalledWith({
        desdeSigefanb: true,
        cedula: "12345678",
        nacionalidad: "V",
        role: "responsable",
        telefono: "0414-1234567",
        correo: "simon@mppd.gob.ve",
        generarContrasenaTemporal: true,
      }),
    );

    expect(
      (await screen.findByTestId("temporary-password-value")).textContent,
    ).toBe("TempPassword12!");
  });

  it("shows 404, 503, and invalid cedula alerts during SIGEFANB lookup", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(success(1));
    obtenerPersonalSigefanbMock
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new HttpError(503, "SIGEFANB offline"));

    render(<UserManagementPanel />);
    fireEvent.click(
      screen.getByRole("button", { name: "settings:adminUsers.create.open" }),
    );
    const dialog = await screen.findByRole("dialog");

    // Invalid cedula
    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.create.cedulaLabel"),
      { target: { value: "123" } },
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.consultAction",
      }),
    );
    expect(
      await within(dialog).findByText(
        "settings:adminUsers.create.cedulaInvalid",
      ),
    ).toBeTruthy();
    expect(obtenerPersonalSigefanbMock).not.toHaveBeenCalled();

    // 404 Not Found
    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.create.cedulaLabel"),
      { target: { value: "99999999" } },
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.consultAction",
      }),
    );
    expect(
      await within(dialog).findByText("settings:adminUsers.create.notFound"),
    ).toBeTruthy();

    // 503 Unavailable
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.consultAction",
      }),
    );
    expect(
      await within(dialog).findByText(
        "settings:adminUsers.create.sigefanbUnavailable",
      ),
    ).toBeTruthy();
  });

  it("warns when the person already has an AGENDA account and blocks submission", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(success(1));
    obtenerPersonalSigefanbMock.mockResolvedValue({
      cedula: "12345678",
      nacionalidad: "V",
      nombreCompleto: "Simón Bolívar",
      grado: "Coronel",
      componente: "EJB",
      unidad: "Despacho",
      sexo: "M",
      insignia: null,
      fotoUrl: "/api/sigefanb/foto/u/existing-id",
      tieneCuentaAgenda: true,
      agendaUserId: "existing-id",
    });

    render(<UserManagementPanel />);
    fireEvent.click(
      screen.getByRole("button", { name: "settings:adminUsers.create.open" }),
    );
    const dialog = await screen.findByRole("dialog");

    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.create.cedulaLabel"),
      { target: { value: "12345678" } },
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.consultAction",
      }),
    );

    expect(
      await within(dialog).findByText(
        "settings:adminUsers.create.alreadyRegistered",
      ),
    ).toBeTruthy();
    const submitButton = within(dialog).getByRole("button", {
      name: "settings:adminUsers.create.submit",
    }) as HTMLButtonElement;
    expect(submitButton.disabled).toBe(true);
  });

  it("displays institutional role labels, pending status, and Sin vínculo SIGEFANB badge", () => {
    useAdminUsersMock.mockReturnValue(
      success(2, [
        user({
          id: "u-mil",
          role: "jefe_despacho",
          cedula: "V-••••5678",
          cedulaEnmascarada: "V-••••5678",
          nacionalidad: "V",
          grado: "Coronel",
          unidad: "Despacho del Ministro",
          vinculadoSigefanb: true,
          pendiente: true,
        }),
        user({
          id: "u-ext",
          name: "Usuario Local",
          email: "local@ejemplo.com",
          vinculadoSigefanb: false,
        }),
      ]),
    );
    render(<UserManagementPanel />);

    expect(screen.getAllByText("Jefe de Despacho").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("settings:adminUsers.status.pending").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("V-••••5678").length).toBeGreaterThan(0);
    expect(screen.getByText("Coronel")).toBeTruthy();
    expect(screen.getByText("Despacho del Ministro")).toBeTruthy();
    expect(
      screen.getByText("settings:adminUsers.sigefanb.noLink"),
    ).toBeTruthy();
  });

  it("triggers SIGEFANB sync when clicking Sincronizar con SIGEFANB", () => {
    useAdminUsersMock.mockReturnValue(success(1));
    render(<UserManagementPanel />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "settings:adminUsers.sigefanb.syncButton",
      }),
    );

    expect(syncSigefanbMock).toHaveBeenCalledTimes(1);
  });

  it("generates a temporary password after confirmation and shows it once", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(success(1));
    render(<UserManagementPanel />);

    openRowMenu();
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: "settings:adminUsers.actions.generateTemporaryPassword",
      }),
    );
    expect(credentialMocks.generateTemporaryPassword).not.toHaveBeenCalled();

    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", {
        name: "settings:adminUsers.confirm.generateTemporaryPassword.action",
      }),
    );

    await waitFor(() =>
      expect(credentialMocks.generateTemporaryPassword).toHaveBeenCalledWith(
        "user-1",
      ),
    );
    expect(
      (await screen.findByTestId("temporary-password-value")).textContent,
    ).toBe("TempPassword12!");
  });

  it("preselects the configured default workspace and allows multi-workspace selection with per-workspace roles", async () => {
    vi.useRealTimers();
    configMock.data = { hasSmtp: false, disableLoginForm: false };
    workspaceOptionsMock.data = {
      defaultWorkspaceId: "ws-default",
      defaultWorkspaceRole: "member",
      workspaces: [
        {
          id: "ws-default",
          name: "Despacho Ministerial",
          slug: "despacho",
          roles: ["viewer", "member", "admin", "responsable"],
        },
        {
          id: "ws-ops",
          name: "Operaciones",
          slug: "operaciones",
          roles: ["viewer", "member", "responsable"],
        },
      ],
    };
    useAdminUsersMock.mockReturnValue(success(1));
    obtenerPersonalSigefanbMock.mockResolvedValue({
      cedula: "15987654",
      nacionalidad: "V",
      nombreCompleto: "Antonio José de Sucre",
      grado: "General en Jefe",
      componente: "EJB",
      unidad: "Estado Mayor",
      sexo: "M",
      insignia: null,
      fotoUrl: "/api/sigefanb/foto/t/opaque-token",
      tieneCuentaAgenda: false,
    });
    credentialMocks.createUser.mockResolvedValue({
      user: user({
        id: "mil-2",
        name: "Antonio José de Sucre",
        email: "u-opaque123@agenda.mppd.local",
        esCorreoInterno: true,
        cedula: "V-••••7654",
        cedulaEnmascarada: "V-••••7654",
        nacionalidad: "V",
        vinculadoSigefanb: true,
      }),
      passwordSetupEmail: "not_configured",
      temporaryPassword: "TempPassword12!",
    });

    render(<UserManagementPanel />);

    fireEvent.click(
      screen.getByRole("button", { name: "settings:adminUsers.create.open" }),
    );
    const dialog = await screen.findByRole("dialog");

    fireEvent.change(
      within(dialog).getByLabelText("settings:adminUsers.create.cedulaLabel"),
      { target: { value: "15987654" } },
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.consultAction",
      }),
    );

    expect(
      await within(dialog).findByText("Antonio José de Sucre"),
    ).toBeTruthy();

    const defaultCheckbox = within(dialog).getByRole("checkbox", {
      name: /Despacho Ministerial/i,
    });
    const opsCheckbox = within(dialog).getByRole("checkbox", {
      name: /Operaciones/i,
    });
    expect(defaultCheckbox.getAttribute("aria-checked")).toBe("true");
    expect(opsCheckbox.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(opsCheckbox);
    expect(opsCheckbox.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.create.submit",
      }),
    );

    await waitFor(() =>
      expect(credentialMocks.createUser).toHaveBeenCalledWith({
        desdeSigefanb: true,
        cedula: "15987654",
        nacionalidad: "V",
        role: "responsable",
        generarContrasenaTemporal: true,
        workspaces: [
          { workspaceId: "ws-default", role: "member" },
          { workspaceId: "ws-ops", role: "member" },
        ],
      }),
    );
  });

  it("links a SIGEFANB cedula to an existing unlinked user inside EditUserDialog", async () => {
    vi.useRealTimers();
    const unlinkedAdmin = user({
      id: "current-user",
      name: "Carlos Diaz",
      email: "diazpolanco13@gmail.com",
      role: "admin",
      vinculadoSigefanb: false,
    });
    const linkedAdmin = user({
      id: "current-user",
      name: "Andrés Felipe Rivas Mendoza",
      email: "diazpolanco13@gmail.com",
      role: "admin",
      cedula: "V-••••5666",
      cedulaEnmascarada: "V-••••5666",
      nacionalidad: "V",
      grado: "Coronel",
      categoria: "Oficial Superior",
      componente: "EJB",
      unidad: "Despacho del Ministro",
      cargo: "Director",
      vinculadoSigefanb: true,
    });
    useAdminUsersMock.mockReturnValue(success(1, [unlinkedAdmin]));
    obtenerPersonalSigefanbMock.mockResolvedValue({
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
      fotoUrl: "/api/sigefanb/foto/t/opaque-token",
      tieneCuentaAgenda: false,
    });
    linkSigefanbMock.mockResolvedValue(linkedAdmin);

    render(<UserManagementPanel />);
    openEditDialog();
    const dialog = await screen.findByRole("dialog");

    expect(
      within(dialog).getByText("settings:adminUsers.linkSigefanb.sectionTitle"),
    ).toBeTruthy();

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
      expect(obtenerPersonalSigefanbMock).toHaveBeenCalledWith("14555666"),
    );
    expect(
      await within(dialog).findByText("Andrés Felipe Rivas Mendoza"),
    ).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:adminUsers.linkSigefanb.linkAction",
      }),
    );

    await waitFor(() =>
      expect(linkSigefanbMock).toHaveBeenCalledWith({
        userId: "current-user",
        nacionalidad: "V",
        cedula: "14555666",
      }),
    );
    expect(
      await within(dialog).findByText(
        "settings:adminUsers.edit.sigefanbReadonlyNote",
      ),
    ).toBeTruthy();
  });

  it("blocks linking in EditUserDialog when the consulted cedula belongs to another account", async () => {
    vi.useRealTimers();
    useAdminUsersMock.mockReturnValue(
      success(1, [user({ id: "user-1", vinculadoSigefanb: false })]),
    );
    obtenerPersonalSigefanbMock.mockResolvedValue({
      cedula: "14555666",
      nacionalidad: "V",
      nombreCompleto: "Otro Oficial",
      grado: "Mayor",
      componente: "EJB",
      unidad: "Estado Mayor",
      sexo: "M",
      insignia: null,
      fotoUrl: "/api/sigefanb/foto/u/other-user",
      tieneCuentaAgenda: true,
      agendaUserId: "other-user",
    });

    render(<UserManagementPanel />);
    openEditDialog();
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

    expect(
      await within(dialog).findByText(
        "settings:adminUsers.linkSigefanb.alreadyLinkedOther",
      ),
    ).toBeTruthy();
    const linkButton = within(dialog).getByRole("button", {
      name: "settings:adminUsers.linkSigefanb.linkAction",
    }) as HTMLButtonElement;
    expect(linkButton.disabled).toBe(true);
  });
});
