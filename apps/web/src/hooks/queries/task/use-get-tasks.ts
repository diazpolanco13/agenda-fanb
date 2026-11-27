import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useBoardProgress } from "./board-progress";
import { tasksQueryOptions } from "./tasks-query-options";

export function useGetTasks(
  projectId: string,
  {
    refetchOnMount,
    enabled = true,
  }: { refetchOnMount?: boolean; enabled?: boolean } = {},
) {
  const queryClient = useQueryClient();
  const progress = useBoardProgress(projectId);
  const query = useQuery({
    ...tasksQueryOptions(queryClient, projectId),
    staleTime: 15_000,
    ...(refetchOnMount !== undefined ? { refetchOnMount } : {}),
    enabled: enabled && Boolean(projectId),
  });
  return {
    ...query,
    data: query.data ?? (query.isFetching ? progress : undefined),
  };
}
