import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  addDays,
  format,
  isSameMonth,
  isToday,
  isWeekend,
  type Locale,
} from "date-fns";
import { es } from "date-fns/locale";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ProjectLayout from "@/components/common/project-layout";
import { GanttDependencyArrows } from "@/components/gantt/gantt-dependency-arrows";
import {
  buildGanttHierarchy,
  type GanttRelation,
  type GanttRow,
  type GanttTaskLike,
} from "@/components/gantt/gantt-hierarchy";
import { GanttResizeSplitter } from "@/components/gantt/gantt-resize-splitter";
import { GanttTaskBar } from "@/components/gantt/gantt-task-bar";
import {
  type GanttColorMode,
  GanttToolbar,
} from "@/components/gantt/gantt-toolbar";
import {
  buildGanttTimeline,
  GANTT_ZOOM_CONFIG,
  type GanttZoom,
  parseTaskDate,
  resolveSmartGanttZoom,
} from "@/components/gantt/timeline";
import {
  getNextGanttZoom,
  useGanttLayout,
} from "@/components/gantt/use-gantt-layout";
import { useGanttPinchZoom } from "@/components/gantt/use-gantt-pinch-zoom";
import PageTitle from "@/components/page-title";
import { DisplaySection } from "@/components/project/display/display-section";
import { WeekStartControl } from "@/components/project/display/week-start-control";
import { ActiveFiltersBar } from "@/components/project/task-filters/active-filters-bar";
import { ProjectToolbar } from "@/components/project/toolbar/project-toolbar";
import { TaskCount } from "@/components/project/toolbar/task-count";
import { useProjectTaskView } from "@/components/project/toolbar/use-project-task-view";
import { LayoutSwitch } from "@/components/project/views/layout-switch";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import {
  getTaskResponsableDisplay,
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import TaskDetailsSheet from "@/components/task/task-details-sheet";
import getCustomFieldsByProject from "@/fetchers/custom-field/get-custom-fields-by-project";
import getLabelsByWorkspace from "@/fetchers/label/get-label-by-workspace";
import getProjectTaskRelations from "@/fetchers/task-relation/get-project-task-relations";
import getProjectMembers from "@/fetchers/workspace-user/get-project-members";
import { tasksQueryOptions } from "@/hooks/queries/task/tasks-query-options";
import { useGetTasks } from "@/hooks/queries/task/use-get-tasks";
import useGetProjectTaskRelations from "@/hooks/queries/task-relation/use-get-project-task-relations";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  indexMilitaryProfiles,
  resolvePersonMilitary,
} from "@/hooks/use-responsable-foto";
import {
  type AgendaColorSwatch,
  getAssigneeColor,
  getGroupColor,
  getPriorityColor,
  getStatusColor,
} from "@/lib/agenda-palette";
import { cn } from "@/lib/cn";
import { getPriorityLabel, getStatusLabel } from "@/lib/i18n/domain";
import { useUserPreferencesStore } from "@/store/user-preferences";

type GanttSearchParams = {
  taskId?: string;
};

const ROW_HEIGHT_PX = 44;

type TimelineSegment = {
  key: string;
  label: string;
  year: string;
  days: number;
};

function groupTimelineDays(
  days: Date[],
  getKey: (day: Date) => string,
  getLabel: (day: Date) => string,
): TimelineSegment[] {
  const segments: TimelineSegment[] = [];
  for (const day of days) {
    const key = getKey(day);
    const last = segments[segments.length - 1];
    if (last && last.key === key) {
      last.days += 1;
    } else {
      segments.push({
        key,
        label: getLabel(day),
        year: format(day, "yyyy"),
        days: 1,
      });
    }
  }
  return segments;
}

function escapeCsvCell(value: string): string {
  const safe = value.replaceAll('"', '""');
  return `"${safe}"`;
}

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/project/$projectId/gantt",
)({
  loader: ({ context, params }) => {
    const { queryClient } = context;
    const { workspaceId, projectId } = params;
    void Promise.all([
      queryClient.prefetchQuery({
        ...tasksQueryOptions(queryClient, projectId),
        staleTime: 15_000,
      }),
      queryClient.prefetchQuery({
        queryKey: ["labels", workspaceId],
        queryFn: () => getLabelsByWorkspace({ workspaceId }),
        staleTime: 60_000,
      }),
      queryClient.prefetchQuery({
        queryKey: ["custom-fields", projectId],
        queryFn: () => getCustomFieldsByProject({ projectId }),
        staleTime: 60_000,
      }),
      queryClient.prefetchQuery({
        queryKey: ["task-relations", "project", projectId],
        queryFn: () => getProjectTaskRelations(projectId),
        staleTime: 15_000,
      }),
      queryClient.prefetchQuery({
        queryKey: ["workspace-users", workspaceId, "project", projectId],
        queryFn: () => getProjectMembers({ workspaceId, projectId }),
        staleTime: 60_000,
      }),
    ]);
  },
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): GanttSearchParams => ({
    taskId: typeof search.taskId === "string" ? search.taskId : undefined,
  }),
});

function RouteComponent() {
  const { t, i18n } = useTranslation();
  const dateLocale: Locale | undefined = i18n?.language?.startsWith("es")
    ? es
    : undefined;
  const { projectId, workspaceId } = Route.useParams();
  const { taskId } = Route.useSearch();
  const navigate = useNavigate();
  const { data: project } = useGetTasks(projectId);
  const { data: relationsData } = useGetProjectTaskRelations(projectId);
  const { data: projectMembers } = useGetProjectMembers({
    workspaceId,
    projectId,
  });
  const weekStartsOn = useUserPreferencesStore((state) => state.weekStartsOn);
  const view = useProjectTaskView({
    project,
    projectId,
    workspaceId,
    scope: "schedule",
  });
  const filteredProject = view.filters.filteredProject;

  const [windowStart, setWindowStart] = useState<{
    projectId: string;
    date: Date;
  } | null>(null);
  const requestedStart =
    windowStart && windowStart.projectId === projectId
      ? windowStart.date
      : null;
  const showDate = useCallback(
    (date: Date) => setWindowStart({ projectId, date }),
    [projectId],
  );

  const [userZoom, setUserZoom] = useState<{
    projectId: string;
    zoom: GanttZoom;
  } | null>(null);
  const [colorMode, setColorMode] = useState<GanttColorMode>("group");
  const [collapsedByProject, setCollapsedByProject] = useState<{
    projectId: string;
    ids: Set<string>;
  }>({ projectId, ids: new Set() });

  const collapsedIds = useMemo(
    () =>
      collapsedByProject.projectId === projectId
        ? collapsedByProject.ids
        : new Set<string>(),
    [collapsedByProject, projectId],
  );

  const isMobile = useIsMobile();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const [pixelsPerDay, setPixelsPerDay] = useState(44);
  const todayCellRef = useRef<HTMLDivElement>(null);

  const hasCenteredOnTodayRef = useRef(false);
  const previousProjectIdRef = useRef(projectId);
  if (previousProjectIdRef.current !== projectId) {
    previousProjectIdRef.current = projectId;
    hasCenteredOnTodayRef.current = false;
  }

  const militaryByUserId = useMemo(
    () => indexMilitaryProfiles(projectMembers),
    [projectMembers],
  );

  const memberByUserId = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string | null; image: string | null }
    >();
    for (const member of projectMembers ?? []) {
      if (!member.id) continue;
      map.set(member.id, {
        id: member.id,
        name: member.name ?? null,
        image: member.image ?? null,
      });
    }
    return map;
  }, [projectMembers]);

  const allTasks = useMemo(
    () => [
      ...(project?.columns.flatMap((column) => column.tasks) ?? []),
      ...(project?.plannedTasks ?? []),
    ],
    [project],
  );

  const parsedTasks = useMemo(() => {
    const items: GanttTaskLike[] = [];
    for (const task of allTasks) {
      const parsedStart =
        parseTaskDate(task.startDate) ?? parseTaskDate(task.dueDate);
      const parsedEnd =
        parseTaskDate(task.dueDate) ?? parseTaskDate(task.startDate);

      if (!parsedStart || !parsedEnd) continue;

      const start = parsedStart <= parsedEnd ? parsedStart : parsedEnd;
      const end = parsedEnd >= parsedStart ? parsedEnd : parsedStart;
      const resolvedUserId = task.userId ?? task.assigneeId ?? null;
      const member = resolvedUserId
        ? memberByUserId.get(resolvedUserId)
        : undefined;
      const military = resolvePersonMilitary(resolvedUserId, militaryByUserId, [
        task,
      ]);

      items.push({
        ...task,
        assigneeName: task.assigneeName ?? member?.name ?? null,
        assigneeNombres: task.assigneeNombres ?? military.nombres ?? null,
        assigneeApellidos: task.assigneeApellidos ?? military.apellidos ?? null,
        assigneeImage: task.assigneeImage ?? member?.image ?? null,
        assigneeCedula: task.assigneeCedula ?? military.cedula ?? null,
        assigneeNacionalidad:
          task.assigneeNacionalidad ?? military.nacionalidad ?? null,
        assigneeGrado: task.assigneeGrado ?? military.grado ?? null,
        assigneeCategoria: task.assigneeCategoria ?? military.categoria ?? null,
        assigneeComponente:
          task.assigneeComponente ?? military.componente ?? null,
        assigneeUnidad: task.assigneeUnidad ?? military.unidad ?? null,
        assigneeCargo: task.assigneeCargo ?? military.cargo ?? null,
        assigneeTelefono: task.assigneeTelefono ?? military.telefono ?? null,
        assigneeCorreo: task.assigneeCorreo ?? military.correo ?? null,
        scheduleStart: start,
        scheduleEnd: end,
      });
    }
    return items.sort(
      (left, right) =>
        left.scheduleStart.getTime() - right.scheduleStart.getTime(),
    );
  }, [allTasks, memberByUserId, militaryByUserId]);

  const scheduledTasks = useMemo(() => {
    const visibleIds = new Set(
      [
        ...(filteredProject?.columns.flatMap((column) => column.tasks) ?? []),
        ...(filteredProject?.plannedTasks ?? []),
      ].map((task) => task.id),
    );
    return parsedTasks.filter((task) => visibleIds.has(task.id));
  }, [parsedTasks, filteredProject]);

  const relations = useMemo<GanttRelation[]>(
    () => (Array.isArray(relationsData) ? relationsData : []),
    [relationsData],
  );

  const columnsMeta = useMemo(
    () =>
      (project?.columns ?? []).map((col) => ({
        slug: (col as { slug?: string }).slug,
        isFinal: (col as { isFinal?: boolean }).isFinal,
      })),
    [project],
  );

  const hierarchy = useMemo(
    () =>
      buildGanttHierarchy(scheduledTasks, relations, columnsMeta, collapsedIds),
    [scheduledTasks, relations, columnsMeta, collapsedIds],
  );

  const smartZoom = useMemo(
    () => resolveSmartGanttZoom(parsedTasks),
    [parsedTasks],
  );
  const activeZoom: GanttZoom =
    userZoom && userZoom.projectId === projectId ? userZoom.zoom : smartZoom;

  const zoomConfig = GANTT_ZOOM_CONFIG[activeZoom];
  const dayColumnWidthRem = isMobile
    ? zoomConfig.mobileDayColumnWidthRem
    : zoomConfig.dayColumnWidthRem;

  const timeline = useMemo(
    () =>
      buildGanttTimeline(
        parsedTasks,
        weekStartsOn,
        dayColumnWidthRem,
        requestedStart,
        new Date(),
        zoomConfig.maxWindowDays,
      ),
    [
      parsedTasks,
      weekStartsOn,
      dayColumnWidthRem,
      requestedStart,
      zoomConfig.maxWindowDays,
    ],
  );

  const hasTimelineContent = Boolean(timeline && scheduledTasks.length > 0);
  const {
    isCompact,
    showTaskRail,
    toggleTaskRail,
    minRailWidthPx,
    maxRailWidthPx,
    effectiveRailWidthPx,
    setRailWidthPx,
    resetRailWidth,
    railColumns,
  } = useGanttLayout(scrollContainerRef, hasTimelineContent);

  const todayIndex = useMemo(
    () => timeline?.days.findIndex((day) => isToday(day)) ?? -1,
    [timeline],
  );
  const todayInRange = todayIndex >= 0;

  const scrollToToday = useCallback((behavior: ScrollBehavior = "smooth") => {
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    todayCellRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : behavior,
      inline: "center",
      block: "nearest",
    });
  }, []);

  useLayoutEffect(() => {
    const element = timelineTrackRef.current;
    if (!element || !timeline) return;

    const update = () => {
      const count = timeline.days.length;
      if (count <= 0) return;
      const measured = element.clientWidth / count;
      if (measured > 0) {
        setPixelsPerDay(measured);
      }
    };

    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [timeline]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- projectId is intentionally listed to force a re-run on project switch.
  useLayoutEffect(() => {
    if (
      hasCenteredOnTodayRef.current ||
      !todayInRange ||
      scheduledTasks.length === 0 ||
      !todayCellRef.current
    )
      return;
    hasCenteredOnTodayRef.current = true;
    scrollToToday("auto");
  }, [todayInRange, scrollToToday, projectId, scheduledTasks.length]);

  const finalStatusSet = useMemo(() => {
    const set = new Set<string>();
    for (const col of columnsMeta) {
      if (col.isFinal && col.slug) set.add(col.slug);
    }
    return set;
  }, [columnsMeta]);

  const getRowSwatch = useCallback(
    (row: GanttRow): AgendaColorSwatch => {
      switch (colorMode) {
        case "group":
          return getGroupColor(row.groupIndex);
        case "status":
          return getStatusColor(
            row.task.status,
            finalStatusSet.has(row.task.status),
          );
        case "priority":
          return getPriorityColor(row.task.priority);
        case "assignee":
          return getAssigneeColor(
            row.task.assigneeId || row.task.assigneeName || "unassigned",
          );
      }
    },
    [colorMode, finalStatusSet],
  );

  const toggleCollapse = useCallback(
    (taskIdToToggle: string) => {
      setCollapsedByProject((prev) => {
        const base =
          prev.projectId === projectId ? new Set(prev.ids) : new Set<string>();
        if (base.has(taskIdToToggle)) {
          base.delete(taskIdToToggle);
        } else {
          base.add(taskIdToToggle);
        }
        return { projectId, ids: base };
      });
    },
    [projectId],
  );

  const handleExpandAll = useCallback(() => {
    setCollapsedByProject({ projectId, ids: new Set() });
  }, [projectId]);

  const handleCollapseAll = useCallback(() => {
    setCollapsedByProject({
      projectId,
      ids: new Set(hierarchy.parentIds),
    });
  }, [hierarchy.parentIds, projectId]);

  const handleZoomChange = useCallback(
    (nextZoom: GanttZoom) => {
      setUserZoom({ projectId, zoom: nextZoom });
      setWindowStart(null);
    },
    [projectId],
  );

  const handleZoomIn = useCallback(() => {
    handleZoomChange(getNextGanttZoom(activeZoom, "in"));
  }, [activeZoom, handleZoomChange]);

  const handleZoomOut = useCallback(() => {
    handleZoomChange(getNextGanttZoom(activeZoom, "out"));
  }, [activeZoom, handleZoomChange]);

  useGanttPinchZoom(scrollContainerRef, {
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    enabled: hasTimelineContent,
  });

  const handleExportCsv = useCallback(() => {
    const header = [
      t("tasks:gantt.colNumber"),
      t("tasks:gantt.colName"),
      t("tasks:statusLabel", { defaultValue: "Estado" }),
      t("tasks:priorityLabel", { defaultValue: "Prioridad" }),
      t("tasks:gantt.colAssignee"),
      "Inicio",
      "Fin",
      t("tasks:gantt.colDuration"),
    ];
    const rows = hierarchy.allRows.map((row) => [
      row.wbs,
      row.task.title,
      getStatusLabel(row.task.status),
      row.task.priority ? getPriorityLabel(row.task.priority) : "",
      row.task.assigneeName ?? t("tasks:gantt.unassigned"),
      format(row.scheduleStart, "yyyy-MM-dd"),
      format(row.scheduleEnd, "yyyy-MM-dd"),
      row.isMilestone
        ? t("tasks:gantt.milestone")
        : t("tasks:gantt.daysShort", { count: row.durationDays }),
    ]);
    const csvContent =
      "\uFEFF" +
      [header, ...rows]
        .map((cols) =>
          cols.map((cell) => escapeCsvCell(String(cell))).join(","),
        )
        .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gantt-${project?.slug?.toLowerCase() ?? "proyecto"}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [hierarchy.allRows, project?.slug, t]);

  const yearSegments = useMemo(
    () =>
      timeline
        ? groupTimelineDays(
            timeline.days,
            (d) => format(d, "yyyy"),
            (d) => format(d, "yyyy"),
          )
        : [],
    [timeline],
  );

  const monthSegments = useMemo(
    () =>
      timeline
        ? groupTimelineDays(
            timeline.days,
            (d) => format(d, "yyyy-MM"),
            (d) => format(d, "MMM", { locale: dateLocale }),
          )
        : [],
    [dateLocale, timeline],
  );

  const todayPercent =
    timeline && todayIndex >= 0
      ? ((todayIndex + 0.5) / timeline.days.length) * 100
      : null;

  const hasParents = hierarchy.parentIds.size > 0;

  return (
    <ProjectLayout
      projectId={projectId}
      workspaceId={workspaceId}
      activeView="gantt"
      toolbar={
        <ProjectToolbar
          view={view}
          display={
            <>
              <DisplaySection>
                <LayoutSwitch
                  workspaceId={workspaceId}
                  projectId={projectId}
                  currentRoute="gantt"
                  currentView="gantt"
                />
              </DisplaySection>
              <DisplaySection>
                <WeekStartControl />
              </DisplaySection>
            </>
          }
        />
      }
      summary={
        <TaskCount shown={scheduledTasks.length} total={parsedTasks.length} />
      }
      filterBar={
        <ActiveFiltersBar
          subjects={view.subjects}
          onClear={view.filters.clearFilters}
          customFieldValues={view.filters.customFieldValues}
        />
      }
    >
      <PageTitle
        title={
          project
            ? t("tasks:gantt.pageTitle", { name: project.name })
            : undefined
        }
      />
      <div className="flex h-full min-h-0 min-w-0 max-w-full flex-col bg-background">
        <GanttToolbar
          isCompact={isCompact}
          showTaskRail={showTaskRail}
          onToggleTaskRail={toggleTaskRail}
          hasParents={hasParents}
          onExpandAll={handleExpandAll}
          onCollapseAll={handleCollapseAll}
          colorMode={colorMode}
          onColorModeChange={setColorMode}
          activeZoom={activeZoom}
          onZoomChange={handleZoomChange}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          timeline={timeline}
          onShowDate={showDate}
          onJumpToToday={() => scrollToToday()}
          canJumpToToday={todayInRange && scheduledTasks.length > 0}
          onExportCsv={handleExportCsv}
          onPrint={() => window.print()}
        />

        {!timeline || parsedTasks.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6">
            <div className="max-w-sm text-center">
              <h2 className="text-sm font-semibold text-foreground">
                {t("tasks:gantt.noTasks")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("tasks:gantt.noTasksSubtitle")}
              </p>
            </div>
          </div>
        ) : scheduledTasks.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6">
            <div className="max-w-sm text-center">
              <h2 className="text-sm font-semibold text-foreground">
                {t("tasks:gantt.noTasksFound")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("tasks:filterBar.noMatches")}
              </p>
            </div>
          </div>
        ) : (
          <div
            ref={scrollContainerRef}
            data-testid="gantt-scroll-container"
            className="relative min-h-0 min-w-0 max-w-full flex-1 overflow-auto overscroll-x-contain [touch-action:pan-x_pan-y] [-webkit-overflow-scrolling:touch] print:overflow-visible"
            style={{ scrollPaddingLeft: `${effectiveRailWidthPx}px` }}
          >
            <div className="flex w-max min-w-full items-stretch">
              {showTaskRail && (
                <div
                  data-testid="gantt-task-rail"
                  className="sticky left-0 z-[25] flex shrink-0 flex-col border-r border-border/60 bg-background"
                  style={{ width: `${effectiveRailWidthPx}px` }}
                >
                  <div className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center border-b border-border/60 bg-background/95 text-[11px] font-medium uppercase tracking-wide text-muted-foreground backdrop-blur">
                    {railColumns.showNumber && (
                      <div className="w-10 shrink-0 border-r border-border/45 px-1.5 py-2 text-center">
                        {t("tasks:gantt.colNumber")}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 truncate px-2.5 py-2">
                      {t("tasks:gantt.colName")}
                    </div>
                    {railColumns.showAssignee && (
                      <div className="w-[8.5rem] shrink-0 truncate border-l border-border/45 px-2.5 py-2">
                        {t("tasks:gantt.colAssignee")}
                      </div>
                    )}
                    {railColumns.showDuration && (
                      <div className="w-[4.5rem] shrink-0 truncate border-l border-border/45 px-2 py-2 text-center">
                        {t("tasks:gantt.colDuration")}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col">
                    {hierarchy.visibleRows.map((row) => {
                      const task = row.task;
                      const swatch = getRowSwatch(row);
                      const outOfWindow =
                        row.scheduleEnd < timeline.rangeStart ||
                        row.scheduleStart > timeline.rangeEnd;
                      const hasAssignee =
                        isResponsableAssigned(task) ||
                        Boolean(task.assigneeName);
                      const responsableDisplay = getTaskResponsableDisplay(
                        task,
                        task.userId
                          ? memberByUserId.get(task.userId)
                          : undefined,
                      );
                      const rowIndentPx = isCompact
                        ? 8 + Math.min(row.depth, 2) * 10
                        : 8 + row.depth * 14;

                      return (
                        <div
                          key={task.id}
                          className={cn(
                            "flex h-[44px] items-center border-b border-border/45 bg-background",
                            row.isSummary && "bg-muted/20",
                          )}
                        >
                          {railColumns.showNumber && (
                            <div className="w-10 shrink-0 border-r border-border/40 px-1 text-center text-[11px] font-medium tabular-nums text-muted-foreground">
                              {row.wbs}
                            </div>
                          )}

                          <div
                            className="flex min-w-0 flex-1 items-center gap-1.5 px-2"
                            style={{ paddingLeft: `${rowIndentPx}px` }}
                          >
                            {row.hasChildren ? (
                              <button
                                type="button"
                                aria-label={`${
                                  row.isExpanded
                                    ? t("tasks:gantt.collapseAll")
                                    : t("tasks:gantt.expandAll")
                                }: ${task.title}`}
                                aria-expanded={row.isExpanded}
                                onClick={() => toggleCollapse(task.id)}
                                className="group/toggle flex h-11 w-7 shrink-0 items-center justify-center xl:size-4"
                              >
                                <span className="flex size-4 items-center justify-center rounded-[3px] border border-border bg-muted/50 text-muted-foreground transition-colors group-hover/toggle:bg-muted group-hover/toggle:text-foreground">
                                  {row.isExpanded ? (
                                    <ChevronDown className="size-3" />
                                  ) : (
                                    <ChevronRight className="size-3" />
                                  )}
                                </span>
                              </button>
                            ) : (
                              <span
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: swatch.fill }}
                              />
                            )}

                            <button
                              type="button"
                              title={task.title}
                              className="flex h-11 min-w-0 flex-1 items-center overflow-hidden text-left text-xs transition-colors hover:text-primary xl:h-auto"
                              onClick={() =>
                                navigate({
                                  to: ".",
                                  search: { taskId: task.id },
                                  replace: true,
                                })
                              }
                            >
                              <span
                                className={cn(
                                  "min-w-0 truncate",
                                  row.isSummary
                                    ? "font-semibold text-foreground"
                                    : "font-medium text-foreground/90",
                                  row.isCompleted &&
                                    "line-through text-muted-foreground opacity-70",
                                )}
                              >
                                {task.title}
                              </span>
                            </button>

                            {row.isOverdue && (
                              <span
                                title={t("tasks:gantt.overdue")}
                                className="size-2 shrink-0 rounded-full bg-destructive"
                              />
                            )}

                            {outOfWindow && (
                              <button
                                type="button"
                                className="min-h-11 shrink-0 px-1 text-[10px] font-medium text-primary underline xl:min-h-0"
                                onClick={() =>
                                  showDate(addDays(row.scheduleStart, -7))
                                }
                              >
                                {t("tasks:gantt.showTaskDates")}
                              </button>
                            )}
                          </div>

                          {railColumns.showAssignee && (
                            <div className="flex w-[12.5rem] shrink-0 items-center gap-1.5 border-l border-border/50 px-2.5 xl:w-[14rem]">
                              {hasAssignee ? (
                                <ResponsableTarjeta
                                  responsable={
                                    responsableDisplay ?? {
                                      userId:
                                        task.userId ?? task.assigneeId ?? null,
                                      personaId:
                                        task.responsablePersonaId ?? null,
                                      esExterno: isResponsableExterno(task),
                                      name: task.assigneeName ?? null,
                                      nombres: task.assigneeNombres ?? null,
                                      apellidos: task.assigneeApellidos ?? null,
                                      fotoUrl: task.assigneeFotoUrl ?? null,
                                      image: task.assigneeImage ?? null,
                                      cedula: task.assigneeCedula ?? null,
                                      nacionalidad:
                                        task.assigneeNacionalidad ?? null,
                                      grado: task.assigneeGrado ?? null,
                                      categoria: task.assigneeCategoria ?? null,
                                      componente:
                                        task.assigneeComponente ?? null,
                                      unidad: task.assigneeUnidad ?? null,
                                      cargo: task.assigneeCargo ?? null,
                                      telefono: task.assigneeTelefono ?? null,
                                      correo: task.assigneeCorreo ?? null,
                                    }
                                  }
                                  workspaceId={workspaceId}
                                  triggerClassName="flex w-full min-w-0 items-center gap-1.5 rounded-sm py-0.5 hover:bg-muted/50"
                                >
                                  <PersonaFoto
                                    size="xs"
                                    userId={task.userId ?? task.assigneeId}
                                    personaId={task.responsablePersonaId}
                                    esExterno={isResponsableExterno(task)}
                                    name={task.assigneeName}
                                    fotoUrl={task.assigneeFotoUrl}
                                    image={task.assigneeImage}
                                    cedula={task.assigneeCedula}
                                  />
                                  <PersonaNombre
                                    grado={task.assigneeGrado}
                                    apellidos={task.assigneeApellidos}
                                    nombres={task.assigneeNombres}
                                    nombreCompleto={task.assigneeName}
                                    cedula={task.assigneeCedula}
                                    tieneCedula={Boolean(
                                      task.assigneeCedula ||
                                      task.assigneeGrado ||
                                      task.assigneeApellidos ||
                                      task.assigneeNombres ||
                                      task.responsablePersonaId,
                                    )}
                                    className="min-w-0 flex-1 text-xs text-foreground/85"
                                  />
                                </ResponsableTarjeta>
                              ) : !row.isSummary ? (
                                <>
                                  <ResponsableAvatar
                                    size="xs"
                                    assigned={false}
                                  />
                                  <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                                    {t("tasks:gantt.unassigned")}
                                  </span>
                                </>
                              ) : null}
                            </div>
                          )}

                          {railColumns.showDuration && (
                            <div className="flex w-[4.5rem] shrink-0 justify-end border-l border-border/50 px-2 text-right text-xs tabular-nums text-muted-foreground">
                              {row.isMilestone
                                ? t("tasks:gantt.milestone")
                                : t("tasks:gantt.daysShort", {
                                    count: row.durationDays,
                                  })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <GanttResizeSplitter
                    widthPx={effectiveRailWidthPx}
                    minPx={minRailWidthPx}
                    maxPx={maxRailWidthPx}
                    onResize={setRailWidthPx}
                    onReset={resetRailWidth}
                  />
                </div>
              )}

              <div
                data-testid="gantt-timeline-pane"
                className="relative flex min-w-0 flex-1 flex-col"
                style={{ minWidth: `${timeline.timelineMinWidthRem}rem` }}
              >
                <div className="sticky top-0 z-20 h-[52px] shrink-0 border-b border-border/60 bg-background/95 backdrop-blur">
                  {activeZoom === "months" ? (
                    <div className="flex h-full flex-col">
                      <div
                        className="grid border-b border-border/60"
                        style={{
                          gridTemplateColumns: timeline.gridTemplateColumns,
                        }}
                      >
                        {yearSegments.map((seg) => (
                          <div
                            key={seg.key}
                            style={{ gridColumn: `span ${seg.days}` }}
                            className="truncate border-r border-border/70 px-2 py-0.5 text-center text-[11px] font-semibold leading-4 text-muted-foreground"
                          >
                            {seg.label}
                          </div>
                        ))}
                      </div>
                      <div
                        className="relative grid flex-1 items-center"
                        style={{
                          gridTemplateColumns: timeline.gridTemplateColumns,
                        }}
                      >
                        {monthSegments.map((seg) => (
                          <div
                            key={seg.key}
                            style={{ gridColumn: `span ${seg.days}` }}
                            className="truncate border-r border-border/70 px-1 py-0.5 text-center text-xs font-medium capitalize text-foreground/85"
                          >
                            {seg.label}
                          </div>
                        ))}
                        {todayInRange && (
                          <div
                            ref={todayCellRef}
                            style={{
                              gridColumn: `${todayIndex + 1} / ${todayIndex + 2}`,
                            }}
                            className="pointer-events-none absolute inset-y-0 z-10 flex items-end justify-center"
                          >
                            <span className="mb-0.5 rounded-full bg-destructive px-1.5 py-px text-[9px] font-semibold leading-none text-white shadow-xs">
                              {t("tasks:gantt.today")}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : activeZoom === "weeks" ? (
                    <div className="flex h-full flex-col">
                      <div
                        className="grid border-b border-border/60"
                        style={{
                          gridTemplateColumns: timeline.gridTemplateColumns,
                        }}
                      >
                        {monthSegments.map((seg) => (
                          <div
                            key={seg.key}
                            style={{ gridColumn: `span ${seg.days}` }}
                            className="truncate border-r border-border/70 px-2 py-0.5 text-left text-[11px] font-semibold leading-4 capitalize text-muted-foreground"
                          >
                            {seg.label} {seg.year}
                          </div>
                        ))}
                      </div>
                      <div
                        className="grid flex-1"
                        style={{
                          gridTemplateColumns: timeline.gridTemplateColumns,
                        }}
                      >
                        {timeline.days.map((day, index) => {
                          const isWeekStart =
                            index === 0 || day.getDay() === weekStartsOn;
                          const isCurrentDay = isToday(day);
                          return (
                            <div
                              key={day.toISOString()}
                              ref={isCurrentDay ? todayCellRef : undefined}
                              className={cn(
                                "relative flex h-full items-center justify-center text-[10px]",
                                isWeekStart && "border-l border-border/70",
                                isWeekend(day) && "bg-muted/20",
                              )}
                            >
                              {isCurrentDay ? (
                                <span className="rounded-full bg-destructive px-1 py-0.5 text-[9px] font-semibold leading-none text-white">
                                  {format(day, "d")}
                                </span>
                              ) : isWeekStart ? (
                                <span className="font-medium text-foreground/80">
                                  {format(day, "d")}
                                </span>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div
                      className="grid h-full"
                      style={{
                        gridTemplateColumns: timeline.gridTemplateColumns,
                        minWidth: `${timeline.timelineMinWidthRem}rem`,
                      }}
                    >
                      {timeline.days.map((day, index) => {
                        const showMonth =
                          index === 0 ||
                          !isSameMonth(day, timeline.days[index - 1] ?? day);
                        const isCurrentDay = isToday(day);

                        return (
                          <div
                            key={day.toISOString()}
                            ref={isCurrentDay ? todayCellRef : undefined}
                            className={cn(
                              "flex h-full flex-col justify-center border-r border-border/70 px-0.5 py-1 text-center sm:px-1",
                              isWeekend(day) && "bg-muted/25",
                            )}
                          >
                            <div className="h-4 text-[10px] font-medium capitalize text-muted-foreground">
                              {isCurrentDay ? (
                                <span className="rounded-full bg-destructive/15 px-1 text-[9px] font-semibold text-destructive">
                                  {t("tasks:gantt.today")}
                                </span>
                              ) : showMonth ? (
                                format(day, "MMM", { locale: dateLocale })
                              ) : (
                                ""
                              )}
                            </div>
                            <div
                              className={cn(
                                "mx-auto flex size-6 items-center justify-center rounded-full text-xs font-medium",
                                isCurrentDay && "bg-destructive text-white",
                              )}
                            >
                              {format(day, "d")}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="relative flex-1">
                  <div
                    ref={timelineTrackRef}
                    className="pointer-events-none absolute inset-0 z-0 grid"
                    style={{
                      gridTemplateColumns: timeline.gridTemplateColumns,
                      width: `${timeline.timelineMinWidthRem}rem`,
                    }}
                  >
                    {timeline.days.map((day) => {
                      const isMonthBoundary =
                        activeZoom === "months" && day.getDate() === 1;
                      const isWeekBoundary =
                        activeZoom === "weeks" && day.getDay() === weekStartsOn;
                      return (
                        <div
                          key={`bg-line-${day.toISOString()}`}
                          className={cn(
                            "h-full min-h-0",
                            activeZoom === "days" &&
                              "border-r border-border/40",
                            activeZoom === "weeks" &&
                              (isWeekBoundary
                                ? "border-l border-border/50"
                                : "border-r border-border/15"),
                            activeZoom === "months" &&
                              isMonthBoundary &&
                              "border-l border-border/50",
                            activeZoom !== "months" &&
                              isWeekend(day) &&
                              "bg-muted/20",
                          )}
                        />
                      );
                    })}

                    {todayPercent !== null && (
                      <div
                        aria-hidden="true"
                        data-testid="gantt-today-line"
                        className="pointer-events-none absolute inset-y-0 z-[6] w-[2px] -translate-x-1/2 bg-destructive/75"
                        style={{ left: `${todayPercent}%` }}
                      />
                    )}

                    <GanttDependencyArrows
                      rows={hierarchy.visibleRows}
                      relations={relations}
                      rangeStart={timeline.rangeStart}
                      dayCount={timeline.days.length}
                      pixelsPerDay={pixelsPerDay}
                      rowHeightPx={ROW_HEIGHT_PX}
                    />
                  </div>

                  <div className="relative z-10 flex flex-col">
                    {hierarchy.visibleRows.map((row) => {
                      const task = row.task;
                      const swatch = getRowSwatch(row);

                      return (
                        <div
                          key={task.id}
                          className={cn(
                            "relative h-[44px] shrink-0 select-none border-b border-border/45",
                            row.isSummary && "bg-muted/20",
                          )}
                          style={{
                            width: `${timeline.timelineMinWidthRem}rem`,
                          }}
                        >
                          <GanttTaskBar
                            task={task}
                            timeline={timeline}
                            pixelsPerDay={pixelsPerDay}
                            isMobile={isMobile}
                            isCompact={isCompact}
                            isSummary={row.isSummary}
                            isMilestone={row.isMilestone}
                            isCompleted={row.isCompleted}
                            isOverdue={row.isOverdue}
                            progressPercent={row.progressPercent}
                            swatch={swatch}
                            scheduleStart={row.scheduleStart}
                            scheduleEnd={row.scheduleEnd}
                            assigneeId={task.userId ?? task.assigneeId}
                            responsablePersonaId={task.responsablePersonaId}
                            assigneeEsExterno={task.assigneeEsExterno}
                            assigneeFotoUrl={task.assigneeFotoUrl}
                            assigneeName={task.assigneeName}
                            assigneeNombres={task.assigneeNombres}
                            assigneeApellidos={task.assigneeApellidos}
                            assigneeImage={task.assigneeImage}
                            assigneeCedula={task.assigneeCedula}
                            assigneeGrado={task.assigneeGrado}
                            assigneeComponente={task.assigneeComponente}
                            assigneeUnidad={task.assigneeUnidad}
                            onOpenTask={() =>
                              navigate({
                                to: ".",
                                search: { taskId: task.id },
                                replace: true,
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <TaskDetailsSheet
          taskId={taskId}
          projectId={projectId}
          workspaceId={workspaceId}
          onClose={() =>
            navigate({
              to: ".",
              search: {},
              replace: true,
            })
          }
        />
      </div>
    </ProjectLayout>
  );
}
