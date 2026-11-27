import { useQuery } from "@tanstack/react-query";
import useAuth from "@/components/providers/auth-provider/hooks/use-auth";
import getActiveWorkspaceUsers from "@/fetchers/workspace-user/get-active-workspace-users";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";

function getRouteWorkspaceId(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return window.location.pathname.match(
    /^\/dashboard\/workspace\/([^/]+)/,
  )?.[1];
}

export const useGetActiveWorkspaceUser = () => {
  const { user } = useAuth();
  const { data: workspace } = useActiveWorkspace();
  const workspaceId = getRouteWorkspaceId() ?? workspace?.id ?? "";

  return useQuery({
    queryKey: ["active-workspace-users", workspaceId],
    enabled: Boolean(workspaceId && user?.id),
    staleTime: 60_000,
    queryFn: () => getActiveWorkspaceUsers({ workspaceId }),
    select: (data) =>
      Array.isArray(data)
        ? null
        : (data.members.find((member) => member.userId === user?.id) ?? null),
  });
};
