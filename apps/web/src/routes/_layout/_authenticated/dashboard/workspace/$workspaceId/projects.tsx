import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToParentElement } from "@dnd-kit/modifiers";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Import, LayoutGrid, Plus } from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { TrialExpiredCallout } from "@/components/billing/trial-expired-callout";
import WorkspaceLayout from "@/components/common/workspace-layout";
import { ConfidentialityBadge } from "@/components/confidentiality/confidentiality-badge";
import PageTitle from "@/components/page-title";
import CreateProjectModal from "@/components/shared/modals/create-project-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import icons from "@/constants/project-icons";
import useReorderProjects from "@/hooks/mutations/project/use-reorder-projects";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import { useCanImport } from "@/hooks/use-can-import";
import { useShortcut } from "@/lib/shortcuts/use-shortcut";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { formatDateMedium } from "@/lib/format";
import { EASE_OUT_CSS } from "@/lib/motion";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/projects",
)({
  component: RouteComponent,
});

function SortableProjectCard({
  id,
  canReorder,
  onClick,
  children,
}: {
  id: string;
  canReorder: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const {
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isSorting,
  } = useSortable({
    id,
    disabled: !canReorder,
    // The reorder already moves the card; animating the index change too
    // replays the same move from a stale offset.
    animateLayoutChanges: () => false,
    // dnd-kit defaults to `ease`; this is the app's curve.
    transition: { duration: 200, easing: EASE_OUT_CSS },
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    // Only while a drag is live, or the dropped card eases back from the drop
    // point over a grid that has already reordered.
    transition: isSorting ? transition : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      role="button"
      tabIndex={0}
      data-kaneo-sortable=""
      className={cn(
        "group/card flex min-h-[132px] min-w-0 cursor-pointer flex-col justify-between gap-3 rounded-xl border border-border/70 bg-card p-4 text-left transition-colors outline-none hover:border-border hover:bg-accent/35 focus-visible:ring-2 focus-visible:ring-ring",
        isDragging && "relative z-10 bg-muted shadow-md",
      )}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      {...(canReorder ? listeners : {})}
    >
      {children}
    </div>
  );
}

function RouteComponent() {
  const { t } = useTranslation();
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const { workspaceId } = Route.useParams();
  const navigate = useNavigate();
  const { data: projects, isLoading } = useGetProjects({
    workspaceId,
  });
  const reorderProjects = useReorderProjects();

  // React state, not the query cache: dnd-kit clears its transforms with a
  // setState in the same handler, while a cache write notifies a task later,
  // leaving a frame with the transforms gone and the rows not yet moved.
  const [droppedOrder, setDroppedOrder] = useState<string[] | null>(null);

  const orderedProjects = useMemo(() => {
    if (!projects || !droppedOrder) return projects;

    const rank = new Map(droppedOrder.map((id, index) => [id, index]));

    return [...projects].sort(
      (a, b) =>
        (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
        (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [projects, droppedOrder]);

  // Released once the server agrees, or a reorder made elsewhere stays pinned.
  useEffect(() => {
    if (!droppedOrder || !projects) return;
    if (projects.map((project) => project.id).join() === droppedOrder.join()) {
      setDroppedOrder(null);
    }
  }, [projects, droppedOrder]);

  const { canCreateProjects, canUpdateProjects } = useWorkspacePermission();
  const canCreate = canCreateProjects();
  const { canImport } = useCanImport();
  // Matches the API, which gates /project/reorder on `project: ["update"]`
  // alone — not the create+update+delete bundle.
  const canReorder = canUpdateProjects();

  // Below these thresholds the row is still a link and the page still scrolls;
  // above them the gesture becomes a drag.
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
  );

  const handleDragStart = () => {
    document.body.classList.add("kaneo-dragging");
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    document.body.classList.remove("kaneo-dragging");

    if (!over || active.id === over.id || !orderedProjects) return;

    const oldIndex = orderedProjects.findIndex(
      (project) => project.id === active.id,
    );
    const newIndex = orderedProjects.findIndex(
      (project) => project.id === over.id,
    );

    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(orderedProjects, oldIndex, newIndex);

    setDroppedOrder(reordered.map((project) => project.id));

    reorderProjects(workspaceId, reordered, {
      onError: () => {
        setDroppedOrder(null);
        toast.error(t("workspace:projects.reorderError"));
      },
    });
  };

  const handleCreateProject = () => {
    if (!canCreate) return;
    setIsCreateProjectOpen(true);
  };

  useShortcut("createProject", handleCreateProject, { scope: "view" });

  const handleProjectClick = (projectId: string) => {
    navigate({
      to: "/dashboard/workspace/$workspaceId/project/$projectId/board",
      params: { workspaceId, projectId },
    });
  };

  if (isLoading) {
    return (
      <>
        <PageTitle title={t("workspace:projects.pageTitle")} />
        <WorkspaceLayout
          title={t("workspace:projects.pageTitle")}
          headerActions={
            canCreate ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleCreateProject}
                className="min-h-11 xl:min-h-9 h-auto gap-1.5 px-3 xl:px-2.5 text-xs"
              >
                <Plus className="size-3.5" />
                {t("workspace:projects.createProject")}
              </Button>
            ) : null
          }
        >
          <div className="delayed-reveal grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-6 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex min-h-[132px] flex-col justify-between gap-3 rounded-xl border border-border/70 bg-card p-4"
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="size-5 shrink-0 rounded" />
                  <Skeleton className="h-4 w-36" />
                </div>
                <Skeleton className="h-2 w-full" />
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </WorkspaceLayout>
      </>
    );
  }

  if (!projects || projects.length === 0) {
    return (
      <>
        <PageTitle title={t("workspace:projects.pageTitle")} />
        <WorkspaceLayout
          title={t("workspace:projects.pageTitle")}
          headerActions={
            canCreate ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleCreateProject}
                className="min-h-11 xl:min-h-9 h-auto gap-1.5 px-3 xl:px-2.5 text-xs"
              >
                <Plus className="size-3.5" />
                {t("workspace:projects.createProject")}
              </Button>
            ) : null
          }
        >
          <TrialExpiredCallout workspaceId={workspaceId} className="m-4" />
          <Empty className="min-h-[60vh]">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <LayoutGrid />
              </EmptyMedia>
              <EmptyTitle>{t("workspace:projects.emptyTitle")}</EmptyTitle>
              <EmptyDescription>
                {canCreate
                  ? t("workspace:projects.emptyDescription")
                  : t("workspace:projects.emptyDescriptionReadOnly")}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row flex-wrap justify-center">
              {canCreate && (
                <Button
                  onClick={handleCreateProject}
                  className="min-h-11 xl:min-h-9"
                >
                  <Plus />
                  {t("workspace:projects.createProject")}
                </Button>
              )}
              {canImport && (
                <Button
                  variant="outline"
                  className="min-h-11 xl:min-h-9"
                  render={<Link to="/dashboard/settings/workspace/import" />}
                >
                  <Import />
                  {t("settings:workspaceImport.entry.projectsEmpty")}
                </Button>
              )}
            </EmptyContent>
          </Empty>
        </WorkspaceLayout>

        <CreateProjectModal
          open={isCreateProjectOpen}
          onClose={() => setIsCreateProjectOpen(false)}
        />
      </>
    );
  }

  return (
    <>
      <PageTitle title={t("workspace:projects.pageTitle")} />
      <WorkspaceLayout
        title={t("workspace:projects.pageTitle")}
        headerActions={
          canCreate ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleCreateProject}
              className="min-h-11 xl:min-h-9 h-auto gap-1.5 px-3 xl:px-2.5 text-xs"
            >
              <Plus className="size-3.5" />
              {t("workspace:projects.createProject")}
            </Button>
          ) : null
        }
      >
        <TrialExpiredCallout workspaceId={workspaceId} className="m-4" />
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToParentElement]}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => document.body.classList.remove("kaneo-dragging")}
        >
          <SortableContext
            items={orderedProjects?.map((project) => project.id) ?? []}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-6 lg:grid-cols-3">
              {orderedProjects?.map((project) => {
                if (!project?.id || !project.statistics) return null;

                const IconComponent =
                  icons[project.icon as keyof typeof icons] || icons.Layout;

                const getStatusText = () => {
                  if (project.statistics.totalTasks === 0)
                    return t("workspace:projects.projectStatus.notStarted");
                  if (project.statistics.completionPercentage === 100)
                    return t("workspace:projects.projectStatus.complete");
                  return t("workspace:projects.projectStatus.inProgress");
                };

                const getStatusVariant = () => {
                  if (project.statistics.totalTasks === 0) return "secondary";
                  if (project.statistics.completionPercentage === 100)
                    return "default";
                  return "outline";
                };

                const confidentialityLevel = (
                  project as {
                    confidentialityLevel?: string | null;
                  }
                ).confidentialityLevel;

                return (
                  <SortableProjectCard
                    key={project.id}
                    id={project.id}
                    canReorder={canReorder}
                    onClick={() => handleProjectClick(project.id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40 text-muted-foreground">
                          <IconComponent className="size-4" />
                        </span>
                        <h2
                          title={project.name}
                          className="min-w-0 flex-1 line-clamp-2 break-words leading-snug font-semibold text-sm text-foreground"
                        >
                          {project.name}
                        </h2>
                      </div>
                      {(confidentialityLevel === "reservada" ||
                        confidentialityLevel === "confidencial") && (
                        <ConfidentialityBadge
                          level={confidentialityLevel}
                          size="sm"
                        />
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">
                          {t("workspace:projects.progress")}
                        </span>
                        <span className="font-medium text-foreground tabular-nums">
                          {project.statistics.completionPercentage}%
                        </span>
                      </div>
                      <Progress
                        value={project.statistics.completionPercentage}
                        className="h-1.5 w-full"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 border-border/50 border-t pt-2.5">
                      <span
                        title={
                          project.statistics.dueDate
                            ? formatDateMedium(project.statistics.dueDate)
                            : t("workspace:projects.noDueDate")
                        }
                        className="truncate text-xs text-muted-foreground"
                      >
                        {project.statistics.dueDate
                          ? formatDateMedium(project.statistics.dueDate)
                          : t("workspace:projects.noDueDate")}
                      </span>
                      <Badge variant={getStatusVariant()} className="shrink-0">
                        {getStatusText()}
                      </Badge>
                    </div>
                  </SortableProjectCard>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      </WorkspaceLayout>

      <CreateProjectModal
        open={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
      />
    </>
  );
}
