import { ArrowRight, Calendar, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CONFIDENTIALITY_LABELS } from "@/components/confidentiality/confidentiality-badge";
import { propertyChipClass } from "@/components/custom-fields/property-chip-class";
import { ResponsableContactActions } from "@/components/responsables/responsable-contact-actions";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import {
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { Button } from "@/components/ui/button";
import icons from "@/constants/project-icons";
import { useUnassignTask } from "@/hooks/mutations/task/use-unassign-task";
import { cn } from "@/lib/cn";
import { getColumnIcon } from "@/lib/column";
import { formatDateShort } from "@/lib/format";
import { getPriorityLabel } from "@/lib/i18n/domain";
import { getPriorityIcon } from "@/lib/priority";
import { TaskCustomFieldChips } from "../custom-fields/task-custom-field-chips";
import TaskAssigneePopover from "../task-assignee-popover";
import TaskConfidentialityPopover, {
  getConfidentialityIcon,
  normalizeConfidentialityLevel,
} from "../task-confidentiality-popover";
import TaskDueDatePopover from "../task-due-date-popover";
import TaskLabelsPopover from "../task-labels-popover";
import TaskMovePopover from "../task-move-popover";
import TaskPriorityPopover from "../task-priority-popover";
import { TaskRecurrenceBadge } from "../task-recurrence-badge";
import TaskStartDatePopover from "../task-start-date-popover";
import TaskStatusPopover from "../task-status-popover";
import { AssigneeAvatar } from "./assignee-avatar";
import { dueDateTextClass } from "./due-date-text-class";
import { LabelsValue } from "./labels-value";
import { useTaskProperties } from "./use-task-properties";

type PropertyChipsProps = {
  taskId: string;
  projectId: string;
  workspaceId: string;
  className?: string;
};

const chip = cn(
  propertyChipClass,
  "h-auto min-h-11 xl:min-h-8 max-w-full py-1.5 xl:py-1 bg-accent/30 text-foreground [&_svg]:size-3.5 [&_svg]:shrink-0",
);
const dateButton =
  "flex min-h-11 xl:min-h-8 items-center gap-1.5 rounded-[5px] px-2 outline-none transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 data-popup-open:bg-accent";

export function PropertyChips({
  taskId,
  projectId,
  workspaceId,
  className,
}: PropertyChipsProps) {
  const { t } = useTranslation();
  const {
    task,
    project,
    labels,
    status,
    assignee,
    responsable,
    dueStatus,
    canMoveTask,
    canEditResponsableContact,
    canInviteResponsable,
    canAssignResponsable,
  } = useTaskProperties(taskId, projectId, workspaceId);
  const { unassignTask, isUnassigning } = useUnassignTask();

  if (!task) return null;

  const assigned = isResponsableAssigned(task);
  const esExterno = isResponsableExterno(task);

  const ProjectIcon =
    icons[project?.icon as keyof typeof icons] || icons.Layout;
  const projectContent = (
    <>
      <ProjectIcon className="text-muted-foreground" />
      <span className="min-w-0 max-w-56 sm:max-w-72 truncate">
        {project?.name}
      </span>
    </>
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        <TaskStatusPopover task={task}>
          <button type="button" data-task-action="status" className={chip}>
            {getColumnIcon(task.status ?? "", status.isFinal, status.icon)}
            <span className="truncate">{status.label}</span>
          </button>
        </TaskStatusPopover>
        <TaskPriorityPopover task={task}>
          <button type="button" data-task-action="priority" className={chip}>
            {getPriorityIcon(task.priority ?? "")}
            <span className="truncate">
              {getPriorityLabel(task.priority ?? "")}
            </span>
          </button>
        </TaskPriorityPopover>
        <div className="inline-flex max-w-full items-center gap-1">
          <TaskAssigneePopover task={task} workspaceId={workspaceId}>
            <button
              type="button"
              data-task-action="assignee"
              className={cn(chip, "pl-2")}
            >
              <AssigneeAvatar
                userId={task.userId}
                personaId={task.responsablePersonaId}
                esExterno={esExterno}
                cedula={task.assigneeCedula}
                nacionalidad={task.assigneeNacionalidad}
                grado={task.assigneeGrado}
                categoria={task.assigneeCategoria}
                componente={task.assigneeComponente}
                unidad={task.assigneeUnidad}
                cargo={task.assigneeCargo}
                telefono={task.assigneeTelefono}
                correo={task.assigneeCorreo}
                workspaceId={workspaceId}
                name={assignee?.user?.name || task.assigneeName}
                nombres={task.assigneeNombres}
                apellidos={task.assigneeApellidos}
                fotoUrl={task.assigneeFotoUrl}
                image={assignee?.user?.image}
                assigned={assigned}
              />
              {assigned ? (
                <PersonaNombre
                  grado={task.assigneeGrado}
                  apellidos={task.assigneeApellidos}
                  nombres={task.assigneeNombres}
                  nombreCompleto={assignee?.user?.name || task.assigneeName}
                  cedula={task.assigneeCedula}
                  tieneCedula={Boolean(
                    task.assigneeCedula ||
                    task.assigneeGrado ||
                    task.assigneeApellidos ||
                    task.assigneeNombres ||
                    task.responsablePersonaId,
                  )}
                  className="min-w-0 max-w-44 sm:max-w-56"
                />
              ) : (
                <span className="min-w-0 max-w-44 truncate text-muted-foreground sm:max-w-56">
                  {t("tasks:popover.assignee.unassigned")}
                </span>
              )}
              {assigned ? (
                <ResponsableTypeBadge
                  esExterno={esExterno}
                  compact
                  className="text-[10px]"
                />
              ) : null}
            </button>
          </TaskAssigneePopover>
          {assigned && canAssignResponsable ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t("tasks:assignee.remove", {
                defaultValue: "Quitar responsable",
              })}
              title={t("tasks:assignee.remove", {
                defaultValue: "Quitar responsable",
              })}
              disabled={isUnassigning}
              onClick={() => void unassignTask(task)}
              className="size-11 shrink-0 rounded-[5px] border border-border/60 bg-accent/30 text-muted-foreground hover:bg-destructive/10 hover:text-destructive xl:size-8"
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
        <div
          className={cn(
            chip,
            "min-h-11 xl:min-h-8 gap-0.5 p-0 hover:bg-accent/30",
          )}
        >
          <TaskStartDatePopover task={task}>
            <button type="button" className={dateButton}>
              <Calendar
                className={cn(
                  task.dueDate
                    ? dueDateTextClass[dueStatus]
                    : "text-muted-foreground",
                )}
              />
              <span className="text-muted-foreground">
                {task.startDate
                  ? formatDateShort(task.startDate)
                  : t("tasks:properties.start")}
              </span>
            </button>
          </TaskStartDatePopover>
          <ArrowRight className="text-muted-foreground/60" />
          <TaskDueDatePopover task={task}>
            <button
              type="button"
              data-task-action="dueDate"
              className={cn(
                dateButton,
                task.dueDate
                  ? dueDateTextClass[dueStatus]
                  : "text-muted-foreground",
              )}
            >
              {task.dueDate
                ? formatDateShort(task.dueDate)
                : t("tasks:dueDate.label")}
              <TaskRecurrenceBadge task={task} asText />
            </button>
          </TaskDueDatePopover>
        </div>
        <TaskLabelsPopover task={task} workspaceId={workspaceId}>
          <button
            type="button"
            data-task-action="labels"
            className={cn(chip, "min-h-11 xl:min-h-8 h-auto py-1.5")}
          >
            <LabelsValue labels={labels} />
          </button>
        </TaskLabelsPopover>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {canMoveTask ? (
          <TaskMovePopover task={task} workspaceId={workspaceId}>
            <button type="button" data-task-action="move" className={chip}>
              {projectContent}
            </button>
          </TaskMovePopover>
        ) : (
          <span className={cn(chip, "hover:bg-accent/30")}>
            {projectContent}
          </span>
        )}
        <TaskConfidentialityPopover task={task}>
          <button
            type="button"
            data-task-action="confidentiality"
            className={chip}
          >
            {getConfidentialityIcon(
              normalizeConfidentialityLevel(task.confidentialityLevel),
            )}
            <span className="truncate">
              {
                CONFIDENTIALITY_LABELS[
                  normalizeConfidentialityLevel(task.confidentialityLevel)
                ]
              }
            </span>
          </button>
        </TaskConfidentialityPopover>
        <TaskCustomFieldChips
          taskId={taskId}
          projectId={projectId}
          className="min-h-11 xl:min-h-8 h-auto"
        />
      </div>
      {responsable ? (
        <ResponsableContactActions
          personaId={responsable.personaId}
          workspaceId={workspaceId}
          esExterno={responsable.esExterno}
          name={responsable.name}
          cedula={responsable.cedula}
          telefono={responsable.telefono}
          correo={responsable.correo}
          canEditContact={canEditResponsableContact}
          canInvite={canInviteResponsable}
          isUnassigning={isUnassigning}
          onUnassign={
            canAssignResponsable ? () => unassignTask(task) : undefined
          }
          className="pt-0.5"
        />
      ) : null}
    </div>
  );
}
