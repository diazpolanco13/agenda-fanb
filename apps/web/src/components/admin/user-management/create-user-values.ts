import { INSTITUTIONAL_ROLE_LABELS } from "@kaneo/permissions";
import type { CreateAdminUserRequest } from "@/fetchers/admin/types";
import type { SigefanbPersonalItem } from "@/fetchers/sigefanb";
import { normalizeCedulaInput } from "@/lib/military-assets";

export type SigefanbPersonalLookup = SigefanbPersonalItem & {
  categoria?: string | null;
  cargo?: string | null;
  origenBd?: string | null;
  agendaUserId?: string | null;
  agendaPersonaId?: string | null;
  tieneCuentaAgenda?: boolean;
  telefono?: string | null;
  correo?: string | null;
};

export type CreateUserWorkspaceAssignment = {
  workspaceId: string;
  role: string;
};

export type CreateUserValues = {
  desdeSigefanb?: boolean;
  name: string;
  email: string;
  role: string;
  cedula?: string;
  nacionalidad?: string;
  grado?: string;
  categoria?: string;
  componente?: string;
  unidad?: string;
  cargo?: string;
  telefono?: string;
  correo?: string;
  generarContrasenaTemporal?: boolean;
  workspaces?: CreateUserWorkspaceAssignment[];
};

export const EMPTY_CREATE_USER_VALUES: CreateUserValues = {
  desdeSigefanb: true,
  name: "",
  email: "",
  role: "responsable",
  cedula: "",
  nacionalidad: "V",
  grado: "",
  categoria: "",
  componente: "",
  unidad: "",
  cargo: "",
  telefono: "",
  correo: "",
  generarContrasenaTemporal: false,
};

const WORKSPACE_ROLE_LABELS: Record<string, string> = {
  ...INSTITUTIONAL_ROLE_LABELS,
  member: "Miembro",
  viewer: "Solo lectura",
  admin: "Administrador del espacio",
};

export function formatWorkspaceRoleLabel(role: string): string {
  return WORKSPACE_ROLE_LABELS[role] ?? role;
}

function normalizeWorkspaceAssignments(
  workspaces: CreateUserWorkspaceAssignment[] | undefined,
): CreateUserWorkspaceAssignment[] | undefined {
  if (workspaces === undefined) return undefined;
  const deduped = new Map<string, string>();
  for (const item of workspaces) {
    const workspaceId = item.workspaceId.trim();
    const role = item.role.trim();
    if (workspaceId && role) {
      deduped.set(workspaceId, role);
    }
  }
  return Array.from(deduped.entries()).map(([workspaceId, role]) => ({
    workspaceId,
    role,
  }));
}

export function buildCreateUserRequest(
  values: CreateUserValues,
): CreateAdminUserRequest | null {
  const rawCedula = values.cedula?.trim() ?? "";
  const normalizedCedula = rawCedula ? normalizeCedulaInput(rawCedula) : null;
  const workspaces = normalizeWorkspaceAssignments(values.workspaces);

  if (values.desdeSigefanb) {
    if (!normalizedCedula) return null;
    const telefono = values.telefono?.trim() || undefined;
    const correo = values.correo?.trim().toLowerCase() || undefined;
    return {
      desdeSigefanb: true,
      cedula: normalizedCedula,
      nacionalidad:
        values.nacionalidad?.trim().toUpperCase() === "E" ? "E" : "V",
      role: values.role || "responsable",
      ...(telefono ? { telefono } : {}),
      ...(correo ? { correo } : {}),
      ...(values.generarContrasenaTemporal
        ? { generarContrasenaTemporal: true }
        : {}),
      ...(workspaces !== undefined ? { workspaces } : {}),
    };
  }

  const name = values.name.trim();
  const email = values.email.trim().toLowerCase();

  if (!name) return null;
  if (rawCedula && !normalizedCedula) return null;
  if (!email && !normalizedCedula) return null;

  return {
    name,
    ...(email ? { email } : {}),
    role: values.role,
    ...(normalizedCedula ? { cedula: normalizedCedula } : {}),
    ...(normalizedCedula && values.nacionalidad?.trim()
      ? { nacionalidad: values.nacionalidad.trim().toUpperCase() }
      : {}),
    ...(values.grado?.trim() ? { grado: values.grado.trim() } : {}),
    ...(values.categoria?.trim() ? { categoria: values.categoria.trim() } : {}),
    ...(values.componente?.trim()
      ? { componente: values.componente.trim() }
      : {}),
    ...(values.unidad?.trim() ? { unidad: values.unidad.trim() } : {}),
    ...(values.cargo?.trim() ? { cargo: values.cargo.trim() } : {}),
    ...(values.telefono?.trim() ? { telefono: values.telefono.trim() } : {}),
    ...(values.correo?.trim()
      ? { correo: values.correo.trim().toLowerCase() }
      : {}),
    ...(values.generarContrasenaTemporal
      ? { generarContrasenaTemporal: true }
      : {}),
    ...(workspaces !== undefined ? { workspaces } : {}),
  };
}
