import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { AssignedTask } from "@/fetchers/task/get-assigned-tasks";
import { MyTasksFilterBar } from "./my-tasks-filter-bar";
import {
  DEFAULT_MY_TASKS_FILTERS,
  type MyTasksFilterState,
  type MyTasksGroupBy,
} from "./my-tasks-filters";

const mocks = vi.hoisted(() => ({
  savedFilters: [
    {
      id: "sf-1",
      workspaceId: "w1",
      scope: "my-tasks",
      name: "Urgentes despacho",
      filters: { priority: "urgent", groupBy: "priority" },
    },
  ],
  createFilter: vi.fn().mockResolvedValue({}),
  deleteFilter: vi.fn().mockResolvedValue({}),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/hooks/queries/user/use-saved-filters", () => ({
  useSavedFilters: () => ({ data: mocks.savedFilters }),
  useCreateSavedFilter: () => ({
    mutateAsync: mocks.createFilter,
    isPending: false,
  }),
  useDeleteSavedFilter: () => ({ mutateAsync: mocks.deleteFilter }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

function makeTask(overrides: Partial<AssignedTask> = {}): AssignedTask {
  return {
    id: "t1",
    projectId: "p1",
    workspaceId: "w1",
    workspaceName: "Despacho",
    number: 1,
    title: "Revisar oficio",
    status: "to-do",
    columnId: "c1",
    position: 0,
    statusName: "Por hacer",
    statusIcon: null,
    isFinal: false,
    priority: "urgent",
    startDate: null,
    dueDate: null,
    createdAt: "2026-11-20T12:00:00.000Z",
    updatedAt: "2026-11-25T12:00:00.000Z",
    userId: "u1",
    assigneeName: "Carlos",
    assigneeImage: null,
    projectName: "Operaciones",
    projectSlug: "OP",
    projectIcon: null,
    labels: [{ id: "l1", name: "ORDEN", color: "red" }],
    ...overrides,
  };
}

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function Harness({
  initialFilters = DEFAULT_MY_TASKS_FILTERS,
}: {
  initialFilters?: MyTasksFilterState;
}) {
  const [filters, setFilters] = useState<MyTasksFilterState>(initialFilters);
  const [groupBy, setGroupBy] = useState<MyTasksGroupBy>("dueDate");

  return (
    <MyTasksFilterBar
      workspaceId="w1"
      scope="assigned"
      viewMode="list"
      groupBy={groupBy}
      onGroupByChange={setGroupBy}
      filters={filters}
      onFiltersChange={setFilters}
      tasks={[makeTask()]}
      workspaces={[
        { id: "w1", name: "Despacho" },
        { id: "w2", name: "Estado Mayor" },
      ]}
    />
  );
}

describe("MyTasksFilterBar", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders single-row search + Filtros trigger with counter badge and active chips", () => {
    mockMatchMedia(false);
    render(
      <Harness
        initialFilters={{
          ...DEFAULT_MY_TASKS_FILTERS,
          priority: "urgent",
          projectId: "p1",
        }}
      />,
    );

    expect(screen.getByLabelText("Buscar tareas")).toBeInTheDocument();
    expect(screen.getByTestId("my-tasks-filters-trigger")).toBeInTheDocument();
    expect(screen.getByTestId("my-tasks-filters-count")).toHaveTextContent("2");
    expect(screen.getByTestId("filter-chip-project")).toHaveTextContent(
      "Proyecto: Operaciones",
    );
    expect(screen.getByTestId("filter-chip-priority")).toHaveTextContent(
      "Prioridad: Urgente",
    );

    fireEvent.click(screen.getByTestId("filter-chip-priority"));
    expect(screen.queryByTestId("filter-chip-priority")).toBeNull();
    expect(screen.getByTestId("my-tasks-filters-count")).toHaveTextContent("1");

    fireEvent.click(screen.getByTestId("my-tasks-clear-filters"));
    expect(screen.queryByTestId("my-tasks-active-chips")).toBeNull();
    expect(screen.queryByTestId("my-tasks-filters-count")).toBeNull();
  });

  it("opens Sheet on compact (<1024px) viewports and applies saved filter", async () => {
    mockMatchMedia(true);
    render(<Harness />);

    fireEvent.click(screen.getByTestId("my-tasks-filters-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("my-tasks-filters-sheet")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("my-tasks-filters-popover")).toBeNull();

    fireEvent.click(screen.getByText("Urgentes despacho"));

    await waitFor(() => {
      expect(screen.getByTestId("filter-chip-priority")).toHaveTextContent(
        "Prioridad: Urgente",
      );
    });
  });

  it("opens Popover on desktop (>=1024px) viewports", async () => {
    mockMatchMedia(false);
    render(<Harness />);

    fireEvent.click(screen.getByTestId("my-tasks-filters-trigger"));

    await waitFor(() => {
      expect(
        screen.getByTestId("my-tasks-filters-popover"),
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId("my-tasks-filters-sheet")).toBeNull();
  });
});
