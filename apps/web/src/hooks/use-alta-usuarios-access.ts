import useAdminAccess from "@/hooks/queries/admin/use-admin-access";
import useGetConfig from "@/hooks/queries/config/use-get-config";

/**
 * Valor por defecto en frontend cuando la configuración pública aún no carga.
 * Coincide con `DEFAULT_INVITACIONES_POR_CORREO` en `apps/api/src/config/invitaciones-correo.ts`.
 */
export const DEFAULT_INVITACIONES_POR_CORREO = false;

/**
 * Indica si las invitaciones por correo están habilitadas en la instancia.
 */
export function useInvitacionesPorCorreo(): boolean {
  const { data: config } = useGetConfig();
  return config?.invitacionesPorCorreo ?? DEFAULT_INVITACIONES_POR_CORREO;
}

/**
 * Determina si el usuario autenticado puede dar de alta personas por cédula
 * en Administración › Usuarios (solo administradores de instancia con permiso).
 */
export function useCanAltaPorCedula(): boolean {
  const { can } = useAdminAccess();
  return can("users:read") && can("users:create");
}
