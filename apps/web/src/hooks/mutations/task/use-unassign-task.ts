import { useTranslation } from "react-i18next";
import { useUpdateTaskAssignee } from "@/hooks/mutations/task/use-update-task-assignee";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";

/**
 * Mutación reutilizable para quitar el responsable de una tarea u orden
 * (limpia tanto `userId` como `responsablePersonaId` para internos y externos).
 */
export function useUnassignTask() {
  const { t } = useTranslation();
  const { mutateAsync: updateTaskAssignee, isPending } =
    useUpdateTaskAssignee();

  const unassignTask = async (
    task: Pick<Task, "id" | "projectId">,
  ): Promise<boolean> => {
    try {
      await updateTaskAssignee({
        id: task.id,
        projectId: task.projectId,
        userId: null,
        responsablePersonaId: null,
      });
      toast.success(
        t("tasks:assignee.unassignSuccess", {
          defaultValue: "Responsable quitado",
        }),
      );
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.assignee.updateError"),
      );
      return false;
    }
  };

  return { unassignTask, isUnassigning: isPending };
}
