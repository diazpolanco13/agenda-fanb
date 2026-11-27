import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import WorkspaceLayout from "@/components/common/workspace-layout";
import { SeguimientoPorUnidadPage } from "@/components/grandes-unidades/seguimiento-por-unidad-page";
import PageTitle from "@/components/page-title";
import type { SemaforoUnidadColor } from "@/fetchers/grandes-unidades";

type UnidadesSearchParams = {
  unidadId?: string;
  semaforo?: "all" | SemaforoUnidadColor;
};

function parseSemaforo(raw: unknown): "all" | SemaforoUnidadColor | undefined {
  if (
    raw === "all" ||
    raw === "verde" ||
    raw === "ambar" ||
    raw === "rojo" ||
    raw === "sin_datos"
  ) {
    return raw;
  }
  return undefined;
}

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/unidades",
)({
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): UnidadesSearchParams => ({
    unidadId: typeof search.unidadId === "string" ? search.unidadId : undefined,
    semaforo: parseSemaforo(search.semaforo),
  }),
});

function RouteComponent() {
  const { workspaceId } = Route.useParams();
  const { unidadId, semaforo } = Route.useSearch();
  const navigate = useNavigate();

  const handleUnidadIdChange = useCallback(
    (nextUnidadId: string | undefined) => {
      void navigate({
        to: ".",
        search: (prev: UnidadesSearchParams) => ({
          ...prev,
          unidadId: nextUnidadId,
        }),
        replace: true,
      });
    },
    [navigate],
  );

  return (
    <>
      <PageTitle title="Seguimiento por unidad" />
      <WorkspaceLayout title="Seguimiento por unidad">
        <div className="h-full overflow-y-auto overflow-x-hidden">
          <SeguimientoPorUnidadPage
            workspaceId={workspaceId}
            initialUnidadId={unidadId}
            initialSemaforo={semaforo ?? "all"}
            onUnidadIdChange={handleUnidadIdChange}
          />
        </div>
      </WorkspaceLayout>
    </>
  );
}
