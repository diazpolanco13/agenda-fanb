import { useMemo } from "react";
import useGetCustomFieldsByProject from "@/hooks/queries/custom-field/use-get-custom-fields-by-project";
import useGetCustomFieldValuesByProject from "@/hooks/queries/custom-field/use-get-custom-field-values-by-project";
import { useUserPreferencesStore } from "@/store/user-preferences";
import { cardFieldsForTask } from "./card-fields";

export function useTaskCardFields(projectId: string, taskId: string) {
  const { data: customFields } = useGetCustomFieldsByProject(projectId);
  const { data } = useGetCustomFieldValuesByProject(
    customFields?.length ? projectId : undefined,
  );
  const hiddenFieldIds = useUserPreferencesStore(
    (state) => state.hiddenCardFieldIds,
  );
  return useMemo(
    () => cardFieldsForTask(data, taskId, hiddenFieldIds),
    [data, taskId, hiddenFieldIds],
  );
}
