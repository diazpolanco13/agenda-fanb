import { useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  CircleDot,
  Clock,
  Copy,
  FolderInput,
  LinkIcon,
  Trash2,
  UserRound,
} from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import {
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import { useDuplicateTask } from "@/hooks/mutations/task/use-duplicate-task";
import { useUnassignTask } from "@/hooks/mutations/task/use-unassign-task";
import { useUpdateTask } from "@/hooks/mutations/task/use-update-task";
import { useUpdateTaskAssignee } from "@/hooks/mutations/task/use-update-task-assignee";
import { useUpdateTaskDescription } from "@/hooks/mutations/task/use-update-task-description";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { useUpdateTaskPriority } from "@/hooks/mutations/task/use-update-task-status-priority";
import { useUpdateTaskTitle } from "@/hooks/mutations/task/use-update-task-title";
import type getProjects from "@/fetchers/project/get-projects";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getColumnIcon } from "@/lib/column";
import { generateLink } from "@/lib/generate-link";
import { getPriorityLabel } from "@/lib/i18n/domain";
import { getPriorityIcon } from "@/lib/priority";
import { getTaskPath } from "@/lib/task-link";
import { toast } from "@/lib/toast";
import useProjectStore from "@/store/project";
import type Task from "@/types/task";
import { PriorityGlyph } from "@/components/task-chips/priority-glyph";
import { isResponsableAssigned } from "@/components/responsables/responsable-utils";
import { DueDateSubmenu } from "./due-date-submenu";

type TaskCardContext = {
  worskpaceId: string;
  workspaceSlug?: string | null;
  projectId: string;
};

type TaskCardContextMenuContentProps = {
  task: Task;
  taskCardContext: TaskCardContext;
  onDeleteClick: () => void;
  onMoveClick?: () => void;
};

export default function TaskCardContextMenuContent({
  task,
  taskCardContext,
  onDeleteClick,
  onMoveClick,
}: TaskCardContextMenuContentProps) {
  const { t } = useTranslation();
  const { project } = useProjectStore();
  const queryClient = useQueryClient();
  const { data: columnsData = [] } = useGetColumns(taskCardContext.projectId);
  const columns =
    project?.columns && project.columns.length > 0
      ? project.columns.map((col) => ({
          slug: col.id,
          name: col.name,
          icon: col.icon,
          isFinal: col.isFinal,
        }))
      : columnsData.map((col) => ({
          slug: col.slug,
          name: col.name,
          icon: col.icon,
          isFinal: col.isFinal,
        }));
  const { data: projectMembers } = useGetProjectMembers({
    workspaceId: taskCardContext.worskpaceId,
    projectId: taskCardContext.projectId,
  });
  const { mutateAsync: updateTask } = useUpdateTask();
  const { mutateAsync: updateTaskPriority } = useUpdateTaskPriority();
  const { mutateAsync: updateTaskStatus } = useUpdateTaskStatus();
  const { mutateAsync: updateTaskAssignee } = useUpdateTaskAssignee();
  const { unassignTask } = useUnassignTask();
  const { mutateAsync: updateTaskTitle } = useUpdateTaskTitle();
  const { mutateAsync: updateTaskDescription } = useUpdateTaskDescription();
  const { mutate: duplicateTask } = useDuplicateTask();
  const { canCreateTasks, canUpdateTasks, canDeleteTasks, canAssignTasks } =
    useWorkspacePermission();
  const canCreate = canCreateTasks();
  const canEdit = canUpdateTasks();
  const canDelete = canDeleteTasks();
  const canAssign = canAssignTasks();

  const usersOptions = useMemo(() => {
    return projectMembers?.map((member) => ({
      label: member.name || member.email,
      value: member.id,
      fotoUrl: member.fotoUrl ?? null,
      image: member.image ?? "",
      name: member.name,
      cedula: member.cedula ?? null,
      grado: member.grado ?? null,
      componente: member.componente ?? null,
      unidad: member.unidad ?? null,
    }));
  }, [projectMembers]);

  const handleCopyTaskLink = () => {
    const path = getTaskPath({
      workspaceId: taskCardContext.worskpaceId,
      workspace: {
        id: taskCardContext.worskpaceId,
        slug: taskCardContext.workspaceSlug,
      },
      projectId: taskCardContext.projectId,
      workspaceProjects: queryClient.getQueryData<
        Awaited<ReturnType<typeof getProjects>>
      >(["projects", taskCardContext.worskpaceId]),
      taskId: task.id,
      taskNumber: task.number,
      title: task.title,
    });
    const taskLink = generateLink(path);

    navigator.clipboard.writeText(taskLink);
    toast.success(t("tasks:contextMenu.copyLinkSuccess"), { icon: LinkIcon });
  };

  const handleDuplicateTask = () => {
    duplicateTask({
      taskId: task.id,
      title: t("tasks:duplicate.titleSuffix", { title: task.title }),
    });
  };

  const handleChange = async (field: keyof Task, value: string | Date) => {
    try {
      switch (field) {
        case "priority":
          await updateTaskPriority({ ...task, priority: value as string });
          break;
        case "status":
          await updateTaskStatus({ ...task, status: value as string });
          break;
        case "userId":
          if (!value) {
            await unassignTask(task);
          } else {
            await updateTaskAssignee({
              ...task,
              userId: value as string,
              responsablePersonaId: null,
            });
          }
          break;
        case "title":
          await updateTaskTitle({ ...task, title: value as string });
          break;
        case "description":
          await updateTaskDescription({
            ...task,
            description: value as string,
          });
          break;
        default:
          await updateTask({
            ...task,
            [field]: value,
          });
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("tasks:update.error"),
      );
    }
  };

  return (
    <ContextMenuContent className="w-46">
      <ContextMenuItem className="[&>svg]:mx-0" onClick={handleCopyTaskLink}>
        <LinkIcon className="size-3.5 text-muted-foreground" />
        <span>{t("tasks:contextMenu.copyLink")}</span>
      </ContextMenuItem>

      {(canEdit || canAssign) && <ContextMenuSeparator />}

      {canEdit && (
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <PriorityGlyph priority="high" />
            <span>{t("tasks:priority.label")}</span>
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-48">
            <ContextMenuCheckboxItem
              key="no-priority"
              checked={task.priority === "no-priority"}
              onCheckedChange={() => handleChange("priority", "no-priority")}
              closeOnClick
              className="[&_svg]:text-muted-foreground"
            >
              {getPriorityIcon("no-priority")}
              <span>{getPriorityLabel("no-priority")}</span>
            </ContextMenuCheckboxItem>
            {["low", "medium", "high", "urgent"].map((priority) => (
              <ContextMenuCheckboxItem
                key={priority}
                checked={task.priority === priority}
                onCheckedChange={() => handleChange("priority", priority)}
                closeOnClick
                className="[&_svg]:text-muted-foreground"
              >
                {getPriorityIcon(priority)}
                <span className="capitalize">{getPriorityLabel(priority)}</span>
              </ContextMenuCheckboxItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
      )}

      {canEdit && (
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <CircleDot className="size-3.5 text-muted-foreground" />
            <span>{t("tasks:status.label")}</span>
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-48">
            {columns.map((col) => (
              <ContextMenuCheckboxItem
                key={col.slug}
                checked={task.status === col.slug}
                onCheckedChange={() => handleChange("status", col.slug)}
                closeOnClick
                className="[&_svg]:text-muted-foreground"
              >
                {getColumnIcon(col.slug, col.isFinal, col.icon)}
                <span>{col.name}</span>
              </ContextMenuCheckboxItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
      )}

      {canEdit && <DueDateSubmenu task={task} />}

      {canAssign && (
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <UserRound className="size-3.5 text-muted-foreground" />
            <span>{t("tasks:assignee.label")}</span>
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-48">
            <ContextMenuCheckboxItem
              checked={!isResponsableAssigned(task)}
              onCheckedChange={() => handleChange("userId", "")}
              closeOnClick
            >
              <ResponsableAvatar assigned={false} size="sm" />
              {t("tasks:assignee.unassigned")}
            </ContextMenuCheckboxItem>
            {(usersOptions ?? []).map((user) => (
              <ContextMenuCheckboxItem
                key={user.value}
                checked={Boolean(task.userId && task.userId === user.value)}
                onCheckedChange={() => handleChange("userId", user.value ?? "")}
                closeOnClick
              >
                <ResponsableAvatar
                  size="sm"
                  userId={user.value}
                  name={user.name}
                  fotoUrl={user.fotoUrl}
                  image={user.image}
                  cedula={user.cedula}
                  grado={user.grado}
                  componente={user.componente}
                  unidad={user.unidad}
                />

                {user.label}
              </ContextMenuCheckboxItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
      )}

      {(canCreate || canEdit || canDelete) && (
        <>
          {(canCreate || canEdit) && (
            <>
              <ContextMenuSeparator />

              {canCreate && (
                <ContextMenuItem
                  className="[&>svg]:mx-0"
                  onClick={handleDuplicateTask}
                >
                  <Copy className="size-3.5 text-muted-foreground" />
                  <span>{t("tasks:actions.duplicate")}</span>
                </ContextMenuItem>
              )}

              {canEdit && (
                <>
                  {onMoveClick && (
                    <ContextMenuItem
                      className="[&>svg]:mx-0"
                      onClick={(e) => {
                        e.preventDefault();
                        setTimeout(() => {
                          onMoveClick();
                        }, 0);
                      }}
                    >
                      <FolderInput className="size-3.5 text-muted-foreground" />
                      <span>{t("tasks:move.menuAction")}</span>
                    </ContextMenuItem>
                  )}
                  <ContextMenuItem
                    className="[&>svg]:mx-0"
                    onClick={() => handleChange("status", "archived")}
                  >
                    <Archive className="size-3.5 text-muted-foreground" />
                    <span>{t("tasks:actions.archive")}</span>
                  </ContextMenuItem>
                  {task.status !== "planned" && (
                    <ContextMenuItem
                      className="[&>svg]:mx-0"
                      onClick={() => handleChange("status", "planned")}
                    >
                      <Clock className="size-3.5 text-muted-foreground" />
                      <span>{t("tasks:actions.markAsPlanned")}</span>
                    </ContextMenuItem>
                  )}
                </>
              )}
            </>
          )}

          {canDelete && (
            <>
              <ContextMenuSeparator />

              <ContextMenuItem
                className="text-destructive [&>svg]:mx-0"
                onClick={(e) => {
                  e.preventDefault();
                  setTimeout(() => {
                    onDeleteClick();
                  }, 0);
                }}
              >
                <Trash2 className="size-3.5" />
                <span>{t("tasks:actions.delete")}</span>
              </ContextMenuItem>
            </>
          )}
        </>
      )}
    </ContextMenuContent>
  );
}
