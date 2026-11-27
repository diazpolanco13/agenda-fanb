import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { eachDayOfInterval } from "date-fns";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import type Task from "@/types/task";
import { GanttTaskBar } from "./gantt-task-bar";

const mocks = vi.hoisted(() => ({
  updateTask: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/hooks/mutations/task/use-update-task", () => ({
  useUpdateTask: () => ({ mutateAsync: mocks.updateTask }),
}));

vi.mock("@/hooks/use-task-hover-prefetch", () => ({
  useTaskHoverPrefetch: () => ({}),
}));

vi.mock("@/components/responsable-avatar", () => ({
  ResponsableAvatar: () => <span data-testid="avatar-mock" />,
}));

vi.mock("@/lib/toast", () => ({
  toast: { error: (...args: unknown[]) => mocks.toastError(...args) },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const rangeStart = new Date(2026, 7, 25);
const days = eachDayOfInterval({
  start: rangeStart,
  end: new Date(2026, 8, 5),
});
const timeline = {
  days,
  rangeStart,
  gridTemplateColumns: `repeat(${days.length}, minmax(2.75rem, 2.75rem))`,
};

function makeScheduledTask(overrides: Partial<Task> = {}) {
  const scheduleStart = new Date(2026, 7, 27);
  const scheduleEnd = new Date(2026, 7, 31);
  return {
    id: "task-1",
    title: "Fase Operacional",
    number: 1,
    description: null,
    status: "in-progress",
    priority: "medium",
    startDate: "2026-08-27",
    dueDate: "2026-08-31",
    position: 1,
    createdAt: "2026-08-01T00:00:00.000Z",
    userId: null,
    assigneeId: null,
    assigneeName: null,
    projectId: "project-1",
    scheduleStart,
    scheduleEnd,
    ...overrides,
  };
}

beforeEach(() => {
  mocks.updateTask.mockReset();
  mocks.toastError.mockReset();
  vi.stubGlobal("PointerEvent", MouseEvent);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("GanttTaskBar touch targets and interactions", () => {
  it("renders summary phase bar with a single h-11 hit button and opens task on click", () => {
    const onOpenTask = vi.fn();
    const { container } = render(
      <GanttTaskBar
        task={makeScheduledTask({ title: "Fase I" })}
        timeline={timeline}
        pixelsPerDay={44}
        isMobile
        isCompact
        isSummary
        progressPercent={50}
        onOpenTask={onOpenTask}
      />,
    );

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    const hit = container.querySelector('[data-gantt-hit="summary"]');
    expect(hit).toBe(buttons[0]);
    expect(hit?.className).toContain("h-11");
    expect(container.querySelector("button.h-\\[9px\\]")).toBeNull();

    fireEvent.click(buttons[0]);
    expect(onOpenTask).toHaveBeenCalledTimes(1);
  });

  it("renders regular bar with h-11 xl:h-full hit button while keeping h-7 sm:h-6 visual bar", () => {
    const onOpenTask = vi.fn();
    const { container } = render(
      <GanttTaskBar
        task={makeScheduledTask({ title: "Tarea Alfa" })}
        timeline={timeline}
        pixelsPerDay={44}
        isMobile
        isCompact
        onOpenTask={onOpenTask}
      />,
    );

    const hit = container.querySelector(
      '[data-gantt-hit="task"]',
    ) as HTMLElement;
    expect(hit).not.toBeNull();
    expect(hit.className).toContain("h-11");
    expect(hit.className).toContain("xl:h-full");
    expect(hit.parentElement?.className).toContain("h-7");
    expect(hit.parentElement?.className).toContain("sm:h-6");

    fireEvent.pointerDown(hit, {
      pointerType: "touch",
      pointerId: 1,
      clientX: 100,
      clientY: 20,
    });
    fireEvent.pointerUp(window, {
      pointerType: "touch",
      pointerId: 1,
      clientX: 103,
      clientY: 22,
    });
    expect(onOpenTask).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(hit, {
      pointerType: "touch",
      pointerId: 2,
      clientX: 100,
      clientY: 20,
    });
    fireEvent.pointerUp(window, {
      pointerType: "touch",
      pointerId: 2,
      clientX: 130,
      clientY: 20,
    });
    expect(onOpenTask).toHaveBeenCalledTimes(1);
  });

  it("supports mouse click to open and resize handles on desktop", async () => {
    mocks.updateTask.mockResolvedValue({});
    const onOpenTask = vi.fn();
    const { container } = render(
      <GanttTaskBar
        task={makeScheduledTask({ title: "Tarea Desktop" })}
        timeline={timeline}
        pixelsPerDay={44}
        isMobile={false}
        isCompact={false}
        onOpenTask={onOpenTask}
      />,
    );

    const hit = container.querySelector(
      '[data-gantt-hit="task"]',
    ) as HTMLElement;
    fireEvent.pointerDown(hit, {
      pointerType: "mouse",
      button: 0,
      clientX: 120,
    });
    fireEvent.pointerUp(window, {
      pointerType: "mouse",
      button: 0,
      clientX: 121,
    });
    expect(onOpenTask).toHaveBeenCalledTimes(1);

    const resizeRight = screen.getByRole("button", {
      name: "tasks:gantt.resizeDue",
    });
    fireEvent.pointerDown(resizeRight, {
      pointerType: "mouse",
      button: 0,
      clientX: 200,
    });
    fireEvent.pointerUp(window, {
      pointerType: "mouse",
      button: 0,
      clientX: 288,
    });

    await waitFor(() => {
      expect(mocks.updateTask).toHaveBeenCalledTimes(1);
    });
  });

  it("renders milestone hit button with size-11 xl:size-7", () => {
    const onOpenTask = vi.fn();
    const { container } = render(
      <GanttTaskBar
        task={makeScheduledTask({ title: "Hito 1" })}
        timeline={timeline}
        pixelsPerDay={44}
        isMobile
        isCompact
        isMilestone
        onOpenTask={onOpenTask}
      />,
    );

    const hit = container.querySelector(
      '[data-gantt-hit="milestone"]',
    ) as HTMLElement;
    expect(hit).not.toBeNull();
    expect(hit.className).toContain("size-11");
    expect(hit.className).toContain("xl:size-7");
  });
});
