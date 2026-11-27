import type { getAdminUsers } from "./get-admin-users";

export const ADMIN_USERS_PAGE_SIZE = 20;
export const ADMIN_USERS_SEARCH_MAX_LENGTH = 200;

export type AdminUsersResult = Awaited<ReturnType<typeof getAdminUsers>>;

export type AdminUser = AdminUsersResult["users"][number];

export type UpdateAdminUserRequest = {
  userId: string;
  name?: string;
  email?: string;
  role?: string;
  telefono?: string | null;
  correoContacto?: string | null;
};

export type ToggleAdminUserStatusRequest = {
  userId: string;
  deactivate: boolean;
};

export type AdminUserComponenteFilter =
  | "EJB"
  | "ARB"
  | "AMB"
  | "GNB"
  | "MIL"
  | "sin_vinculo";

export type AdminUserFilters = {
  status?: "active" | "deactivated";
  role?: string;
  emailVerified?: "true" | "false";
  componente?: AdminUserComponenteFilter;
  grado?: string;
};

export type CreateAdminUserRequest = {
  name?: string;
  email?: string;
  role?: string;
  desdeSigefanb?: boolean;
  cedula?: string;
  nacionalidad?: string;
  grado?: string;
  categoria?: string;
  componente?: string;
  unidad?: string;
  cargo?: string;
  telefono?: string | null;
  correo?: string | null;
  generarContrasenaTemporal?: boolean;
  workspaceId?: string;
  workspaces?: Array<{ workspaceId: string; role: string }>;
};

export type SyncAdminUsersSigefanbResult = {
  degraded: boolean;
  updatedProfiles: number;
  updatedPersonas: number;
  notFound: number;
  syncedAt: string;
};

export type SetAdminUserAvatarRequest = {
  userId: string;
  contentType: string;
  data: string;
};

export type LinkAdminUserSigefanbRequest = {
  userId: string;
  nacionalidad?: "V" | "E";
  cedula?: string;
  personaToken?: string;
  reemplazar?: boolean;
};
