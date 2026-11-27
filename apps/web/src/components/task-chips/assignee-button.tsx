import { useTranslation } from "react-i18next";
import {
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import TaskAssigneePopover from "@/components/task/task-assignee-popover";
import { AssigneeAvatar } from "@/components/task/properties/assignee-avatar";
import type Task from "@/types/task";
import { stopCardEvents } from "./stop-card-events";

type AssigneeButtonProps = {
  task: Task;
  workspaceId: string;
  name: string | null | undefined;
  image: string | null | undefined;
  cedula?: string | null;
  grado?: string | null;
  componente?: string | null;
  unidad?: string | null;
  avatarClassName?: string;
  avatarFallbackClassName?: string;
};

export function AssigneeButton({
  task,
  workspaceId,
  name,
  image,
  cedula,
  grado,
  componente,
  unidad,
  avatarClassName,
  avatarFallbackClassName,
}: AssigneeButtonProps) {
  const { t } = useTranslation();
  const assigned = isResponsableAssigned(task);
  const esExterno = isResponsableExterno(task);
  const label = assigned
    ? name || t("tasks:assignee.label")
    : t("tasks:assignee.unassigned");

  return (
    <TaskAssigneePopover task={task} workspaceId={workspaceId}>
      <button
        type="button"
        data-task-action="assignee"
        aria-label={label}
        title={label}
        className="group/assignee relative inline-flex size-11 -my-2.5 -mr-2.5 shrink-0 cursor-pointer items-center justify-center rounded-md outline-none xl:size-auto xl:m-0"
        {...stopCardEvents}
      >
        <span className="relative flex rounded-[5px] ring-offset-1 ring-offset-board-card transition-shadow before:absolute before:-inset-1 group-hover/assignee:ring-2 group-hover/assignee:ring-chip-border-hover group-focus-visible/assignee:ring-[3px] group-focus-visible/assignee:ring-board-card-ring group-data-popup-open/assignee:ring-2 group-data-popup-open/assignee:ring-chip-border-open">
          <AssigneeAvatar
            userId={task.userId}
            personaId={task.responsablePersonaId}
            esExterno={esExterno}
            name={name}
            nombres={task.assigneeNombres}
            apellidos={task.assigneeApellidos}
            fotoUrl={task.assigneeFotoUrl}
            image={image ?? task.assigneeImage}
            cedula={cedula ?? task.assigneeCedula}
            nacionalidad={task.assigneeNacionalidad}
            grado={grado ?? task.assigneeGrado}
            categoria={task.assigneeCategoria}
            componente={componente ?? task.assigneeComponente}
            unidad={unidad ?? task.assigneeUnidad}
            cargo={task.assigneeCargo}
            telefono={task.assigneeTelefono}
            correo={task.assigneeCorreo}
            workspaceId={workspaceId}
            showHoverCard={false}
            assigned={assigned}
            className={avatarClassName}
            fallbackClassName={avatarFallbackClassName}
          />
        </span>
      </button>
    </TaskAssigneePopover>
  );
}
