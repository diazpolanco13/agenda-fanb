/**
 * Configuración central para invitaciones por correo electrónico en AGENDA.
 *
 * Regla de negocio: el alta de personas en AGENDA se realiza únicamente por
 * cédula (Administración › Usuarios › Crear usuario) y solo por administradores
 * de instancia. Por defecto las invitaciones por correo están deshabilitadas.
 *
 * Para reactivarlas en una instancia específica:
 * - Establecer `AGENDA_INVITACIONES_POR_CORREO=true` en `.env`, o
 * - Cambiar `DEFAULT_INVITACIONES_POR_CORREO` a `true` en este módulo.
 */
export const DEFAULT_INVITACIONES_POR_CORREO = false;

type Env = Record<string, string | undefined>;

export function isEmailInvitationsEnabled(env: Env = process.env): boolean {
  const raw = env.AGENDA_INVITACIONES_POR_CORREO?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return DEFAULT_INVITACIONES_POR_CORREO;
}
