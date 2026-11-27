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
import type {
  EstadoAvanceUnidad,
  TaskUnidadSummary,
} from "@/fetchers/grandes-unidades";
import {
  partitionTaskUnidades,
  resolveInitialEstado,
} from "./task-unidades-helpers";
import { TaskUnidadesSection } from "./task-unidades-section";

const mockUpsertMutateAsync = vi.fn();
const mockDeleteMutateAsync = vi.fn();
const mockReplaceMutateAsync = vi.fn();
const mockClasificacionMutateAsync = vi.fn();

const ESTADOS_CATALOG: EstadoAvanceUnidad[] = [
  {
    id: "est-pend",
    workspaceId: "ws-1",
    nombre: "Sin iniciar",
    color: "#94a3b8",
    cuentaComoCumplido: false,
    excluirDePromedio: false,
    porcentajePorDefecto: 0,
    orden: 1,
    archivadoEn: null,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  },
  {
    id: "est-ejec",
    workspaceId: "ws-1",
    nombre: "En ejecución",
    color: "#f59e0b",
    cuentaComoCumplido: false,
    excluirDePromedio: false,
    porcentajePorDefecto: 50,
    orden: 2,
    archivadoEn: null,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  },
  {
    id: "est-cump",
    workspaceId: "ws-1",
    nombre: "Cumplido",
    color: "#10b981",
    cuentaComoCumplido: true,
    excluirDePromedio: false,
    porcentajePorDefecto: 100,
    orden: 3,
    archivadoEn: null,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  },
  {
    id: "est-na",
    workspaceId: "ws-1",
    nombre: "No aplica",
    color: "#64748b",
    cuentaComoCumplido: false,
    excluirDePromedio: true,
    porcentajePorDefecto: null,
    orden: 4,
    archivadoEn: null,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  },
];

function makeUnidad(
  index: number,
  overrides: Partial<TaskUnidadSummary> = {},
): TaskUnidadSummary {
  return {
    granUnidadId: `gu-${index}`,
    nombre: `Gran Unidad ${index}`,
    sigla: `GU${index}`,
    color: "#4B5D3A",
    insignia: null,
    orden: index,
    estadoId: "est-pend",
    estadoNombre: "Sin iniciar",
    estadoColor: "#94a3b8",
    cuentaComoCumplido: false,
    excluirDePromedio: false,
    porcentaje: 0,
    nota: null,
    actualizadoEn: "2026-01-01",
    ...overrides,
  };
}

let mockTaskUnidades: TaskUnidadSummary[] = [];
let mockEstadosCatalog: EstadoAvanceUnidad[] = ESTADOS_CATALOG;

vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateTasks: () => true,
  }),
}));

vi.mock("@/hooks/queries/task/use-get-task", () => ({
  default: () => ({
    data: {
      id: "task-1",
      ejeId: null,
      ejeAccion: null,
      objetivoId: null,
      objetivoEstrategico: null,
      unidades: mockTaskUnidades,
      unidadesCompletadoPct: 25,
    },
  }),
}));

vi.mock("@/hooks/queries/grandes-unidades/use-grandes-unidades", () => ({
  useTaskUnidades: () => ({
    data: {
      taskId: "task-1",
      unidades: mockTaskUnidades,
      completadoPct: 25,
      faltantePct: 75,
      aplicables: 14,
      cumplidas: 3,
    },
  }),
  useGrandesUnidades: () => ({
    data: {
      unidades: mockTaskUnidades.map((u) => ({
        id: u.granUnidadId,
        workspaceId: "ws-1",
        nombre: u.nombre,
        sigla: u.sigla,
        color: u.color,
        insignia: null,
        orden: u.orden,
        archivadaEn: null,
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      })),
      ejes: [],
      estados: mockEstadosCatalog,
    },
  }),
  useObjetivosMinisteriales: () => ({
    data: { ejes: [], objetivos: [] },
  }),
  useCreateObjetivoMinisterial: () => ({
    isPending: false,
    mutateAsync: vi.fn(),
  }),
  useReplaceTaskUnidades: () => ({
    isPending: false,
    mutateAsync: mockReplaceMutateAsync,
  }),
  useUpsertTaskUnidad: () => ({
    isPending: false,
    mutateAsync: mockUpsertMutateAsync,
  }),
  useDeleteTaskUnidad: () => ({
    isPending: false,
    mutateAsync: mockDeleteMutateAsync,
  }),
  useUpdateTaskClasificacion: () => ({
    isPending: false,
    mutateAsync: mockClasificacionMutateAsync,
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  mockEstadosCatalog = ESTADOS_CATALOG;
  mockUpsertMutateAsync.mockResolvedValue({});
  mockDeleteMutateAsync.mockResolvedValue({});
  mockTaskUnidades = [
    makeUnidad(1, {
      estadoId: "est-cump",
      estadoNombre: "Cumplido",
      estadoColor: "#10b981",
      cuentaComoCumplido: true,
      porcentaje: 100,
    }),
    makeUnidad(2, {
      estadoId: "est-cump",
      estadoNombre: "Cumplido",
      estadoColor: "#10b981",
      cuentaComoCumplido: true,
      porcentaje: 100,
    }),
    makeUnidad(3, {
      estadoId: "est-ejec",
      estadoNombre: "En ejecución",
      estadoColor: "#f59e0b",
      porcentaje: 50,
    }),
    ...Array.from({ length: 11 }, (_, idx) => makeUnidad(idx + 4)),
  ];
});

describe("task-unidades-helpers", () => {
  it("resuelve el estado inicial por bandera y porcentajePorDefecto === 0 sin hardcodear nombre", () => {
    const customCatalog: EstadoAvanceUnidad[] = [
      {
        ...ESTADOS_CATALOG[2],
        id: "cumplido",
        orden: 1,
      },
      {
        ...ESTADOS_CATALOG[0],
        id: "inicial-custom",
        nombre: "Pendiente de arranque",
        porcentajePorDefecto: 0,
        orden: 5,
      },
    ];

    expect(resolveInitialEstado(customCatalog)?.id).toBe("inicial-custom");
  });

  it("usa el primer estado aplicable por orden cuando ninguno tiene porcentajePorDefecto === 0", () => {
    const customCatalog: EstadoAvanceUnidad[] = [
      { ...ESTADOS_CATALOG[3], id: "na", orden: 1 },
      {
        ...ESTADOS_CATALOG[1],
        id: "base",
        nombre: "Asignado",
        porcentajePorDefecto: null,
        orden: 2,
      },
    ];

    expect(resolveInitialEstado(customCatalog)?.id).toBe("base");
  });

  it("agrupa sin iniciar y sin estado pero deja visibles las de porcentaje manual > 0", () => {
    const customCatalog: EstadoAvanceUnidad[] = [
      {
        ...ESTADOS_CATALOG[0],
        id: "est-custom",
        nombre: "Por iniciar",
      },
      ...ESTADOS_CATALOG.slice(1),
    ];

    const unidades: TaskUnidadSummary[] = [
      makeUnidad(1, { estadoId: null, estadoNombre: null, porcentaje: 0 }),
      makeUnidad(2, {
        estadoId: "est-custom",
        estadoNombre: "Por iniciar",
        porcentaje: 0,
      }),
      makeUnidad(3, {
        estadoId: "est-custom",
        estadoNombre: "Por iniciar",
        porcentaje: 20,
      }),
      makeUnidad(4, {
        estadoId: "est-cump",
        estadoNombre: "Cumplido",
        cuentaComoCumplido: true,
        porcentaje: 100,
      }),
    ];

    const result = partitionTaskUnidades(unidades, customCatalog);
    expect(result.initialLabel).toBe("Por iniciar");
    expect(result.active.map((u) => u.sigla)).toEqual(["GU3", "GU4"]);
    expect(result.unstarted.map((u) => u.sigla)).toEqual(["GU1", "GU2"]);
  });
});

describe("TaskUnidadesSection", () => {
  it("muestra resumen 3/14 cumplidas, deja visibles las activas y pliega por defecto las sin iniciar", () => {
    render(
      <TaskUnidadesSection
        taskId="task-1"
        projectId="proj-1"
        workspaceId="ws-1"
      />,
    );

    expect(screen.getByTestId("task-unidades-section")).toBeInTheDocument();
    expect(screen.getByTestId("task-unidades-global-pct")).toHaveTextContent(
      "3/14 cumplidas",
    );
    expect(screen.getByTestId("task-unidad-row-GU1")).toBeInTheDocument();
    expect(screen.getByTestId("task-unidad-row-GU3")).toBeInTheDocument();
    expect(screen.queryByTestId("task-unidad-row-GU4")).not.toBeInTheDocument();

    const toggle = screen.getByTestId("task-unidades-unstarted-toggle");
    expect(toggle).toHaveTextContent("Sin iniciar (11)");

    fireEvent.click(toggle);
    expect(screen.getByTestId("task-unidad-row-GU4")).toBeInTheDocument();
    expect(screen.getByTestId("task-unidad-row-GU14")).toBeInTheDocument();
  });

  it("usa el nombre del catálogo personalizado en el grupo plegado", () => {
    mockEstadosCatalog = [
      {
        ...ESTADOS_CATALOG[0],
        id: "est-pend",
        nombre: "Pendiente de arranque",
      },
      ...ESTADOS_CATALOG.slice(1),
    ];

    render(
      <TaskUnidadesSection
        taskId="task-1"
        projectId="proj-1"
        workspaceId="ws-1"
      />,
    );

    expect(
      screen.getByTestId("task-unidades-unstarted-toggle"),
    ).toHaveTextContent("Pendiente de arranque (11)");
  });

  it("cambia el estado en 2 toques desde el selector compacto", async () => {
    render(
      <TaskUnidadesSection
        taskId="task-1"
        projectId="proj-1"
        workspaceId="ws-1"
      />,
    );

    fireEvent.click(screen.getByTestId("task-unidad-estado-trigger-GU3"));
    const option = await screen.findByTestId("task-unidad-estado-GU3-est-cump");
    fireEvent.click(option);

    expect(mockUpsertMutateAsync).toHaveBeenCalledWith({
      taskId: "task-1",
      granUnidadId: "gu-3",
      estadoId: "est-cump",
      porcentaje: 100,
    });
  });

  it("permite actualizar porcentaje manual y quitar unidad desde Más acciones", async () => {
    render(
      <TaskUnidadesSection
        taskId="task-1"
        projectId="proj-1"
        workspaceId="ws-1"
      />,
    );

    fireEvent.click(screen.getByTestId("task-unidad-more-GU3"));
    const pctInput = await screen.findByTestId("task-unidad-pct-GU3");
    fireEvent.change(pctInput, { target: { value: "75" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));

    await waitFor(() => {
      expect(mockUpsertMutateAsync).toHaveBeenCalledWith({
        taskId: "task-1",
        granUnidadId: "gu-3",
        estadoId: "est-ejec",
        porcentaje: 75,
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId("task-unidad-pct-GU3"),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("task-unidad-more-GU3"));
    const removeBtn = await screen.findByRole("button", { name: "Quitar GU3" });
    fireEvent.click(removeBtn);

    await waitFor(() => {
      expect(mockDeleteMutateAsync).toHaveBeenCalledWith({
        taskId: "task-1",
        granUnidadId: "gu-3",
      });
    });
  });
});
