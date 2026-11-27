import { useTranslation } from "react-i18next";
import { ConfidentialityBadge } from "@/components/confidentiality/confidentiality-badge";
import { CardFieldList } from "@/components/custom-fields/card-field-list";
import { useTaskCardFields } from "@/components/custom-fields/use-task-card-fields";
import { UnidadChips } from "@/components/grandes-unidades/unidad-chips";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import {
  getTaskResponsableDisplay,
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import TaskPriorityPopover from "@/components/task/task-priority-popover";
import { TaskPullRequests } from "@/components/task/task-pull-requests";
import { TaskRecurrenceBadge } from "@/components/task/task-recurrence-badge";
import { AssigneeButton } from "@/components/task-chips/assignee-button";
import { ChecklistChip } from "@/components/task-chips/checklist-chip";
import { DueDateChip } from "@/components/task-chips/due-date-chip";
import { LabelChips } from "@/components/task-chips/label-chips";
import { stopCardEvents } from "@/components/task-chips/stop-card-events";
import { SubtasksChip } from "@/components/task-chips/subtasks-chip";
import { useUnassignTask } from "@/hooks/mutations/task/use-unassign-task";
import { useCanAltaPorCedula } from "@/hooks/use-alta-usuarios-access";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { getPriorityLabel } from "@/lib/i18n/domain";
import { getPriorityIcon } from "@/lib/priority";
import { useUserPreferencesStore } from "@/store/user-preferences";
import type Task from "@/types/task";

const inlineMetaClass =
  "h-5 gap-1 border-transparent bg-transparent px-1 font-normal text-muted-foreground hover:border-transparent hover:text-foreground data-popup-open:border-transparent";

const rowButtonClass =
  "flex shrink-0 cursor-pointer items-center rounded-md outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/25 data-popup-open:bg-accent";

type TaskRowBodyProps = {
  task: Task;
  projectSlug: string | undefined;
  workspaceId: string;
  isCompleted: boolean;
  assigneeName: string | null | undefined;
  assigneeImage: string | null | undefined;
  showPullRequests?: boolean;
};

export function TaskRowBody({
  task,
  projectSlug,
  workspaceId,
  isCompleted,
  assigneeName,
  assigneeImage,
  showPullRequests = true,
}: TaskRowBodyProps) {
  const { t } = useTranslation();
  const {
    showAssignees,
    showPriority,
    showDueDates,
    showLabels,
    showTaskNumbers,
    showTaskItemCounts,
  } = useUserPreferencesStore();
  const cardFields = useTaskCardFields(task.projectId, task.id);
  const { unassignTask, isUnassigning } = useUnassignTask();
  const { canAssignTasks, canUpdateTasks } = useWorkspacePermission();
  const canAltaPorCedula = useCanAltaPorCedula();
  const canAssignResponsable = canAssignTasks();
  const canEditResponsableContact = canUpdateTasks() || canAssignResponsable;
  const priorityLabel = `${t("tasks:priority.label")}: ${getPriorityLabel(task.priority ?? "")}`;

  return (
    <>
      {showPriority && (
        <TaskPriorityPopover task={task}>
          <button
            type="button"
            aria-label={priorityLabel}
            title={priorityLabel}
            className={cn(
              rowButtonClass,
              "order-1 size-11 justify-center sm:order-none xl:size-5.5 [&_svg]:size-3.5",
            )}
            {...stopCardEvents}
          >
            {getPriorityIcon(task.priority ?? "")}
          </button>
        </TaskPriorityPopover>
      )}
      {showTaskNumbers && (
        <span className="order-3 w-auto shrink-0 truncate font-mono text-muted-foreground text-xs sm:order-none sm:w-13">
          {projectSlug}-{task.number}
        </span>
      )}

      <div className="order-2 flex min-w-0 flex-1 basis-[calc(100%-3.5rem)] items-center gap-2 sm:order-none sm:basis-auto">
        {(task.orderFolio || task.isOrder) && (
          <span className="inline-flex shrink-0 items-center rounded-sm border border-[#4B5D3A]/35 bg-[#4B5D3A]/10 px-1.5 py-0.5 font-mono font-medium text-[10px] leading-none text-[#3f5122] dark:border-[#7fa646]/40 dark:bg-[#7fa646]/15 dark:text-[#b4d67c]">
            {task.orderFolio ?? "ORDEN"}
          </span>
        )}
        {(task.confidentialityLevel === "reservada" ||
          task.confidentialityLevel === "confidencial") && (
          <ConfidentialityBadge level={task.confidentialityLevel} size="sm" />
        )}
        <span className="min-w-0 flex-1 truncate text-foreground text-sm">
          {task.title}
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <SubtasksChip
            task={task}
            workspaceId={workspaceId}
            className={inlineMetaClass}
          />
          {showTaskItemCounts && (
            <ChecklistChip task={task} className={inlineMetaClass} />
          )}
          <TaskRecurrenceBadge task={task} />
          {showPullRequests && (
            <TaskPullRequests
              externalLinks={task.externalLinks}
              className={cn(inlineMetaClass, "rounded-md")}
            />
          )}
        </div>
      </div>

      <div className="order-4 flex shrink-0 items-center justify-end gap-1 sm:order-none">
        <UnidadChips
          unidades={task.unidades}
          max={3}
          className="hidden shrink-0 sm:flex"
        />
        <CardFieldList fields={cardFields} max={3} />
        {showLabels && (
          <LabelChips task={task} workspaceId={workspaceId} max={2} />
        )}
      </div>

      {showDueDates && (
        <div className="order-5 flex w-auto shrink-0 justify-end sm:order-none sm:w-24">
          <DueDateChip task={task} isCompleted={isCompleted} />
        </div>
      )}

      {showAssignees && (
        <div className="order-6 ml-auto flex shrink-0 items-center gap-1 sm:order-none sm:ml-0">
          {isResponsableAssigned(task) ? (
            <ResponsableTarjeta
              responsable={getTaskResponsableDisplay({
                ...task,
                assigneeName: assigneeName ?? task.assigneeName,
                assigneeImage: assigneeImage ?? task.assigneeImage,
              })}
              workspaceId={workspaceId}
              canEditContact={canEditResponsableContact}
              canInvite={canAltaPorCedula}
              isUnassigning={isUnassigning}
              onUnassign={
                canAssignResponsable ? () => unassignTask(task) : undefined
              }
              triggerClassName="flex max-w-[14rem] items-center gap-1.5 rounded-md px-1.5 py-0.5 hover:bg-muted/70"
            >
              <PersonaFoto
                size="xs"
                userId={task.userId}
                personaId={task.responsablePersonaId}
                esExterno={isResponsableExterno(task)}
                name={assigneeName ?? task.assigneeName}
                fotoUrl={task.assigneeFotoUrl}
                image={assigneeImage ?? task.assigneeImage}
                cedula={task.assigneeCedula}
              />
              <PersonaNombre
                grado={task.assigneeGrado}
                apellidos={task.assigneeApellidos}
                nombres={task.assigneeNombres}
                nombreCompleto={assigneeName ?? task.assigneeName}
                cedula={task.assigneeCedula}
                tieneCedula={Boolean(
                  task.assigneeCedula ||
                  task.assigneeGrado ||
                  task.assigneeApellidos ||
                  task.assigneeNombres ||
                  task.responsablePersonaId,
                )}
                className="text-xs text-foreground/85"
              />
            </ResponsableTarjeta>
          ) : (
            <AssigneeButton
              task={task}
              workspaceId={workspaceId}
              name={assigneeName}
              image={assigneeImage}
              avatarClassName="size-5.5 text-[9px]"
            />
          )}
        </div>
      )}
    </>
  );
}
