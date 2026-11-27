import { createFileRoute } from "@tanstack/react-router";
import WorkspaceLayout from "@/components/common/workspace-layout";
import { OrdenesPage } from "@/components/ordenes/ordenes-page";
import PageTitle from "@/components/page-title";

type OrdenesSearchParams = {
  granUnidadId?: string;
};

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/ordenes",
)({
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): OrdenesSearchParams => ({
    granUnidadId:
      typeof search.granUnidadId === "string" ? search.granUnidadId : undefined,
  }),
});

function RouteComponent() {
  const { workspaceId } = Route.useParams();
  const { granUnidadId } = Route.useSearch();

  return (
    <>
      <PageTitle title="Órdenes del Ministro" />
      <WorkspaceLayout title="Órdenes del Ministro">
        <div className="h-full overflow-y-auto overflow-x-hidden">
          <OrdenesPage
            workspaceId={workspaceId}
            initialGranUnidadId={granUnidadId}
          />
        </div>
      </WorkspaceLayout>
    </>
  );
}
