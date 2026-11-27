import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import TaskCardContent from "@/components/kanban-board/task-card/task-card-content";
import { TaskRowBody } from "@/components/list-view/task-row-body";
import { Badge } from "@/components/ui/badge";
import type {
  GranUnidad,
  TaskUnidadSummary,
} from "@/fetchers/grandes-unidades";
import { useGrandesUnidades } from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import { cn } from "@/lib/cn";
import { isTaskCompleted } from "@/lib/due-date-status";
import { useBackgroundStore } from "@/store/background";
import type { ProjectWithTasks } from "@/types/project";
import type Task from "@/types/task";

type UnitGroup = {
  key: string;
  granUnidadId: string | null;
  sigla: string;
  nombre: string;
  color: string;
  orden: number;
  tasks: Task[];
  promedioPct: number | null;
};

function computeAveragePct(
  cells: ReadonlyArray<
    Pick<
      TaskUnidadSummary,
      "cuentaComoCumplido" | "excluirDePromedio" | "porcentaje"
    >
  >,
): number | null {
  const aplicables = cells.filter((c) => !c.excluirDePromedio);
  if (aplicables.length === 0) return null;
  const total = aplicables.reduce((acc, c) => {
    if (c.cuentaComoCumplido) return acc + 100;
    return acc + Math.max(0, Math.min(100, Math.round(c.porcentaje || 0)));
  }, 0);
  return Math.round(total / aplicables.length);
}

function buildUnitGroups(
  project: ProjectWithTasks,
  catalogUnidades: GranUnidad[],
): UnitGroup[] {
  const allTasks = project.columns.flatMap((col) => col.tasks);
  const catalogById = new Map(catalogUnidades.map((u) => [u.id, u]));

  const buckets = new Map<
    string,
    {
      meta: Omit<UnitGroup, "tasks" | "promedioPct">;
      tasks: Task[];
      cells: TaskUnidadSummary[];
    }
  >();

  const unassigned: Task[] = [];

  for (const task of allTasks) {
    const taskUnidades = task.unidades ?? [];
    if (taskUnidades.length === 0) {
      unassigned.push(task);
      continue;
    }

    for (const u of taskUnidades) {
      const cat = catalogById.get(u.granUnidadId);
      const existing = buckets.get(u.granUnidadId);
      if (existing) {
        existing.tasks.push(task);
        existing.cells.push(u);
      } else {
        buckets.set(u.granUnidadId, {
          meta: {
            key: u.granUnidadId,
            granUnidadId: u.granUnidadId,
            sigla: cat?.sigla ?? u.sigla,
            nombre: cat?.nombre ?? u.nombre,
            color: cat?.color ?? u.color,
            orden: cat?.orden ?? u.orden,
          },
          tasks: [task],
          cells: [u],
        });
      }
    }
  }

  const groups: UnitGroup[] = Array.from(buckets.values())
    .sort(
      (a, b) =>
        a.meta.orden - b.meta.orden || a.meta.sigla.localeCompare(b.meta.sigla),
    )
    .map(({ meta, tasks, cells }) => ({
      ...meta,
      tasks,
      promedioPct: computeAveragePct(cells),
    }));

  if (unassigned.length > 0) {
    groups.push({
      key: "__unassigned__",
      granUnidadId: null,
      sigla: "S/U",
      nombre: "Sin unidad asignada",
      color: "#64748B",
      orden: Number.MAX_SAFE_INTEGER,
      tasks: unassigned,
      promedioPct: null,
    });
  }

  return groups;
}

function UnitGroupHeaderContent({ group }: { group: UnitGroup }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: group.color }}
      />
      <Badge
        variant="outline"
        size="sm"
        className="shrink-0 font-mono text-[10px] uppercase"
        style={{
          borderColor: `${group.color}55`,
          backgroundColor: `${group.color}14`,
        }}
      >
        {group.sigla}
      </Badge>
      <span className="min-w-0 truncate font-medium text-sm text-foreground">
        {group.nombre}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {group.tasks.length}
      </span>
      {group.promedioPct !== null ? (
        <span className="ml-auto shrink-0 rounded bg-muted px-1.5 py-0.5 font-medium text-[11px] text-foreground tabular-nums">
          {group.promedioPct}%
        </span>
      ) : null}
    </div>
  );
}

export function UnitGroupedBoardView({
  project,
}: {
  project: ProjectWithTasks;
}) {
  const { background } = useBackgroundStore();
  const { data: catalogData } = useGrandesUnidades(project.workspaceId);
  const groups = useMemo(
    () => buildUnitGroups(project, catalogData?.unidades ?? []),
    [project, catalogData?.unidades],
  );

  if (groups.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
        No hay tareas que coincidan con los filtros actuales.
      </div>
    );
  }

  return (
    <div
      className={cn("flex h-full w-full min-w-0 max-w-full flex-col", {
        "bg-linear-to-b from-muted/20 to-background": !background,
      })}
    >
      <div className="min-h-0 min-w-0 max-w-full flex-1 overflow-x-auto [-webkit-overflow-scrolling:touch]">
        <div className="flex h-full min-w-max gap-4 px-4 py-4 md:px-5">
          {groups.map((group) => (
            <div
              key={group.key}
              className="flex h-full max-w-96 min-w-[min(20rem,calc(100vw-4.5rem))] shrink-0 flex-1 flex-col rounded-xl bg-board-lane"
            >
              <div className="flex shrink-0 items-center gap-2 px-3 py-2.5">
                <UnitGroupHeaderContent group={group} />
              </div>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden px-1.5 pt-0.5 pb-2 [-webkit-overflow-scrolling:touch]">
                {group.tasks.map((task) => (
                  <TaskCardContent
                    key={`${group.key}:${task.id}`}
                    task={task}
                    isFinalColumn={isTaskCompleted(
                      task.status,
                      project.columns,
                    )}
                    disableDragDrop
                    isDragging={false}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function UnitGroupedListView({
  project,
}: {
  project: ProjectWithTasks;
}) {
  const navigate = useNavigate();
  const { data: catalogData } = useGrandesUnidades(project.workspaceId);
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(
    project.workspaceId,
  );
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const groups = useMemo(
    () => buildUnitGroups(project, catalogData?.unidades ?? []),
    [project, catalogData?.unidades],
  );

  const memberById = useMemo(
    () =>
      new Map((workspaceUsers?.members ?? []).map((m) => [m.userId, m.user])),
    [workspaceUsers?.members],
  );

  const openTask = (taskId: string) => {
    void navigate({
      to: ".",
      search: { taskId },
    });
  };

  if (groups.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
        No hay tareas que coincidan con los filtros actuales.
      </div>
    );
  }

  return (
    <div className="h-full w-full min-w-0 max-w-full overflow-auto bg-muted/20">
      <div className="divide-y divide-border/50">
        {groups.map((group) => {
          const isExpanded = !collapsed[group.key];
          return (
            <div
              key={group.key}
              className="min-w-0 max-w-full border-b border-border/50"
            >
              <div className="flex items-center justify-between border-b border-border/50 bg-muted/35 px-4 py-2">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setCollapsed((prev) => ({
                      ...prev,
                      [group.key]: !prev[group.key],
                    }))
                  }
                  className="flex min-h-11 xl:min-h-0 flex-1 items-center gap-2 text-left"
                >
                  <ChevronRight
                    className={cn(
                      "size-3.5 shrink-0 transition-transform duration-150",
                      isExpanded && "rotate-90",
                    )}
                  />
                  <UnitGroupHeaderContent group={group} />
                </button>
              </div>

              {isExpanded ? (
                <div className="divide-y divide-border/50 bg-card">
                  {group.tasks.map((task) => {
                    const member = task.userId
                      ? memberById.get(task.userId)
                      : undefined;
                    const taskCompleted = isTaskCompleted(
                      task.status,
                      project.columns,
                    );
                    return (
                      <div
                        key={`${group.key}:${task.id}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => openTask(task.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openTask(task.id);
                          }
                        }}
                        className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 px-3.5 py-2 transition-colors hover:bg-accent/60 sm:flex-nowrap sm:gap-3 sm:py-0 xl:h-10 xl:min-h-0"
                      >
                        <TaskRowBody
                          task={task}
                          projectSlug={project.slug}
                          workspaceId={project.workspaceId}
                          isCompleted={taskCompleted}
                          assigneeName={member?.name ?? task.assigneeName}
                          assigneeImage={member?.image ?? task.assigneeImage}
                        />
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
