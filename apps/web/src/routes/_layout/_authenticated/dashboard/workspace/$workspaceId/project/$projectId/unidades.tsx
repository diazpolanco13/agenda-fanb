import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import ProjectLayout from "@/components/common/project-layout";
import { SeguimientoPorUnidadPage } from "@/components/grandes-unidades/seguimiento-por-unidad-page";
import PageTitle from "@/components/page-title";
import useGetProject from "@/hooks/queries/project/use-get-project";

type ProjectUnidadesSearchParams = {
  unidadId?: string;
};

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/project/$projectId/unidades",
)({
  component: RouteComponent,
  validateSearch: (
    search: Record<string, unknown>,
  ): ProjectUnidadesSearchParams => ({
    unidadId: typeof search.unidadId === "string" ? search.unidadId : undefined,
  }),
});

function RouteComponent() {
  const { projectId, workspaceId } = Route.useParams();
  const { unidadId } = Route.useSearch();
  const navigate = useNavigate();
  const { data: project } = useGetProject({ id: projectId, workspaceId });

  const handleUnidadIdChange = useCallback(
    (nextUnidadId: string | undefined) => {
      void navigate({
        to: ".",
        search: nextUnidadId ? { unidadId: nextUnidadId } : {},
        replace: true,
      });
    },
    [navigate],
  );

  return (
    <ProjectLayout
      projectId={projectId}
      workspaceId={workspaceId}
      activeView="unidades"
    >
      <PageTitle
        title={
          project ? `${project.name} / Por unidad` : "Seguimiento por unidad"
        }
      />
      <div className="h-full overflow-y-auto overflow-x-hidden">
        <SeguimientoPorUnidadPage
          workspaceId={workspaceId}
          projectId={projectId}
          initialUnidadId={unidadId}
          onUnidadIdChange={handleUnidadIdChange}
        />
      </div>
    </ProjectLayout>
  );
}
