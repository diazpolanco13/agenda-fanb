import type { TFunction } from "i18next";
import type Task from "@/types/task";

export type ResponsableDisplay = {
  userId: string | null;
  personaId: string | null;
  esExterno: boolean;
  name: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  fotoUrl?: string | null;
  image?: string | null;
  cedula?: string | null;
  nacionalidad?: string | null;
  grado?: string | null;
  categoria?: string | null;
  componente?: string | null;
  unidad?: string | null;
  cargo?: string | null;
  telefono?: string | null;
  correo?: string | null;
};

type AssignableLike = {
  userId?: string | null;
  responsablePersonaId?: string | null;
  personaId?: string | null;
  esExterno?: boolean;
  assigneeEsExterno?: boolean;
  tieneCuentaAgenda?: boolean;
};

export function translateResponsable(
  t: TFunction,
  key: string,
  fallback: string,
): string {
  const value = t(key, fallback);
  return value === key ? fallback : value;
}

export function isResponsableAssigned(
  item: AssignableLike | null | undefined,
): boolean {
  if (!item) return false;
  return Boolean(item.userId || item.responsablePersonaId || item.personaId);
}

export function isResponsableExterno(
  item: AssignableLike | null | undefined,
): boolean {
  if (!item) return false;
  if (typeof item.esExterno === "boolean") return item.esExterno;
  if (typeof item.assigneeEsExterno === "boolean") {
    return item.assigneeEsExterno;
  }
  if (typeof item.tieneCuentaAgenda === "boolean") {
    return !item.tieneCuentaAgenda;
  }
  return Boolean((item.responsablePersonaId || item.personaId) && !item.userId);
}

export function formatTelUrl(
  telefono: string | null | undefined,
): string | null {
  const raw = telefono?.trim();
  if (!raw) return null;
  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return `tel:${hasPlus ? `+${digits}` : digits}`;
}

export function formatWhatsAppUrl(
  telefono: string | null | undefined,
  message?: string,
): string | null {
  const raw = telefono?.trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 7) return null;

  let normalized = digits;
  if (digits.startsWith("0") && digits.length === 11) {
    normalized = `58${digits.slice(1)}`;
  } else if (
    !raw.startsWith("+") &&
    digits.length === 10 &&
    (digits.startsWith("4") || digits.startsWith("2"))
  ) {
    normalized = `58${digits}`;
  }

  const base = `https://wa.me/${normalized}`;
  if (message?.trim()) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

export function sanitizeContactEmail(
  correo: string | null | undefined,
): string | null {
  const trimmed = correo?.trim();
  if (!trimmed || !trimmed.includes("@")) return null;
  if (
    /@(?:agenda\.mppd\.local|[^@\s]+\.(?:invalid|local|internal))$/i.test(
      trimmed,
    )
  ) {
    return null;
  }
  return trimmed;
}

export function formatMailtoUrl(
  correo: string | null | undefined,
  subject?: string,
): string | null {
  const sanitized = sanitizeContactEmail(correo);
  if (!sanitized) return null;
  const base = `mailto:${sanitized}`;
  if (subject?.trim()) {
    return `${base}?subject=${encodeURIComponent(subject.trim())}`;
  }
  return base;
}

type WorkspaceMemberLike = {
  userId?: string;
  id?: string;
  name?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  fotoUrl?: string | null;
  image?: string | null;
  cedula?: string | null;
  nacionalidad?: string | null;
  grado?: string | null;
  categoria?: string | null;
  componente?: string | null;
  unidad?: string | null;
  cargo?: string | null;
  telefono?: string | null;
  correo?: string | null;
  user?: {
    name?: string | null;
    nombres?: string | null;
    apellidos?: string | null;
    fotoUrl?: string | null;
    image?: string | null;
    cedula?: string | null;
    nacionalidad?: string | null;
    grado?: string | null;
    categoria?: string | null;
    componente?: string | null;
    unidad?: string | null;
    cargo?: string | null;
    telefono?: string | null;
    correo?: string | null;
  } | null;
};

export function getTaskResponsableDisplay(
  task: Partial<Task> | null | undefined,
  member?: WorkspaceMemberLike | null,
): ResponsableDisplay | null {
  if (!task || !isResponsableAssigned(task)) {
    return null;
  }

  return {
    userId: task.userId ?? null,
    personaId: task.responsablePersonaId ?? null,
    esExterno: isResponsableExterno(task),
    name: member?.user?.name ?? member?.name ?? task.assigneeName ?? null,
    nombres:
      task.assigneeNombres ?? member?.user?.nombres ?? member?.nombres ?? null,
    apellidos:
      task.assigneeApellidos ??
      member?.user?.apellidos ??
      member?.apellidos ??
      null,
    fotoUrl:
      task.assigneeFotoUrl ?? member?.user?.fotoUrl ?? member?.fotoUrl ?? null,
    image: member?.user?.image ?? member?.image ?? task.assigneeImage ?? null,
    cedula:
      task.assigneeCedula ?? member?.user?.cedula ?? member?.cedula ?? null,
    nacionalidad:
      task.assigneeNacionalidad ??
      member?.user?.nacionalidad ??
      member?.nacionalidad ??
      null,
    grado: task.assigneeGrado ?? member?.user?.grado ?? member?.grado ?? null,
    categoria:
      task.assigneeCategoria ??
      member?.user?.categoria ??
      member?.categoria ??
      null,
    componente:
      task.assigneeComponente ??
      member?.user?.componente ??
      member?.componente ??
      null,
    unidad:
      task.assigneeUnidad ?? member?.user?.unidad ?? member?.unidad ?? null,
    cargo: task.assigneeCargo ?? member?.user?.cargo ?? member?.cargo ?? null,
    telefono:
      task.assigneeTelefono ??
      member?.user?.telefono ??
      member?.telefono ??
      null,
    correo: sanitizeContactEmail(
      task.assigneeCorreo ?? member?.user?.correo ?? member?.correo ?? null,
    ),
  };
}

export type ResponsableDtoLike = {
  userId?: string | null;
  id?: string | null;
  personaId?: string | null;
  responsablePersonaId?: string | null;
  esExterno?: boolean | null;
  name?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  fotoUrl?: string | null;
  image?: string | null;
  cedula?: string | null;
  cedulaEnmascarada?: string | null;
  nacionalidad?: string | null;
  grado?: string | null;
  categoria?: string | null;
  componente?: string | null;
  unidad?: string | null;
  cargo?: string | null;
  telefono?: string | null;
  correo?: string | null;
};

export function toResponsableDisplay(
  dto: ResponsableDtoLike | null | undefined,
): ResponsableDisplay | null {
  if (!dto) return null;
  const userId = dto.userId ?? dto.id ?? null;
  const personaId = dto.personaId ?? dto.responsablePersonaId ?? null;
  if (!userId && !personaId && !dto.name && !dto.cedula) {
    return null;
  }
  return {
    userId,
    personaId,
    esExterno:
      typeof dto.esExterno === "boolean"
        ? dto.esExterno
        : Boolean(personaId && !userId),
    name: dto.name ?? null,
    nombres: dto.nombres ?? null,
    apellidos: dto.apellidos ?? null,
    fotoUrl: dto.fotoUrl ?? null,
    image: dto.image ?? dto.fotoUrl ?? null,
    cedula: dto.cedula ?? dto.cedulaEnmascarada ?? null,
    nacionalidad: dto.nacionalidad ?? null,
    grado: dto.grado ?? null,
    categoria: dto.categoria ?? null,
    componente: dto.componente ?? null,
    unidad: dto.unidad ?? null,
    cargo: dto.cargo ?? null,
    telefono: dto.telefono ?? null,
    correo: sanitizeContactEmail(dto.correo),
  };
}
