import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import type { SeguimientoPorUnidadResponse } from "@/fetchers/grandes-unidades";
import { SeguimientoPorUnidadPage } from "./seguimiento-por-unidad-page";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
    "data-testid": testId,
    "aria-label": ariaLabel,
    title,
  }: {
    children: ReactNode;
    className?: string;
    "data-testid"?: string;
    "aria-label"?: string;
    title?: string;
  }) => (
    <a
      href="#mock"
      className={className}
      data-testid={testId}
      aria-label={ariaLabel}
      title={title}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canCreateTasks: () => true,
    canManageWorkspace: () => true,
  }),
}));

vi.mock("@/components/shared/modals/create-task-modal", () => ({
  default: () => null,
}));

vi.mock("@/components/task/task-details-sheet", () => ({
  default: () => null,
}));

vi.mock("./unidad-drilldown-sheet", () => ({
  UnidadDrilldownSheet: () => null,
}));

const MOCK_RESPONSE: SeguimientoPorUnidadResponse = {
  scope: {
    workspaceId: "ws-1",
    projectId: "proj-1",
    projectName: "Proyecto Prueba",
    projectSlug: "PRY",
  },
  umbrales: {
    verdeMinPct: 80,
    ambarMinPct: 50,
    ambarDiasAtraso: 3,
    rojoDiasAtraso: 10,
    rojoMinVencidas: 2,
  },
  umbralesOrigen: "defecto",
  estados: [],
  ejes: [
    {
      id: "eje-1",
      workspaceId: "ws-1",
      nombre: "Apresto Operacional",
      descripcion: null,
      color: "#4B5D3A",
      orden: 1,
      archivadoEn: null,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    },
  ],
  resumen: {
    totalUnidades: 3,
    conAsignaciones: 3,
    sinDatos: 0,
    verde: 1,
    ambar: 1,
    rojo: 1,
    totalOrdenes: 6,
    totalVencidas: 2,
    cumplimientoGlobalPct: 68,
  },
  unidades: [
    {
      granUnidadId: "u-rojo",
      nombre: "REDI Central",
      sigla: "REDIC",
      color: "#ef4444",
      insignia: null,
      orden: 1,
      totalAsignadas: 2,
      completadas: 0,
      enCurso: 1,
      pendientes: 1,
      noCompletadas: 2,
      vencidas: 2,
      maxDiasAtraso: 12,
      porcentajePromedio: 25,
      semaforo: "rojo",
      semaforoMotivo: "2 vencidas",
      ordenMasAtrasada: null,
      ordenes: [],
    },
    {
      granUnidadId: "u-ambar",
      nombre: "REDI Los Andes",
      sigla: "REDILA",
      color: "#f59e0b",
      insignia: null,
      orden: 2,
      totalAsignadas: 2,
      completadas: 1,
      enCurso: 1,
      pendientes: 0,
      noCompletadas: 1,
      vencidas: 0,
      maxDiasAtraso: 0,
      porcentajePromedio: 60,
      semaforo: "ambar",
      semaforoMotivo: "En seguimiento",
      ordenMasAtrasada: null,
      ordenes: [],
    },
    {
      granUnidadId: "u-verde",
      nombre: "REDI Oriental",
      sigla: "REDIO",
      color: "#10b981",
      insignia: null,
      orden: 3,
      totalAsignadas: 2,
      completadas: 2,
      enCurso: 0,
      pendientes: 0,
      noCompletadas: 0,
      vencidas: 0,
      maxDiasAtraso: 0,
      porcentajePromedio: 100,
      semaforo: "verde",
      semaforoMotivo: "Al día",
      ordenMasAtrasada: null,
      ordenes: [],
    },
  ],
};

vi.mock("@/hooks/queries/grandes-unidades/use-grandes-unidades", () => ({
  useSeguimientoPorUnidad: () => ({
    data: MOCK_RESPONSE,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SeguimientoPorUnidadPage", () => {
  it("renderiza cabecera compacta, chips de semáforo y tarjetas", () => {
    render(<SeguimientoPorUnidadPage workspaceId="ws-1" projectId="proj-1" />);

    expect(
      screen.getByTestId("seguimiento-por-unidad-page"),
    ).toBeInTheDocument();
    expect(screen.getByText("Global: 68%")).toBeInTheDocument();
    expect(screen.getByTestId("unidad-card-REDIC")).toBeInTheDocument();
    expect(screen.getByTestId("unidad-card-REDILA")).toBeInTheDocument();
    expect(screen.getByTestId("unidad-card-REDIO")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("semaforo-filter-rojo"));
    expect(screen.getByTestId("unidad-card-REDIC")).toBeInTheDocument();
    expect(screen.queryByTestId("unidad-card-REDILA")).not.toBeInTheDocument();
  });

  it("muestra reglas del semáforo en popover y maneja el Sheet de filtros con contador", async () => {
    render(<SeguimientoPorUnidadPage workspaceId="ws-1" projectId="proj-1" />);

    fireEvent.click(screen.getByTestId("semaforo-umbrales-info-btn"));
    expect(await screen.findByText("Reglas del semáforo")).toBeInTheDocument();

    expect(
      screen.queryByTestId("seguimiento-filtros-count"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("seguimiento-filtros-trigger"));
    expect(
      await screen.findByTestId("seguimiento-filtros-sheet"),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("seguimiento-sheet-search"), {
      target: { value: "Andes" },
    });
    fireEvent.click(screen.getByTestId("seguimiento-sheet-only-orders"));

    expect(screen.getByTestId("seguimiento-filtros-count")).toHaveTextContent(
      "2",
    );

    fireEvent.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(
      screen.queryByTestId("seguimiento-filtros-count"),
    ).not.toBeInTheDocument();
  });
});
