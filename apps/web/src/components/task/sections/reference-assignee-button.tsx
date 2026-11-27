import { useTranslation } from "react-i18next";
import {
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import type Task from "@/types/task";
import { AssigneeAvatar } from "../properties/assignee-avatar";
import SubtaskAssigneePopover from "../subtask-assignee-popover";

type ReferenceAssigneeButtonProps = {
  tasks: Task[];
  workspaceId: string;
  name: string | null | undefined;
  image: string | null | undefined;
};

export function ReferenceAssigneeButton({
  tasks,
  workspaceId,
  name,
  image,
}: ReferenceAssigneeButtonProps) {
  const { t } = useTranslation();
  const firstTask = tasks[0];
  const assigned = isResponsableAssigned(firstTask);
  const esExterno = isResponsableExterno(firstTask);

  return (
    <SubtaskAssigneePopover tasks={tasks} workspaceId={workspaceId}>
      <button
        type="button"
        aria-label={
          assigned && name ? name : t("tasks:popover.assignee.unassigned")
        }
        className="relative flex size-11 xl:size-7 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <AssigneeAvatar
          userId={firstTask?.userId}
          personaId={firstTask?.responsablePersonaId}
          esExterno={esExterno}
          name={name}
          nombres={firstTask?.assigneeNombres}
          apellidos={firstTask?.assigneeApellidos}
          fotoUrl={firstTask?.assigneeFotoUrl}
          image={image ?? firstTask?.assigneeImage}
          cedula={firstTask?.assigneeCedula}
          nacionalidad={firstTask?.assigneeNacionalidad}
          grado={firstTask?.assigneeGrado}
          categoria={firstTask?.assigneeCategoria}
          componente={firstTask?.assigneeComponente}
          unidad={firstTask?.assigneeUnidad}
          assigned={assigned}
        />
      </button>
    </SubtaskAssigneePopover>
  );
}
