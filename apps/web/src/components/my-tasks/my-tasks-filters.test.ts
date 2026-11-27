import { describe, expect, it } from "vite-plus/test";
import type { AssignedTask } from "@/fetchers/task/get-assigned-tasks";
import {
  classifyTaskSegment,
  computeSegmentCounts,
  countActivePanelFilters,
  DEFAULT_MY_TASKS_FILTERS,
  filterMyTasks,
  groupMyTasks,
} from "./my-tasks-filters";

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
    priority: "medium",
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
    labels: [],
    ...overrides,
  };
}

const NOW = new Date("2026-11-26T12:00:00.000Z");

describe("my-tasks-filters", () => {
  it("classifies overdue, today, thisWeek, upcoming, noDueDate, and completedRecent", () => {
    expect(
      classifyTaskSegment(
        makeTask({ dueDate: "2026-11-25T12:00:00.000Z" }),
        NOW,
      ),
    ).toBe("overdue");
    expect(
      classifyTaskSegment(
        makeTask({ dueDate: "2026-11-26T18:00:00.000Z" }),
        NOW,
      ),
    ).toBe("today");
    expect(
      classifyTaskSegment(
        makeTask({ dueDate: "2026-11-29T12:00:00.000Z" }),
        NOW,
      ),
    ).toBe("thisWeek");
    expect(
      classifyTaskSegment(
        makeTask({ dueDate: "2026-12-10T12:00:00.000Z" }),
        NOW,
      ),
    ).toBe("upcoming");
    expect(classifyTaskSegment(makeTask({ dueDate: null }), NOW)).toBe(
      "noDueDate",
    );
    expect(
      classifyTaskSegment(
        makeTask({ dueDate: "2026-11-20T12:00:00.000Z", isFinal: true }),
        NOW,
      ),
    ).toBe("completedRecent");
  });

  it("computes segment counts excluding completed from active total", () => {
    const tasks = [
      makeTask({ id: "1", dueDate: "2026-11-24T12:00:00.000Z" }),
      makeTask({ id: "2", dueDate: "2026-11-26T12:00:00.000Z" }),
      makeTask({ id: "3", dueDate: null }),
      makeTask({ id: "4", isFinal: true }),
    ];
    const counts = computeSegmentCounts(tasks, NOW);
    expect(counts.all).toBe(3);
    expect(counts.overdue).toBe(1);
    expect(counts.today).toBe(1);
    expect(counts.noDueDate).toBe(1);
    expect(counts.completedRecent).toBe(1);
  });

  it("filters by search, priority, project, and segment", () => {
    const tasks = [
      makeTask({
        id: "1",
        title: "Preparar minuta",
        priority: "urgent",
        projectId: "p1",
        dueDate: "2026-11-25T12:00:00.000Z",
      }),
      makeTask({
        id: "2",
        title: "Revisar logística",
        priority: "low",
        projectId: "p2",
        dueDate: "2026-11-26T12:00:00.000Z",
      }),
    ];
    const filtered = filterMyTasks(
      tasks,
      {
        ...DEFAULT_MY_TASKS_FILTERS,
        search: "minuta",
        priority: "urgent",
        segment: "overdue",
      },
      NOW,
    );
    expect(filtered.map((t) => t.id)).toEqual(["1"]);
  });

  it("groups tasks by priority in descending severity order", () => {
    const tasks = [
      makeTask({ id: "1", priority: "low" }),
      makeTask({ id: "2", priority: "urgent" }),
      makeTask({ id: "3", priority: "high" }),
    ];
    const groups = groupMyTasks(tasks, "priority", {}, NOW);
    expect(groups.map((g) => g.title)).toEqual(["Urgente", "Alta", "Baja"]);
  });

  it("counts active panel filters excluding search and segment", () => {
    expect(countActivePanelFilters(DEFAULT_MY_TASKS_FILTERS)).toBe(0);
    expect(
      countActivePanelFilters({
        ...DEFAULT_MY_TASKS_FILTERS,
        search: "oficio",
        segment: "overdue",
      }),
    ).toBe(0);
    expect(
      countActivePanelFilters({
        ...DEFAULT_MY_TASKS_FILTERS,
        projectId: "p1",
        priority: "urgent",
        status: "in-progress",
        labelId: "ORDEN",
        granUnidadId: "gu-1",
        allWorkspaces: true,
        workspaceFilterId: "w2",
      }),
    ).toBe(6);
  });

  it("filters and groups tasks by granUnidad", () => {
    const unitA = {
      granUnidadId: "gu-a",
      nombre: "Unidad Alfa",
      sigla: "UA",
      color: "#16A34A",
      insignia: null,
      orden: 1,
      estadoId: null,
      estadoNombre: null,
      estadoColor: null,
      cuentaComoCumplido: false,
      excluirDePromedio: false,
      porcentaje: 50,
      nota: null,
      actualizadoEn: "2026-11-25T12:00:00.000Z",
    };
    const unitB = {
      ...unitA,
      granUnidadId: "gu-b",
      nombre: "Unidad Beta",
      sigla: "UB",
      color: "#D97706",
      orden: 2,
    };

    const tasks = [
      makeTask({ id: "t1", title: "Orden Alfa", unidades: [unitA] }),
      makeTask({ id: "t2", title: "Orden Conjunta", unidades: [unitA, unitB] }),
      makeTask({ id: "t3", title: "Tarea sin unidad", unidades: [] }),
    ];

    expect(
      filterMyTasks(
        tasks,
        { ...DEFAULT_MY_TASKS_FILTERS, granUnidadId: "gu-b" },
        NOW,
      ).map((t) => t.id),
    ).toEqual(["t2"]);

    expect(
      filterMyTasks(
        tasks,
        { ...DEFAULT_MY_TASKS_FILTERS, granUnidadId: "__none__" },
        NOW,
      ).map((t) => t.id),
    ).toEqual(["t3"]);

    const groups = groupMyTasks(tasks, "granUnidad", {}, NOW);
    expect(groups.map((g) => g.sigla)).toEqual(["UA", "UB", "S/U"]);
    expect(groups[0]?.tasks.map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(groups[1]?.tasks.map((t) => t.id)).toEqual(["t2"]);
    expect(groups[2]?.tasks.map((t) => t.id)).toEqual(["t3"]);
  });
});
