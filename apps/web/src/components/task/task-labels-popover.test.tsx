import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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
import type Task from "@/types/task";
import TaskLabelsPopover from "./task-labels-popover";

const mocks = vi.hoisted(() => ({
  createLabel: vi.fn(),
  attachLabel: vi.fn(),
  detachLabel: vi.fn(),
  taskLabels: [] as Array<{
    id: string;
    name: string;
    color: string;
    taskId: string | null;
  }>,
  workspaceLabels: [] as Array<{
    id: string;
    name: string;
    color: string;
    taskId: string | null;
    workspaceId: string;
  }>,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { name?: string }) =>
      opts?.name ? `${key}:${opts.name}` : key,
  }),
}));

vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateLabels: () => true,
    canCreateLabels: () => true,
  }),
}));

vi.mock("@/hooks/mutations/label/use-create-label", () => ({
  default: () => ({ mutateAsync: mocks.createLabel }),
}));

vi.mock("@/hooks/mutations/label/use-attach-label-to-task", () => ({
  default: () => ({ mutateAsync: mocks.attachLabel }),
}));

vi.mock("@/hooks/mutations/label/use-detach-label-from-task", () => ({
  default: () => ({ mutateAsync: mocks.detachLabel }),
}));

vi.mock("@/hooks/queries/label/use-get-labels-by-task", () => ({
  default: () => ({ data: mocks.taskLabels }),
}));

vi.mock("@/hooks/queries/label/use-get-labels-by-workspace", () => ({
  default: () => ({ data: mocks.workspaceLabels }),
}));

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const task = {
  id: "task-1",
  projectId: "proj-1",
  title: "Tarea prueba",
  status: "to-do",
} as Task;

beforeEach(() => {
  mocks.taskLabels = [];
  mocks.workspaceLabels = [
    {
      id: "lbl-existing",
      name: "Operaciones",
      color: "green",
      taskId: null,
      workspaceId: "ws-1",
    },
  ];
  mocks.createLabel.mockResolvedValue({
    id: "lbl-created",
    name: "UrgenciaQA",
    color: "blue",
    taskId: null,
    workspaceId: "ws-1",
  });
  mocks.attachLabel.mockResolvedValue({
    id: "lbl-task-1",
    name: "UrgenciaQA",
    color: "blue",
    taskId: "task-1",
    workspaceId: "ws-1",
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("TaskLabelsPopover", () => {
  it("crea una etiqueta nueva y la aplica inmediatamente a la tarea", async () => {
    render(
      <TaskLabelsPopover task={task} workspaceId="ws-1">
        <button type="button">Etiquetas</button>
      </TaskLabelsPopover>,
      { wrapper: Wrapper },
    );

    fireEvent.click(screen.getByRole("button", { name: "Etiquetas" }));
    const input = await screen.findByPlaceholderText(
      "tasks:popover.labels.searchPlaceholder",
    );
    fireEvent.change(input, { target: { value: "UrgenciaQA" } });

    const createOption = await screen.findByRole("option", {
      name: /tasks:popover\.labels\.create:UrgenciaQA/,
    });
    fireEvent.click(createOption);

    await waitFor(() => {
      expect(mocks.createLabel).toHaveBeenCalledWith({
        name: "UrgenciaQA",
        color: "blue",
        workspaceId: "ws-1",
      });
      expect(mocks.attachLabel).toHaveBeenCalledWith({
        labelId: "lbl-created",
        taskId: "task-1",
      });
    });
  });

  it("selecciona una etiqueta existente por coincidencia exacta", async () => {
    render(
      <TaskLabelsPopover task={task} workspaceId="ws-1">
        <button type="button">Etiquetas</button>
      </TaskLabelsPopover>,
      { wrapper: Wrapper },
    );

    fireEvent.click(screen.getByRole("button", { name: "Etiquetas" }));
    const input = await screen.findByPlaceholderText(
      "tasks:popover.labels.searchPlaceholder",
    );
    fireEvent.change(input, { target: { value: "Operaciones" } });

    const existingOption = await screen.findByRole("option", {
      name: /Operaciones/,
    });
    fireEvent.click(existingOption);

    await waitFor(() => {
      expect(mocks.attachLabel).toHaveBeenCalledWith({
        labelId: "lbl-existing",
        taskId: "task-1",
      });
    });
    expect(mocks.createLabel).not.toHaveBeenCalled();
  });
});
