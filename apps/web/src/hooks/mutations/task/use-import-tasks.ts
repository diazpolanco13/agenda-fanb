import { useMutation, useQueryClient } from "@tanstack/react-query";
import importTasks, { type TaskToImport } from "@/fetchers/task/import-tasks";

import { invalidateMyWork } from "@/lib/invalidate-my-work";

const useImportTasks = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      tasks,
      createMissingLabels,
    }: {
      projectId: string;
      tasks: TaskToImport[];
      createMissingLabels?: boolean;
    }) => importTasks(projectId, tasks, { createMissingLabels }),
    onSuccess: (_data, variables) => {
      invalidateMyWork(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({
        queryKey: ["tasks", variables.projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["project", variables.projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ["labels"] });
      void queryClient.invalidateQueries({ queryKey: ["matriz-proyecto"] });
      void queryClient.invalidateQueries({ queryKey: ["executive-summary"] });
    },
  });
};

export default useImportTasks;
