import { useQuery } from "@tanstack/react-query";
import getProjects from "@/fetchers/project/get-projects";

function useGetProjects(
  {
    workspaceId,
    includeArchived = false,
    enabled = true,
  }: { workspaceId: string; includeArchived?: boolean; enabled?: boolean },
  refreshWhileVisible = false,
) {
  return useQuery({
    queryFn: () =>
      getProjects(
        includeArchived
          ? { workspaceId, includeArchived: "true" }
          : { workspaceId },
      ),
    queryKey: includeArchived
      ? ["projects", workspaceId, "including-archived"]
      : ["projects", workspaceId],
    enabled: enabled && !!workspaceId,
    staleTime: 30_000,
    // Home and the sidebar show statistics without a project socket.
    refetchInterval: refreshWhileVisible ? 30_000 : false,
  });
}

export default useGetProjects;
