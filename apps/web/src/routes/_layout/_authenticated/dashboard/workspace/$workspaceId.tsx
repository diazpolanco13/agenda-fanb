import { createFileRoute, Outlet } from "@tanstack/react-router";
import Layout from "@/components/common/layout";
import WorkspaceArchived from "@/components/common/workspace-archived";
import getNotifications from "@/fetchers/notification/get-notifications";
import getProjects from "@/fetchers/project/get-projects";
import getMyCapabilities from "@/fetchers/workspace/get-my-capabilities";
import getWorkspace from "@/fetchers/workspace/get-workspace";
import useWorkspaceArchived, {
  workspaceStatusQueryKey,
} from "@/hooks/queries/workspace/use-workspace-archived";
import { isWorkspaceArchivedError } from "@/lib/is-workspace-archived-error";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId",
)({
  loader: ({ context, params }) => {
    const { queryClient } = context;
    const { workspaceId } = params;
    void Promise.all([
      queryClient.prefetchQuery({
        queryKey: workspaceStatusQueryKey(workspaceId),
        queryFn: () => getWorkspace(workspaceId),
        retry: (count, error) => !isWorkspaceArchivedError(error) && count < 2,
        staleTime: 5 * 60 * 1000,
      }),
      queryClient.prefetchQuery({
        queryKey: ["projects", workspaceId],
        queryFn: () => getProjects({ workspaceId }),
        staleTime: 30_000,
      }),
      queryClient.prefetchQuery({
        queryKey: ["workspace-capabilities", workspaceId],
        queryFn: () => getMyCapabilities(workspaceId),
        staleTime: 60_000,
      }),
      queryClient.prefetchQuery({
        queryKey: ["notifications", workspaceId],
        queryFn: () => getNotifications(workspaceId),
        staleTime: 60_000,
      }),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { workspaceId } = Route.useParams();
  const isArchived = useWorkspaceArchived(workspaceId);

  if (isArchived) return <WorkspaceArchived />;

  return (
    <Layout>
      <Outlet />
    </Layout>
  );
}
