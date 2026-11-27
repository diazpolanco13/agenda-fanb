import type { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { GitBranch, Link2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import useGetTask from "@/hooks/queries/task/use-get-task";
import { MoveTaskDialog } from "../move-task-dialog";
import { HeaderIconButton } from "./header-icon-button";
import { TaskMoreMenu } from "./task-more-menu";
import { useTaskCopyActions } from "./use-task-copy-actions";

type TaskHeaderActionsProps = {
  taskId: string;
  projectId: string;
  workspaceId: string;
  deleteHandle: AlertDialogPrimitive.Handle<unknown>;
  onMoved?: (result: { destinationProjectId: string; taskId: string }) => void;
};

export function TaskHeaderActions({
  taskId,
  projectId,
  workspaceId,
  deleteHandle,
  onMoved,
}: TaskHeaderActionsProps) {
  const { t } = useTranslation();
  const actions = useTaskCopyActions({ taskId, projectId, workspaceId });
  const { data: task } = useGetTask(taskId);
  const { data: workspaceProjects = [] } = useGetProjects({ workspaceId });
  const [moveOpen, setMoveOpen] = useState(false);

  const canOfferMove =
    Boolean(task) &&
    workspaceProjects.some(
      (project) => project.id !== task?.projectId && !project.archivedAt,
    );

  return (
    <div className="flex items-center gap-1">
      <HeaderIconButton
        label={t("tasks:properties.copyTaskLink")}
        shortcutId="copyTaskUrl"
        onClick={actions.copyLink}
        className="max-sm:hidden"
      >
        <Link2 />
      </HeaderIconButton>
      <HeaderIconButton
        label={t("tasks:properties.copyTaskBranch")}
        shortcutId="copyBranchName"
        onClick={actions.copyBranch}
        className="max-sm:hidden"
      >
        <GitBranch />
      </HeaderIconButton>
      <TaskMoreMenu
        actions={actions}
        deleteHandle={deleteHandle}
        onMoveClick={canOfferMove ? () => setMoveOpen(true) : undefined}
      />
      {task && moveOpen ? (
        <MoveTaskDialog
          open={moveOpen}
          onOpenChange={setMoveOpen}
          task={task}
          workspaceId={workspaceId}
          onMoved={onMoved}
        />
      ) : null}
    </div>
  );
}
