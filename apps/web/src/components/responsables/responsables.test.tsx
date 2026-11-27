import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  formatMailtoUrl,
  formatTelUrl,
  formatWhatsAppUrl,
  getTaskResponsableDisplay,
  isResponsableAssigned,
  isResponsableExterno,
  ResponsableCard,
  ResponsableContactActions,
  ResponsableTarjeta,
  ResponsableTypeBadge,
} from "./index";

const mocks = vi.hoisted(() => ({
  updatePersonaContacto: vi.fn(),
  obtenerCedulaPersona: vi.fn(),
  navigate: vi.fn(),
  canAltaPorCedula: vi.fn(() => true),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock("@/hooks/use-alta-usuarios-access", () => ({
  useCanAltaPorCedula: () => mocks.canAltaPorCedula(),
  useInvitacionesPorCorreo: () => false,
}));

vi.mock("@/fetchers/personas", () => ({
  updatePersonaContacto: (...args: unknown[]) =>
    mocks.updatePersonaContacto(...args),
  obtenerCedulaPersona: (...args: unknown[]) =>
    mocks.obtenerCedulaPersona(...args),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "es", resolvedLanguage: "es" },
  }),
  initReactI18next: { type: "3rdParty", init: vi.fn() },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.canAltaPorCedula.mockReturnValue(true);
});

describe("responsable-utils", () => {
  it("detects assigned and external state from userId and responsablePersonaId", () => {
    expect(isResponsableAssigned(null)).toBe(false);
    expect(
      isResponsableAssigned({ userId: null, responsablePersonaId: null }),
    ).toBe(false);
    expect(
      isResponsableAssigned({ userId: null, responsablePersonaId: "p-1" }),
    ).toBe(true);
    expect(
      isResponsableExterno({ userId: null, responsablePersonaId: "p-1" }),
    ).toBe(true);
    expect(
      isResponsableExterno({ userId: "u-1", responsablePersonaId: "p-1" }),
    ).toBe(false);
    expect(
      isResponsableExterno({
        userId: "u-1",
        responsablePersonaId: "p-1",
        assigneeEsExterno: true,
      }),
    ).toBe(true);
  });

  it("formats Venezuelan phone numbers for tel, WhatsApp, and mailto", () => {
    expect(formatTelUrl("0414-1234567")).toBe("tel:04141234567");
    expect(formatTelUrl("123")).toBeNull();
    expect(formatWhatsAppUrl("0414-1234567")).toBe(
      "https://wa.me/584141234567",
    );
    expect(formatWhatsAppUrl("+58 412 5556677")).toBe(
      "https://wa.me/584125556677",
    );
    expect(formatMailtoUrl("  cmdte@mppd.gob.ve  ")).toBe(
      "mailto:cmdte@mppd.gob.ve",
    );
    expect(formatMailtoUrl("invalid")).toBeNull();
  });

  it("builds ResponsableDisplay from an external task without member", () => {
    const display = getTaskResponsableDisplay({
      userId: null,
      responsablePersonaId: "persona-1",
      assigneeName: "G/D Carlos Pérez",
      assigneeCedula: "12345678",
      assigneeGrado: "General de División",
      assigneeComponente: "EJB",
      assigneeUnidad: "REDI Central",
      assigneeEsExterno: true,
      assigneeTelefono: "0414-5550101",
      assigneeCorreo: "cperez@ejercito.mil.ve",
    });

    expect(display).toMatchObject({
      userId: null,
      personaId: "persona-1",
      esExterno: true,
      name: "G/D Carlos Pérez",
      telefono: "0414-5550101",
      correo: "cperez@ejercito.mil.ve",
    });
  });
});

describe("ResponsableTypeBadge", () => {
  it("renders system user vs external badges including compact variant", () => {
    const { rerender } = render(<ResponsableTypeBadge esExterno={false} />);
    expect(screen.getByText("Usuario del sistema")).toBeInTheDocument();

    rerender(<ResponsableTypeBadge esExterno />);
    expect(screen.getByText("Responsable externo")).toBeInTheDocument();

    rerender(<ResponsableTypeBadge esExterno compact />);
    expect(screen.getByText("Externo")).toBeInTheDocument();

    rerender(<ResponsableTypeBadge esExterno cuentaInactiva />);
    expect(screen.getByText("Cuenta inactiva")).toBeInTheDocument();

    rerender(<ResponsableTypeBadge esExterno cuentaInactiva compact />);
    expect(screen.getByText("Inactiva")).toBeInTheDocument();
  });
});

describe("ResponsableContactActions & ResponsableCard", () => {
  it("renders call, WhatsApp and email links and edits contact inline", async () => {
    mocks.updatePersonaContacto.mockResolvedValue({
      id: "persona-1",
      telefono: "0412-9998877",
      correo: "nuevo@mppd.gob.ve",
    });

    render(
      <ResponsableCard
        workspaceId="ws-1"
        responsable={{
          userId: null,
          personaId: "persona-1",
          esExterno: true,
          name: "G/B Ana Bolívar",
          grado: "General de Brigada",
          componente: "AMB",
          unidad: "BAEL",
          cedula: "14567890",
          cargo: "Comandante de Base",
          telefono: "0414-1234567",
          correo: "ana@amb.mil.ve",
        }}
      />,
      { wrapper },
    );

    expect(screen.getByText("Responsable externo")).toBeInTheDocument();
    expect(screen.getByText("Comandante de Base")).toBeInTheDocument();

    const callLink = screen.getByRole("link", { name: /Llamar/ });
    expect(callLink).toHaveAttribute("href", "tel:04141234567");

    const waLink = screen.getByRole("link", { name: /Escribir por WhatsApp/ });
    expect(waLink).toHaveAttribute("href", "https://wa.me/584141234567");

    const mailLink = screen.getByRole("link", { name: /Correo/ });
    expect(mailLink).toHaveAttribute("href", "mailto:ana@amb.mil.ve");

    fireEvent.click(screen.getByRole("button", { name: /Editar contacto/ }));
    fireEvent.change(screen.getByPlaceholderText("Ej. 0414-1234567"), {
      target: { value: "0412-9998877" },
    });
    fireEvent.change(screen.getByPlaceholderText("correo@ejemplo.com"), {
      target: { value: "nuevo@mppd.gob.ve" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Guardar contacto/ }));

    await waitFor(() => {
      expect(mocks.updatePersonaContacto).toHaveBeenCalledWith("persona-1", {
        telefono: "0412-9998877",
        correo: "nuevo@mppd.gob.ve",
        workspaceId: "ws-1",
      });
    });
  });

  it("navigates to admin user registration with prefilled cedula for instance admins", async () => {
    mocks.obtenerCedulaPersona.mockResolvedValue({
      cedula: "15222333",
      nacionalidad: "V",
    });

    render(
      <ResponsableContactActions
        personaId="persona-2"
        workspaceId="ws-1"
        esExterno
        cedula="V-••••2333"
        name="Cnel. Pedro Rojas"
      />,
      { wrapper },
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Dar de alta por cédula/ }),
    );

    await waitFor(() => {
      expect(mocks.obtenerCedulaPersona).toHaveBeenCalledWith("persona-2");
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/dashboard/settings/admin/users",
        search: { crear: "1", cedula: "15222333" },
      });
    });
  });

  it("hides Dar de alta por cédula for non-admin users", () => {
    mocks.canAltaPorCedula.mockReturnValue(false);

    render(
      <ResponsableContactActions
        personaId="persona-2"
        workspaceId="ws-1"
        esExterno
        cedula="15222333"
        name="Cnel. Pedro Rojas"
      />,
      { wrapper },
    );

    expect(
      screen.queryByRole("button", { name: /Dar de alta por cédula/ }),
    ).not.toBeInTheDocument();
  });

  it("cleans raw SIGEFANB rank prefix, avoids repeating rank as cargo, and formats card title with rank abbreviation", () => {
    render(
      <ResponsableCard
        workspaceId="ws-1"
        responsable={{
          userId: null,
          personaId: "persona-tcnel",
          esExterno: true,
          name: "Andrés Felipe Rivas Mendoza",
          nombres: "Andrés Felipe",
          apellidos: "Rivas Mendoza",
          grado: "F TENIENTE CORONEL",
          cargo: "F TENIENTE CORONEL",
          cedula: "12345678",
        }}
      />,
      { wrapper },
    );

    expect(screen.getByText("Teniente Coronel")).toBeInTheDocument();
    expect(screen.queryByText("F TENIENTE CORONEL")).not.toBeInTheDocument();
    expect(
      screen.getByText("Tcnel. Rivas Mendoza, Andrés Felipe"),
    ).toBeInTheDocument();
  });

  it("triggers onUnassign when Quitar responsable is clicked", async () => {
    const onUnassign = vi.fn();
    render(
      <ResponsableCard
        workspaceId="ws-1"
        onUnassign={onUnassign}
        responsable={{
          userId: "u-1",
          personaId: null,
          esExterno: false,
          name: "Carlos Pérez",
        }}
      />,
      { wrapper },
    );

    fireEvent.click(screen.getByRole("button", { name: /Quitar responsable/ }));
    expect(onUnassign).toHaveBeenCalledTimes(1);
  });

  it("renders full name with line-clamp-2, break-words, and title on compact ResponsableCard", () => {
    const fullName = "Antonio José Ramírez Medina de la Santísima Trinidad";
    render(
      <ResponsableCard
        workspaceId="ws-1"
        compact
        responsable={{
          userId: null,
          personaId: "persona-3",
          esExterno: true,
          name: fullName,
          grado: "Coronel",
        }}
      />,
      { wrapper },
    );

    const nameEl = screen.getByText(`Cnel. ${fullName}`);
    expect(nameEl).toHaveAttribute("title", `Cnel. ${fullName}`);
    expect(nameEl.className).toContain("line-clamp-2");
    expect(nameEl.className).toContain("break-words");
  });

  it("shows empty contact message, Agregar contacto, and Dar de alta por cédula in compact ResponsableCard and saves inline", async () => {
    mocks.updatePersonaContacto.mockResolvedValue({
      id: "persona-4",
      telefono: "0414-7778899",
      correo: "antonio@mppd.gob.ve",
    });

    render(
      <ResponsableCard
        workspaceId="ws-1"
        compact
        canEditContact
        canInvite
        responsable={{
          userId: null,
          personaId: "persona-4",
          esExterno: true,
          name: "Antonio José Ramírez Medina",
          telefono: null,
          correo: null,
        }}
      />,
      { wrapper },
    );

    expect(
      screen.getByText("Sin teléfono ni correo registrado"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Dar de alta por cédula/ }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Agregar contacto/ }));
    fireEvent.change(screen.getByPlaceholderText("Ej. 0414-1234567"), {
      target: { value: "0414-7778899" },
    });
    fireEvent.change(screen.getByPlaceholderText("correo@ejemplo.com"), {
      target: { value: "antonio@mppd.gob.ve" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Guardar contacto/ }));

    await waitFor(() => {
      expect(mocks.updatePersonaContacto).toHaveBeenCalledWith("persona-4", {
        telefono: "0414-7778899",
        correo: "antonio@mppd.gob.ve",
        workspaceId: "ws-1",
      });
    });
  });

  it("respects canEditContact=false, canInvite=false, and esExterno=false permissions", () => {
    const { rerender } = render(
      <ResponsableContactActions
        personaId="persona-5"
        workspaceId="ws-1"
        esExterno
        compact
        canEditContact={false}
        canInvite={false}
        name="Cnel. Sin Permiso"
      />,
      { wrapper },
    );

    expect(
      screen.queryByText("Sin teléfono ni correo registrado"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Agregar contacto/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Dar de alta por cédula/ }),
    ).not.toBeInTheDocument();

    rerender(
      <ResponsableContactActions
        personaId="persona-5"
        workspaceId="ws-1"
        esExterno={false}
        canEditContact
        canInvite
        name="Usuario Interno"
      />,
    );

    expect(
      screen.getByRole("button", { name: /Agregar contacto/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Dar de alta por cédula/ }),
    ).not.toBeInTheDocument();
  });

  it("hides opaque internal emails (@*.invalid / @agenda.mppd.local) in ResponsableCard", () => {
    render(
      <ResponsableCard
        workspaceId="ws-1"
        showActions
        responsable={{
          userId: "u-1",
          personaId: null,
          esExterno: false,
          name: "Antonio Jose Ramirez Medina",
          nombres: "Antonio Jose",
          apellidos: "Ramirez Medina",
          grado: "Coronel",
          cedula: "V-11.028.144",
          correo: "externo-123@agenda.mppd.local",
        }}
      />,
      { wrapper },
    );

    expect(
      screen.queryByText("externo-123@agenda.mppd.local"),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Correo/ })).toBeNull();
    expect(
      screen.getByText("Cnel. Ramirez Medina, Antonio Jose"),
    ).toBeInTheDocument();
  });

  it("opens ResponsableTarjeta without bubbling click to parent container", async () => {
    const parentClick = vi.fn();
    render(
      <div
        role="button"
        tabIndex={0}
        onClick={parentClick}
        onKeyDown={() => {}}
      >
        <ResponsableTarjeta
          workspaceId="ws-1"
          responsable={{
            userId: null,
            personaId: "persona-tarj-1",
            esExterno: true,
            name: "Juan Ernesto Sulbaran Quintero",
            nombres: "Juan Ernesto",
            apellidos: "Sulbaran Quintero",
            grado: "Mayor General",
            cedula: "V-10.915.206",
          }}
        >
          <span>M/G Sulbaran Quintero, Juan Ernesto</span>
        </ResponsableTarjeta>
      </div>,
      { wrapper },
    );

    const trigger = screen.getByRole("button", {
      name: /Ver ficha de M\/G Sulbaran Quintero, Juan Ernesto/,
    });
    fireEvent.click(trigger);

    expect(parentClick).not.toHaveBeenCalled();
    expect(
      await screen.findAllByText("M/G Sulbaran Quintero, Juan Ernesto"),
    ).toHaveLength(2);
    expect(screen.getByText("Responsable externo")).toBeInTheDocument();
  });
});
