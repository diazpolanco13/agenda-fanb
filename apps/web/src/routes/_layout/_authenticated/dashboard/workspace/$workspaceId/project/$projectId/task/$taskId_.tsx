import { TaskShortcuts } from "@/components/task/task-shortcuts";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import TaskLayout from "@/components/common/task-layout";
import PageTitle from "@/components/page-title";
import TaskDeleteDialog from "@/components/task/task-delete-dialog";
import TaskDetailsContent from "@/components/task/task-details-content";
import { TaskHeaderActions } from "@/components/task/header/task-header-actions";
import { PropertiesRail } from "@/components/task/properties/properties-rail";
import { PropertyChips } from "@/components/task/properties/property-chips";
import {
  TaskDetailsSkeleton,
  TaskPropertiesRailSkeleton,
} from "@/components/task/task-page-skeleton";
import { AlertDialogCreateHandle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import useGetProject from "@/hooks/queries/project/use-get-project";
import { TaskDetailBootstrapProvider } from "@/hooks/queries/task/task-detail-cache";
import useGetTask from "@/hooks/queries/task/use-get-task";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId_",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { projectId, workspaceId, taskId } = Route.useParams();

  return (
    <TaskDetailBootstrapProvider taskId={taskId}>
      <TaskPageContent
        taskId={taskId}
        projectId={projectId}
        workspaceId={workspaceId}
      />
    </TaskDetailBootstrapProvider>
  );
}

function TaskPageContent({
  taskId,
  projectId,
  workspaceId,
}: {
  taskId: string;
  projectId: string;
  workspaceId: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    data: task,
    isLoading: isTaskLoading,
    isError: isTaskError,
  } = useGetTask(taskId);
  const { data: project } = useGetProject({
    id: projectId,
    workspaceId,
  });
  const [deleteHandle] = useState(() => AlertDialogCreateHandle());

  const isLoading = isTaskLoading && !task;

  const handleDeleted = () => {
    navigate({
      to: "/dashboard/workspace/$workspaceId/project/$projectId/board",
      params: { workspaceId, projectId },
      replace: true,
    });
  };

  return (
    <TaskLayout
      taskId={taskId}
      projectId={projectId}
      workspaceId={workspaceId}
      headerActions={
        !isLoading && task ? (
          <TaskHeaderActions
            taskId={taskId}
            projectId={projectId}
            workspaceId={workspaceId}
            deleteHandle={deleteHandle}
            onMoved={({ destinationProjectId }) =>
              navigate({
                to: "/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId",
                params: {
                  workspaceId,
                  projectId: destinationProjectId,
                  taskId,
                },
                replace: true,
              })
            }
          />
        ) : null
      }
      rail={
        isLoading ? (
          <TaskPropertiesRailSkeleton />
        ) : isTaskError || !task ? null : (
          <PropertiesRail
            key={taskId}
            taskId={taskId}
            projectId={projectId}
            workspaceId={workspaceId}
            className="w-80 shrink-0"
          />
        )
      }
    >
      <PageTitle
        title={
          isLoading
            ? t("tasks:common.loadingTask")
            : isTaskError || !task
              ? t("tasks:common.taskNotFound")
              : project
                ? `${project.slug}-${task.number} ${task.title}`
                : undefined
        }
      />
      {!isLoading && task && (
        <TaskShortcuts
          taskId={taskId}
          projectId={projectId}
          workspaceId={workspaceId}
        />
      )}
      {!isLoading && task && (
        <TaskDeleteDialog
          handle={deleteHandle}
          taskId={taskId}
          onDeleted={handleDeleted}
        />
      )}
      {isLoading ? (
        <TaskDetailsSkeleton />
      ) : isTaskError || !task ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 px-4 py-12 text-center">
          <h1 className="text-2xl font-bold">
            {t("tasks:common.taskNotFound")}
          </h1>
          <p className="text-muted-foreground max-w-md">
            {t("tasks:common.taskNotFoundDescription", {
              defaultValue:
                "The task you are looking for does not exist or has been deleted.",
            })}
          </p>
          <Button
            variant="outline"
            className="min-h-11 xl:min-h-9"
            onClick={() =>
              navigate({
                to: "/dashboard/workspace/$workspaceId/project/$projectId/board",
                params: { workspaceId, projectId },
              })
            }
          >
            {t("navigation:sidebar.backToBoard", {
              defaultValue: "Back to board",
            })}
          </Button>
        </div>
      ) : (
        <TaskDetailsContent
          key={taskId}
          taskId={taskId}
          projectId={projectId}
          workspaceId={workspaceId}
          variant="page"
          className="mx-auto w-full min-w-0 max-w-2xl px-4 pt-6 pb-16 sm:px-6 xl:pt-12 xl:pb-20"
          properties={
            <PropertyChips
              taskId={taskId}
              projectId={projectId}
              workspaceId={workspaceId}
              className="pb-5 @4xl/main:hidden"
            />
          }
        />
      )}
    </TaskLayout>
  );
}
