import type { UpdateAdminUserRequest } from "@/fetchers/admin/types";
import type { AdminUser } from "@/hooks/queries/admin/use-admin-users";
import { getPrimaryInstanceRole } from "./get-primary-instance-role";

export type EditUserValues = {
  name: string;
  email: string;
  role: string;
  telefono?: string;
  correoContacto?: string;
};

type EditableUser = Pick<AdminUser, "id" | "name" | "email" | "role"> &
  Partial<Pick<AdminUser, "vinculadoSigefanb" | "telefono" | "correoContacto">>;

export const EMPTY_EDIT_USER_VALUES: EditUserValues = {
  name: "",
  email: "",
  role: "user",
  telefono: "",
  correoContacto: "",
};

export function getEditUserValues(user: EditableUser): EditUserValues {
  return {
    name: user.name,
    email: user.email,
    role: getPrimaryInstanceRole(user.role),
    telefono: user.telefono ?? "",
    correoContacto: user.correoContacto ?? "",
  };
}

export function buildUserUpdate(
  user: EditableUser,
  values: EditUserValues,
  currentUserId: string | undefined,
): UpdateAdminUserRequest | null {
  const roleChanged =
    user.id !== currentUserId &&
    getPrimaryInstanceRole(user.role) !== values.role;

  const initialTelefono = user.telefono?.trim() ?? "";
  const nextTelefono = values.telefono?.trim() ?? "";
  const telefonoChanged =
    values.telefono !== undefined && nextTelefono !== initialTelefono;

  const initialCorreo = user.correoContacto?.trim().toLowerCase() ?? "";
  const nextCorreo = values.correoContacto?.trim().toLowerCase() ?? "";
  const correoChanged =
    values.correoContacto !== undefined && nextCorreo !== initialCorreo;

  if (user.vinculadoSigefanb) {
    if (!roleChanged && !telefonoChanged && !correoChanged) {
      return null;
    }

    return {
      userId: user.id,
      ...(roleChanged ? { role: values.role } : {}),
      ...(telefonoChanged ? { telefono: nextTelefono || null } : {}),
      ...(correoChanged ? { correoContacto: nextCorreo || null } : {}),
    };
  }

  const name = values.name.trim();
  const email = values.email.trim().toLowerCase();
  if (!name || !email) return null;

  return {
    userId: user.id,
    name,
    email,
    ...(roleChanged ? { role: values.role } : {}),
    ...(telefonoChanged ? { telefono: nextTelefono || null } : {}),
    ...(correoChanged ? { correoContacto: nextCorreo || null } : {}),
  };
}
