import { ArrowRight, CalendarClock } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  flattenColumnTasks,
  groupTasksByAssignee,
  isTaskOverdue,
  type WorkspaceMemberEntry,
} from "@/components/project/views/task-metrics";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import {
  indexMilitaryProfiles,
  resolvePersonMilitary,
} from "@/hooks/use-responsable-foto";
import { getStatusColor } from "@/lib/agenda-palette";
import { cn } from "@/lib/cn";
import { isTaskCompleted } from "@/lib/due-date-status";
import { formatDateShort } from "@/lib/format";
import { parseTaskDate } from "@/lib/task-schedule";
import type { ProjectWithTasks } from "@/types/project";
import type Task from "@/types/task";

type PeopleViewProps = {
  project?: ProjectWithTasks;
  filteredProject?: ProjectWithTasks | null;
  workspaceId: string;
  isLoading: boolean;
  isError: boolean;
  hasActiveFilters: boolean;
  onOpenTask: (taskId: string) => void;
  onViewInGantt: (userId: string) => void;
};

const PRIORITY_WEIGHT: Record<string, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function sortKeyTasks(
  tasks: ReadonlyArray<Task>,
  columns?: ProjectWithTasks["columns"],
): Task[] {
  return [...tasks].sort((left, right) => {
    const leftOverdue = isTaskOverdue(left, columns);
    const rightOverdue = isTaskOverdue(right, columns);
    if (leftOverdue !== rightOverdue) return leftOverdue ? -1 : 1;

    const leftDue = parseTaskDate(left.dueDate)?.getTime() ?? Infinity;
    const rightDue = parseTaskDate(right.dueDate)?.getTime() ?? Infinity;
    if (leftDue !== rightDue) return leftDue - rightDue;

    const leftPriority = PRIORITY_WEIGHT[left.priority ?? ""] ?? 0;
    const rightPriority = PRIORITY_WEIGHT[right.priority ?? ""] ?? 0;
    return rightPriority - leftPriority;
  });
}

export function PeopleView({
  project,
  filteredProject,
  workspaceId,
  isLoading,
  isError,
  hasActiveFilters,
  onOpenTask,
  onViewInGantt,
}: PeopleViewProps) {
  const { t } = useTranslation();
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(workspaceId);
  const { data: projectMembers } = useGetProjectMembers({
    workspaceId,
    projectId: project?.id ?? "",
  });
  const militaryByUserId = useMemo(
    () => indexMilitaryProfiles(projectMembers),
    [projectMembers],
  );
  const members = useMemo(
    () => (workspaceUsers?.members ?? []) as WorkspaceMemberEntry[],
    [workspaceUsers?.members],
  );

  const allTasks = useMemo(() => flattenColumnTasks(project), [project]);
  const visibleTasks = useMemo(
    () => flattenColumnTasks(filteredProject ?? project),
    [filteredProject, project],
  );

  const cards = useMemo(() => {
    const groups = groupTasksByAssignee(
      visibleTasks,
      members,
      t("tasks:people.unassigned"),
    );

    return groups.map((group) => {
      const total = group.tasks.length;
      const completed = group.tasks.filter((task) =>
        isTaskCompleted(task.status, project?.columns),
      ).length;
      const openTasks = group.tasks.filter(
        (task) => !isTaskCompleted(task.status, project?.columns),
      );
      const overdue = openTasks.filter((task) =>
        isTaskOverdue(task, project?.columns),
      ).length;
      const compliance = total > 0 ? Math.round((completed / total) * 100) : 0;
      const keyTasks = sortKeyTasks(openTasks, project?.columns).slice(0, 3);

      return {
        ...group,
        total,
        open: openTasks.length,
        completed,
        overdue,
        compliance,
        keyTasks,
      };
    });
  }, [members, project?.columns, t, visibleTasks]);

  return (
    <div className="flex h-full min-h-0 min-w-0 max-w-full flex-col overflow-y-auto bg-background">
      <div className="border-border/60 border-b px-4 py-3.5 sm:px-6">
        <h1 className="font-semibold text-base tracking-tight text-foreground">
          {t("tasks:people.title")}
        </h1>
        <p className="mt-0.5 text-muted-foreground text-xs">
          {t("tasks:people.subtitle")}
        </p>
      </div>

      {isLoading ? (
        <div className="px-4 py-8 text-center text-sm text-muted-foreground">
          {t("common:empty.loading")}
        </div>
      ) : isError ? (
        <div className="px-4 py-8 text-center text-sm font-semibold text-destructive">
          {t("tasks:calendar.loadError")}
        </div>
      ) : allTasks.length === 0 ? (
        <div className="px-4 py-12 text-center text-sm text-muted-foreground">
          {t("tasks:people.empty")}
        </div>
      ) : cards.length === 0 && hasActiveFilters ? (
        <div className="px-4 py-12 text-center text-sm text-muted-foreground">
          {t("tasks:filterBar.noMatches")}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 p-4 sm:gap-5 sm:p-6 @2xl/main:grid-cols-2 @5xl/main:grid-cols-3">
          {cards.map((card) => {
            const military = resolvePersonMilitary(
              card.person.userId,
              militaryByUserId,
              card.tasks,
            );
            const mergedResponsable = card.person.responsable
              ? {
                  ...card.person.responsable,
                  cedula: card.person.cedula ?? military.cedula ?? null,
                  nacionalidad:
                    card.person.nacionalidad ?? military.nacionalidad ?? null,
                  grado: card.person.grado ?? military.grado ?? null,
                  categoria:
                    card.person.categoria ?? military.categoria ?? null,
                  componente:
                    card.person.componente ?? military.componente ?? null,
                  unidad: card.person.unidad ?? military.unidad ?? null,
                  cargo: card.person.cargo ?? military.cargo ?? null,
                  fotoUrl: card.person.fotoUrl ?? military.fotoUrl ?? null,
                }
              : null;
            const resolvedGrado = card.person.grado ?? military.grado;
            const resolvedUnidad = card.person.unidad ?? military.unidad;
            const subtitle = resolvedGrado
              ? `${resolvedGrado}${resolvedUnidad ? ` · ${resolvedUnidad}` : ""}`
              : card.person.subtitle;
            return (
              <Card
                key={card.person.key}
                className="@container/card min-w-0 justify-between overflow-hidden border-border/70"
              >
                <CardHeader className="gap-3 pb-3">
                  {card.person.isAssigned && mergedResponsable ? (
                    <ResponsableTarjeta
                      responsable={mergedResponsable}
                      workspaceId={project?.workspaceId}
                      triggerClassName="flex w-full min-w-0 items-center gap-3 rounded-md px-1 py-0.5 hover:bg-muted/60"
                    >
                      <PersonaFoto
                        userId={card.person.userId}
                        personaId={card.person.personaId}
                        esExterno={card.person.esExterno}
                        name={card.person.name}
                        fotoUrl={mergedResponsable.fotoUrl}
                        image={card.person.image}
                        cedula={mergedResponsable.cedula}
                        size="md"
                        className="size-11 text-sm"
                      />
                      <div className="min-w-0 flex-1 text-left">
                        <h2 className="min-w-0 font-semibold text-sm text-foreground">
                          <PersonaNombre
                            grado={mergedResponsable.grado}
                            apellidos={card.person.apellidos}
                            nombres={card.person.nombres}
                            nombreCompleto={card.person.name}
                            cedula={mergedResponsable.cedula}
                            tieneCedula={Boolean(
                              mergedResponsable.cedula ||
                              mergedResponsable.grado ||
                              card.person.apellidos ||
                              card.person.nombres ||
                              card.person.personaId,
                            )}
                          />
                        </h2>
                        <p
                          title={subtitle || undefined}
                          className="truncate text-xs text-muted-foreground"
                        >
                          {subtitle ||
                            t("tasks:people.totalAssigned", {
                              count: card.total,
                            })}
                        </p>
                      </div>
                    </ResponsableTarjeta>
                  ) : (
                    <div className="flex items-center gap-3">
                      <PersonaFoto
                        name={null}
                        size="md"
                        className="size-11 text-sm"
                      />
                      <div className="min-w-0 flex-1">
                        <h2
                          title={card.person.name}
                          className="truncate font-semibold text-sm text-foreground"
                        >
                          {card.person.name}
                        </h2>
                        <p
                          title={subtitle || undefined}
                          className="truncate text-xs text-muted-foreground"
                        >
                          {subtitle ||
                            t("tasks:people.totalAssigned", {
                              count: card.total,
                            })}
                        </p>
                      </div>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="flex flex-col gap-3.5">
                  <div className="grid grid-cols-2 gap-y-2 rounded-lg bg-muted/40 py-2 text-center @[23rem]/card:grid-cols-4 @[23rem]/card:divide-x @[23rem]/card:divide-border/60">
                    <div className="min-w-0 px-1.5">
                      <div className="font-semibold text-sm text-foreground tabular-nums">
                        {card.open}
                      </div>
                      <div
                        title={t("tasks:people.open")}
                        className="text-[11px] leading-tight text-muted-foreground"
                      >
                        {t("tasks:people.open")}
                      </div>
                    </div>
                    <div className="min-w-0 px-1.5">
                      <div className="font-semibold text-sm text-foreground tabular-nums">
                        {card.completed}
                      </div>
                      <div
                        title={t("tasks:people.completed")}
                        className="text-[11px] leading-tight text-muted-foreground"
                      >
                        {t("tasks:people.completed")}
                      </div>
                    </div>
                    <div className="min-w-0 px-1.5">
                      <div
                        className={cn(
                          "font-semibold text-sm tabular-nums",
                          card.overdue > 0
                            ? "text-destructive dark:text-red-300"
                            : "text-foreground",
                        )}
                      >
                        {card.overdue}
                      </div>
                      <div
                        title={t("tasks:people.overdue")}
                        className={cn(
                          "text-[11px] leading-tight",
                          card.overdue > 0
                            ? "text-destructive/90 dark:text-red-300"
                            : "text-muted-foreground",
                        )}
                      >
                        {t("tasks:people.overdue")}
                      </div>
                    </div>
                    <div className="min-w-0 px-1.5">
                      <div className="font-semibold text-sm text-foreground tabular-nums">
                        {card.compliance}%
                      </div>
                      <div
                        title={t("tasks:people.compliance")}
                        className="text-[11px] leading-tight text-muted-foreground"
                      >
                        {t("tasks:people.compliance")}
                      </div>
                    </div>
                  </div>

                  <Progress
                    value={card.compliance}
                    className="gap-1 [&_[data-slot=progress-track]]:h-1"
                  />

                  <div>
                    <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                      {t("tasks:people.recentTasks")}
                    </div>
                    {card.keyTasks.length === 0 ? (
                      <p className="rounded-md border border-border/50 border-dashed px-2.5 py-2 text-xs text-muted-foreground">
                        {t("tasks:people.noRecentTasks")}
                      </p>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        {card.keyTasks.map((task) => {
                          const statusSwatch = getStatusColor(task.status);
                          const overdue = isTaskOverdue(task, project?.columns);
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => onOpenTask(task.id)}
                              className="flex min-h-11 items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-accent/60 xl:min-h-0 xl:px-2 xl:py-1.5"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="size-2 shrink-0 rounded-full bg-(--swatch) dark:bg-(--swatch-dark)"
                                  style={
                                    {
                                      "--swatch": statusSwatch.fill,
                                      "--swatch-dark": statusSwatch.fillDark,
                                    } as React.CSSProperties
                                  }
                                />
                                <span
                                  title={task.title}
                                  className="truncate text-xs text-foreground"
                                >
                                  {task.title}
                                </span>
                              </div>
                              {task.dueDate ? (
                                <Badge
                                  variant={overdue ? "error" : "outline"}
                                  size="sm"
                                  className="shrink-0 gap-1 tabular-nums"
                                >
                                  <CalendarClock className="size-2.5" />
                                  {formatDateShort(task.dueDate)}
                                </Badge>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </CardContent>

                {card.person.userId ? (
                  <CardFooter className="border-border/50 border-t px-4 py-2.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11 w-full justify-between text-muted-foreground hover:text-foreground xl:min-h-8"
                      onClick={() => onViewInGantt(card.person.userId!)}
                    >
                      <span>{t("tasks:people.filterInGantt")}</span>
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </CardFooter>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
