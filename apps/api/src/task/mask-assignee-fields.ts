import { buildOpaqueFotoUrl } from "../sigefanb/foto-token";
import { maskCedula } from "../sigefanb/military-assets";

export type TaskAssigneeRawFields = {
  userId: string | null;
  responsablePersonaId: string | null;
  assigneeCedula: string | null;
  assigneeNacionalidad: string | null;
};

/**
 * Enmascara la cédula del responsable y genera una URL opaca de fotografía para respuestas de tareas.
 */
export function maskTaskAssigneeFields(
  row: TaskAssigneeRawFields,
  publicOnly = false,
): {
  assigneeCedula: string | null;
  assigneeCedulaEnmascarada: string | null;
  assigneeFotoUrl: string | null;
} {
  if (publicOnly) {
    return {
      assigneeCedula: null,
      assigneeCedulaEnmascarada: null,
      assigneeFotoUrl: null,
    };
  }

  const masked = row.assigneeCedula
    ? maskCedula(row.assigneeCedula, row.assigneeNacionalidad)
    : null;

  const assigneeFotoUrl = buildOpaqueFotoUrl({
    userId: row.userId,
    personaId: row.responsablePersonaId,
    cedula: row.assigneeCedula,
    fallbackImage: null,
  });

  return {
    assigneeCedula: masked,
    assigneeCedulaEnmascarada: masked,
    assigneeFotoUrl,
  };
}
