import { useQuery } from "@tanstack/react-query";
import { getExecutiveSummary } from "@/fetchers/executive";

export function useExecutiveSummary(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["executive-summary", workspaceId],
    queryFn: () => getExecutiveSummary(workspaceId ?? ""),
    enabled: Boolean(workspaceId),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}
