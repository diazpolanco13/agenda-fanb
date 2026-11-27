import { useQuery } from "@tanstack/react-query";
import getAssignedTasks, {
  type GetAssignedTasksOptions,
} from "@/fetchers/task/get-assigned-tasks";

function useGetAssignedTasks(
  workspaceId: string | undefined,
  countOnly = false,
  options?: GetAssignedTasksOptions,
  enabled = true,
) {
  const includeCompleted = Boolean(options?.includeCompleted);
  const allWorkspaces = Boolean(options?.allWorkspaces);

  return useQuery({
    queryKey: [
      "assigned-tasks",
      workspaceId,
      { countOnly, includeCompleted, allWorkspaces },
    ],
    queryFn: () => getAssignedTasks(workspaceId ?? "", countOnly, options),
    enabled: enabled && Boolean(workspaceId),
    staleTime: 30_000,
    // Workspace pages have no project socket; refresh remote edits and activity
    // even when they do not produce a notification. Poll only while visible.
    refetchInterval: 30_000,
  });
}

export default useGetAssignedTasks;
