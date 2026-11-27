import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import ProjectLayout from "@/components/common/project-layout";
import { MatrizPage } from "@/components/matriz/matriz-page";
import PageTitle from "@/components/page-title";
import useGetProject from "@/hooks/queries/project/use-get-project";

type MatrizSearchParams = {
  taskId?: string;
};

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/project/$projectId/matriz",
)({
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): MatrizSearchParams => ({
    taskId: typeof search.taskId === "string" ? search.taskId : undefined,
  }),
});

function RouteComponent() {
  const { projectId, workspaceId } = Route.useParams();
  const { taskId } = Route.useSearch();
  const navigate = useNavigate();
  const { data: project } = useGetProject({ id: projectId, workspaceId });

  const handleTaskIdChange = useCallback(
    (nextTaskId: string | undefined) => {
      navigate({
        to: ".",
        search: nextTaskId ? { taskId: nextTaskId } : {},
        replace: true,
      });
    },
    [navigate],
  );

  return (
    <ProjectLayout
      projectId={projectId}
      workspaceId={workspaceId}
      activeView="matriz"
    >
      <PageTitle
        title={project ? `${project.name} / Matriz` : "Matriz de objetivos"}
      />
      <MatrizPage
        projectId={projectId}
        workspaceId={workspaceId}
        initialTaskId={taskId}
        onTaskIdChange={handleTaskIdChange}
      />
    </ProjectLayout>
  );
}
