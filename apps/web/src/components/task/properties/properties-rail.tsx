import { Calendar, CalendarDays, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CONFIDENTIALITY_LABELS } from "@/components/confidentiality/confidentiality-badge";
import { ResponsableCard } from "@/components/responsables/responsable-card";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import {
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { Button } from "@/components/ui/button";
import icons from "@/constants/project-icons";
import { useUnassignTask } from "@/hooks/mutations/task/use-unassign-task";
import { getColumnIcon } from "@/lib/column";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format";
import { getPriorityLabel } from "@/lib/i18n/domain";
import { getPriorityIcon } from "@/lib/priority";
import { TaskCustomFieldRows } from "../custom-fields/task-custom-field-rows";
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
import { PropertyRow } from "./property-row";
import { PropertyValue } from "./property-value";
import { useTaskProperties } from "./use-task-properties";

type PropertiesRailProps = {
  taskId: string;
  projectId: string;
  workspaceId: string;
  className?: string;
};

export function PropertiesRail({
  taskId,
  projectId,
  workspaceId,
  className,
}: PropertiesRailProps) {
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
  const projectValue = (
    <>
      <ProjectIcon className="text-muted-foreground" />
      <span className="truncate">{project?.name}</span>
    </>
  );

  return (
    <aside
      aria-label={t("tasks:properties.title")}
      className={cn("flex flex-col gap-4 px-3 pt-4 pb-6", className)}
    >
      <div className="flex flex-col gap-0.5">
        <PropertyRow label={t("tasks:status.label")}>
          <TaskStatusPopover task={task}>
            <PropertyValue data-task-action="status" shortcutId="changeStatus">
              {getColumnIcon(task.status ?? "", status.isFinal, status.icon)}
              <span className="truncate">{status.label}</span>
            </PropertyValue>
          </TaskStatusPopover>
        </PropertyRow>

        <PropertyRow label={t("tasks:priority.label")}>
          <TaskPriorityPopover task={task}>
            <PropertyValue
              data-task-action="priority"
              shortcutId="changePriority"
            >
              {getPriorityIcon(task.priority ?? "")}
              <span className="truncate">
                {getPriorityLabel(task.priority ?? "")}
              </span>
            </PropertyValue>
          </TaskPriorityPopover>
        </PropertyRow>

        <PropertyRow label={t("tasks:assignee.label")}>
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <TaskAssigneePopover task={task} workspaceId={workspaceId}>
              <PropertyValue
                data-task-action="assignee"
                shortcutId="assignTask"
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
                    className="min-w-0 flex-1"
                  />
                ) : (
                  <span className="truncate text-muted-foreground">
                    {t("tasks:popover.assignee.unassigned")}
                  </span>
                )}
                {assigned && esExterno ? (
                  <ResponsableTypeBadge
                    esExterno
                    compact
                    className="ml-auto text-[10px]"
                  />
                ) : null}
              </PropertyValue>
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
                className="size-11 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive xl:size-7"
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </PropertyRow>

        {responsable ? (
          <div className="py-1.5 pl-2">
            <ResponsableCard
              responsable={responsable}
              workspaceId={workspaceId}
              canEditContact={canEditResponsableContact}
              canInvite={canInviteResponsable}
              isUnassigning={isUnassigning}
              onUnassign={
                canAssignResponsable ? () => unassignTask(task) : undefined
              }
              compact
            />
          </div>
        ) : null}

        <PropertyRow label={t("tasks:properties.labels")} align="start">
          <TaskLabelsPopover task={task} workspaceId={workspaceId}>
            <PropertyValue
              data-task-action="labels"
              shortcutId="changeLabels"
              className="h-auto min-h-11 xl:min-h-8 py-1.5"
            >
              <LabelsValue labels={labels} />
            </PropertyValue>
          </TaskLabelsPopover>
        </PropertyRow>

        <PropertyRow label={t("tasks:properties.dates")} align="start">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <TaskStartDatePopover task={task}>
              <PropertyValue className="flex-none">
                <CalendarDays className="text-muted-foreground" />
                <span
                  className={cn(
                    "truncate",
                    !task.startDate && "text-muted-foreground",
                  )}
                >
                  {task.startDate
                    ? formatDateShort(task.startDate)
                    : t("tasks:properties.start")}
                </span>
              </PropertyValue>
            </TaskStartDatePopover>
            <TaskDueDatePopover task={task}>
              <PropertyValue
                data-task-action="dueDate"
                className={cn("flex-none", dueDateTextClass[dueStatus])}
              >
                <Calendar
                  className={cn(!task.dueDate && "text-muted-foreground")}
                />
                <span
                  className={cn(
                    "truncate",
                    !task.dueDate && "text-muted-foreground",
                  )}
                >
                  {task.dueDate
                    ? formatDateShort(task.dueDate)
                    : t("tasks:dueDate.label")}
                </span>
                <TaskRecurrenceBadge task={task} asText />
              </PropertyValue>
            </TaskDueDatePopover>
          </div>
        </PropertyRow>

        <PropertyRow label={t("tasks:properties.project")}>
          {canMoveTask ? (
            <TaskMovePopover task={task} workspaceId={workspaceId}>
              <PropertyValue data-task-action="move" shortcutId="moveToProject">
                {projectValue}
              </PropertyValue>
            </TaskMovePopover>
          ) : (
            <div className="flex min-h-11 xl:min-h-8 min-w-0 items-center gap-2 px-2 font-medium text-[13px] text-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
              {projectValue}
            </div>
          )}
        </PropertyRow>

        <PropertyRow label="Confidencialidad">
          <TaskConfidentialityPopover task={task}>
            <PropertyValue data-task-action="confidentiality">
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
            </PropertyValue>
          </TaskConfidentialityPopover>
        </PropertyRow>
      </div>

      <TaskCustomFieldRows taskId={taskId} projectId={projectId} />
    </aside>
  );
}
