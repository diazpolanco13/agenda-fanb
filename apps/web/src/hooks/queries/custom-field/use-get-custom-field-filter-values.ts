import { useQuery } from "@tanstack/react-query";
import getCustomFieldFilterValues from "@/fetchers/custom-field/get-custom-field-filter-values";

function useGetCustomFieldFilterValues(projectId: string | undefined) {
  return useQuery({
    queryKey: ["custom-field-filter-values", projectId],
    queryFn: () => getCustomFieldFilterValues({ projectId: projectId ?? "" }),
    enabled: Boolean(projectId),
    staleTime: 60_000,
  });
}

export default useGetCustomFieldFilterValues;
