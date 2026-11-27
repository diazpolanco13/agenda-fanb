import { useQueryClient } from "@tanstack/react-query";
import { UserMinus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OptionMenu } from "@/components/common/option-menu/option-menu";
import { isResponsableAssigned } from "@/components/responsables/responsable-utils";
import { SigefanbPersonSearch } from "@/components/sigefanb/sigefanb-person-search";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { upsertPersonaSigefanb } from "@/fetchers/personas";
import type { SigefanbPersonalItem } from "@/fetchers/sigefanb";
import { useUnassignTask } from "@/hooks/mutations/task/use-unassign-task";
import { useUpdateTaskAssignee } from "@/hooks/mutations/task/use-update-task-assignee";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";
import { assigneeMenuOptions } from "./menus/assignee-menu-options";

type TaskAssigneePopoverProps = {
  task: Task;
  workspaceId: string;
  children: React.ReactNode;
};

function TaskAssigneePopoverContent({
  task,
  workspaceId,
  onClose,
}: {
  task: Task;
  workspaceId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"members" | "sigefanb">("members");
  const [isProvisioning, setIsProvisioning] = useState(false);
  const { mutateAsync: updateTaskAssignee } = useUpdateTaskAssignee();
  const { unassignTask, isUnassigning } = useUnassignTask();
  const { data: members = [] } = useGetProjectMembers({
    workspaceId,
    projectId: task.projectId,
  });

  const assigned = isResponsableAssigned(task);

  const changeAssignee = async (userId: string) => {
    onClose();
    if (!userId) {
      await unassignTask(task);
      return;
    }
    try {
      await updateTaskAssignee({
        ...task,
        userId,
        responsablePersonaId: null,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.assignee.updateError"),
      );
    }
  };

  const handleSelectSigefanb = async (item: SigefanbPersonalItem) => {
    if (isProvisioning) return;
    setIsProvisioning(true);
    try {
      const result = await upsertPersonaSigefanb({
        ...(item.personaToken
          ? { personaToken: item.personaToken }
          : { cedula: item.cedula }),
        workspaceId,
        ...(item.telefono ? { telefono: item.telefono } : {}),
        ...(item.correo ? { correo: item.correo } : {}),
      });
      if (result.tipo === "usuario" && result.userId) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ["workspace-users", workspaceId],
          }),
          queryClient.invalidateQueries({
            queryKey: ["active-workspace-users", workspaceId],
          }),
          queryClient.invalidateQueries({
            queryKey: ["projects", workspaceId],
          }),
        ]);
      }
      await updateTaskAssignee({
        ...task,
        userId: result.userId ?? null,
        responsablePersonaId: result.persona.id,
      });
      onClose();
      toast.success(
        `Responsable asignado: ${result.persona.grado ? `${result.persona.grado} ` : ""}${result.persona.nombreCompleto}`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.assignee.updateError"),
      );
    } finally {
      setIsProvisioning(false);
    }
  };

  const currentMemberSelection = task.userId
    ? task.userId
    : task.responsablePersonaId
      ? undefined
      : null;

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => setActiveTab(value as "members" | "sigefanb")}
      className="gap-0"
    >
      <div className="border-border/80 border-b px-2 pt-2 pb-1.5">
        <TabsList className="w-full">
          <TabsTrigger
            value="members"
            className="min-h-10 xl:min-h-7.5 text-xs"
          >
            Miembros
          </TabsTrigger>
          <TabsTrigger
            value="sigefanb"
            className="min-h-10 xl:min-h-7.5 text-xs"
          >
            Buscar en SIGEFANB
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="members">
        <OptionMenu
          label={t("tasks:assignee.label")}
          placeholder={t("tasks:bulk.assigneePlaceholder")}
          options={assigneeMenuOptions(
            members,
            currentMemberSelection,
            assigned
              ? t("tasks:assignee.remove", {
                  defaultValue: "Quitar responsable",
                })
              : t("tasks:popover.assignee.unassigned"),
          )}
          onSelect={changeAssignee}
        />
      </TabsContent>
      <TabsContent value="sigefanb">
        <SigefanbPersonSearch
          onSelect={handleSelectSigefanb}
          disabled={isProvisioning}
        />
        {assigned ? (
          <div className="border-border/80 border-t p-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isUnassigning || isProvisioning}
              onClick={() => void changeAssignee("")}
              className="min-h-10 xl:min-h-8 w-full justify-start gap-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <UserMinus className="size-3.5" aria-hidden="true" />
              <span>
                {t("tasks:assignee.remove", {
                  defaultValue: "Quitar responsable",
                })}
              </span>
            </Button>
          </div>
        ) : null}
      </TabsContent>
    </Tabs>
  );
}

export default function TaskAssigneePopover({
  task,
  workspaceId,
  children,
}: TaskAssigneePopoverProps) {
  const [open, setOpen] = useState(false);
  const { canAssignTasks } = useWorkspacePermission();

  if (!canAssignTasks()) return <>{children}</>;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        className="w-[min(24rem,calc(100vw-2rem))] p-0"
        align="start"
      >
        {open ? (
          <TaskAssigneePopoverContent
            task={task}
            workspaceId={workspaceId}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
