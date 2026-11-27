import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AdminAccessDenied } from "./admin-access-denied";

const mocks = vi.hoisted(() => ({
  back: vi.fn(),
  navigate: vi.fn(),
  leaveSettings: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useRouter: () => ({ history: { back: mocks.back } }),
  useNavigate: () => mocks.navigate,
}));

vi.mock("@/components/settings/nav/use-leave-settings", () => ({
  useLeaveSettings: () => mocks.leaveSettings,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const dict: Record<string, string> = {
        "settings:administration": "Administración",
        "settings:adminAccessDenied.title": "Acceso restringido",
        "settings:adminAccessDenied.description":
          "Necesitas permisos de administrador de la instancia para ver esta sección.",
        "settings:adminAccessDenied.workspaceHint":
          "Los permisos de administrador de espacio aplican únicamente dentro de tu espacio de trabajo.",
        "settings:adminAccessDenied.backButton": "Volver",
        "settings:adminAccessDenied.profileButton": "Ir a mi perfil",
      };
      return dict[key] ?? key;
    },
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AdminAccessDenied", () => {
  it("renders restricted access message and back action", () => {
    render(<AdminAccessDenied />);

    expect(
      screen.getByText(
        "Necesitas permisos de administrador de la instancia para ver esta sección.",
      ),
    ).toBeInTheDocument();

    const backButton = screen.getByRole("button", { name: "Volver" });
    fireEvent.click(backButton);
    expect(
      mocks.back.mock.calls.length + mocks.leaveSettings.mock.calls.length,
    ).toBeGreaterThan(0);
  });
});
