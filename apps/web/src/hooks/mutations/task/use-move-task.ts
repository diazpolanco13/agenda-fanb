import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FolderInputIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import moveTask from "@/fetchers/task/move-task";
import { invalidateMyWork } from "@/lib/invalidate-my-work";
import { invalidateTaskRelations } from "@/lib/invalidate-task-relations";
import { toast } from "@/lib/toast";
import useProjectStore from "@/store/project";
import type { ProjectWithTasks } from "@/types/project";
import { removeTaskFromProject } from "./remove-task-from-project";

export function useMoveTask() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: moveTask,
    onSuccess: (result, variables) => {
      queryClient.setQueryData<ProjectWithTasks | undefined>(
        ["tasks", result.sourceProjectId],
        (board) =>
          board ? removeTaskFromProject(board, variables.taskId) : board,
      );
      const { project, setProject } = useProjectStore.getState();
      if (project?.id === result.sourceProjectId) {
        setProject(removeTaskFromProject(project, variables.taskId));
      }

      invalidateMyWork(queryClient);
      void invalidateTaskRelations(queryClient, variables.taskId);
      toast.success(t("tasks:move.success"), { icon: FolderInputIcon });
      queryClient.invalidateQueries({
        queryKey: ["external-links", variables.taskId],
      });
      queryClient.invalidateQueries({
        queryKey: ["task", variables.taskId],
      });
      queryClient.invalidateQueries({
        queryKey: ["task-detail", variables.taskId],
      });
      queryClient.invalidateQueries({
        queryKey: ["tasks", result.sourceProjectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["tasks", result.destinationProjectId],
      });
      // The list view reads relations per project, and moving a task changes
      // which edges are internal to each side. The websocket broadcast skips
      // the window that started the move, so this is the only path that
      // refreshes it for whoever performed it.
      queryClient.invalidateQueries({
        queryKey: ["task-relations", "project", result.sourceProjectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["task-relations", "project", result.destinationProjectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["projects"],
      });
      queryClient.invalidateQueries({
        queryKey: ["activities", variables.taskId],
      });
      queryClient.invalidateQueries({
        queryKey: ["notifications"],
      });
      queryClient.invalidateQueries({
        queryKey: ["matriz-proyecto"],
      });
      queryClient.invalidateQueries({
        queryKey: ["ordenes"],
      });
      queryClient.invalidateQueries({
        queryKey: ["executive-summary"],
      });
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t("tasks:move.error"),
      );
    },
  });
}
