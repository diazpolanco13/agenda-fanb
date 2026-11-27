import { useQuery } from "@tanstack/react-query";
import { getBilling } from "@/fetchers/billing/get-billing";
import useGetConfig from "@/hooks/queries/config/use-get-config";

export function useGetBilling(workspaceId: string | undefined) {
  const { data: config } = useGetConfig();

  return useQuery({
    queryKey: ["billing", workspaceId],
    queryFn: () => getBilling(workspaceId as string),
    enabled: Boolean(workspaceId) && config?.billingEnabled === true,
    staleTime: 60_000,
  });
}
