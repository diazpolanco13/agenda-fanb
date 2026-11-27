import { getTaskResponsableDisplay } from "@/components/responsables/responsable-utils";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import useGetLabelsByTask from "@/hooks/queries/label/use-get-labels-by-task";
import useGetProject from "@/hooks/queries/project/use-get-project";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import useGetTask from "@/hooks/queries/task/use-get-task";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import { useCanAltaPorCedula } from "@/hooks/use-alta-usuarios-access";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getDueDateStatus, isTaskCompleted } from "@/lib/due-date-status";
import { getStatusDisplayLabel } from "@/lib/i18n/domain";

export function useTaskProperties(
  taskId: string,
  projectId: string,
  workspaceId: string,
) {
  const { data: task } = useGetTask(taskId);
  const { data: project } = useGetProject({ id: projectId, workspaceId });
  const { data: columns = [] } = useGetColumns(projectId);
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(workspaceId);
  const { data: labels = [] } = useGetLabelsByTask(taskId);
  const { data: workspaceProjects = [] } = useGetProjects({ workspaceId });
  const { canUpdateTasks, canAssignTasks } = useWorkspacePermission();
  const canAltaPorCedula = useCanAltaPorCedula();

  const statusColumn = columns.find(
    (column) => column.slug === task?.status || column.id === task?.status,
  );

  const assignee = task?.userId
    ? workspaceUsers?.members?.find((member) => member.userId === task.userId)
    : undefined;

  return {
    task,
    project,
    labels,
    status: {
      label: getStatusDisplayLabel(task?.status ?? "", statusColumn?.name),
      isFinal: statusColumn?.isFinal ?? false,
      icon: statusColumn?.icon,
    },
    assignee,
    responsable: getTaskResponsableDisplay(task, assignee),
    dueStatus: getDueDateStatus(
      task?.dueDate ?? null,
      isTaskCompleted(task?.status ?? "", columns),
    ),
    canMoveTask:
      Boolean(task) &&
      workspaceProjects.some((project) => project.id !== task?.projectId),
    canEditResponsableContact: canUpdateTasks() || canAssignTasks(),
    canInviteResponsable: canAltaPorCedula,
    canAssignResponsable: canAssignTasks(),
  };
}
