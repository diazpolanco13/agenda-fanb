import { differenceInCalendarDays, startOfDay } from "date-fns";
import {
  isResponsableExterno,
  type ResponsableDisplay,
  sanitizeContactEmail,
} from "@/components/responsables/responsable-utils";
import { isTaskCompleted } from "@/lib/due-date-status";
import { localeCompareSort } from "@/lib/format";
import { parseTaskDate } from "@/lib/task-schedule";
import type { ProjectWithTasks } from "@/types/project";
import type Task from "@/types/task";

export type WorkspaceMemberEntry = {
  userId: string;
  role?: string | null;
  user?: {
    id?: string | null;
    name?: string | null;
    nombres?: string | null;
    apellidos?: string | null;
    email?: string | null;
    image?: string | null;
    fotoUrl?: string | null;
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

export type PersonInfo = {
  key: string;
  userId: string | null;
  personaId: string | null;
  esExterno: boolean;
  name: string;
  nombres: string | null;
  apellidos: string | null;
  subtitle: string | null;
  fotoUrl: string | null;
  image: string | null;
  cedula: string | null;
  nacionalidad: string | null;
  grado: string | null;
  categoria: string | null;
  componente: string | null;
  unidad: string | null;
  cargo: string | null;
  telefono: string | null;
  correo: string | null;
  isAssigned: boolean;
  responsable: ResponsableDisplay | null;
};

export type PersonTaskGroup = {
  person: PersonInfo;
  tasks: Task[];
};

const UNASSIGNED_KEY = "__unassigned__";

export function flattenColumnTasks(
  project: ProjectWithTasks | null | undefined,
): Task[] {
  return project?.columns.flatMap((column) => column.tasks) ?? [];
}

export function resolveTaskAssigneeId(task: Task): string | null {
  return task.userId || task.assigneeId || null;
}

export function isTaskOverdue(
  task: Task,
  columns?: ProjectWithTasks["columns"],
  today: Date = new Date(),
): boolean {
  if (isTaskCompleted(task.status, columns)) return false;
  const due = parseTaskDate(task.dueDate);
  if (!due) return false;
  return differenceInCalendarDays(startOfDay(due), startOfDay(today)) < 0;
}

export function groupTasksByAssignee(
  tasks: ReadonlyArray<Task>,
  members: ReadonlyArray<WorkspaceMemberEntry> | undefined,
  unassignedLabel: string,
): PersonTaskGroup[] {
  const memberById = new Map<string, WorkspaceMemberEntry>();
  for (const member of members ?? []) {
    memberById.set(member.userId, member);
  }

  const groups = new Map<string, PersonTaskGroup>();

  for (const task of tasks) {
    const assigneeId = resolveTaskAssigneeId(task);
    const personaId = task.responsablePersonaId ?? null;
    const key = assigneeId
      ? `u:${assigneeId}`
      : personaId
        ? `p:${personaId}`
        : UNASSIGNED_KEY;
    const existing = groups.get(key);
    if (existing) {
      existing.tasks.push(task);
      continue;
    }

    if (key === UNASSIGNED_KEY) {
      groups.set(key, {
        person: {
          key,
          userId: null,
          personaId: null,
          esExterno: false,
          name: unassignedLabel,
          nombres: null,
          apellidos: null,
          subtitle: null,
          fotoUrl: null,
          image: null,
          cedula: null,
          nacionalidad: null,
          grado: null,
          categoria: null,
          componente: null,
          unidad: null,
          cargo: null,
          telefono: null,
          correo: null,
          isAssigned: false,
          responsable: null,
        },
        tasks: [task],
      });
      continue;
    }

    const member = assigneeId ? memberById.get(assigneeId) : undefined;
    const esExterno = isResponsableExterno(task);
    const name =
      member?.user?.name || task.assigneeName || personaId || assigneeId || "";
    const nombres = task.assigneeNombres ?? member?.user?.nombres ?? null;
    const apellidos = task.assigneeApellidos ?? member?.user?.apellidos ?? null;
    const fotoUrl = task.assigneeFotoUrl ?? member?.user?.fotoUrl ?? null;
    const image = member?.user?.image || task.assigneeImage || null;
    const cedula = task.assigneeCedula ?? member?.user?.cedula ?? null;
    const nacionalidad =
      task.assigneeNacionalidad ?? member?.user?.nacionalidad ?? null;
    const grado = task.assigneeGrado ?? member?.user?.grado ?? null;
    const categoria = task.assigneeCategoria ?? member?.user?.categoria ?? null;
    const componente =
      task.assigneeComponente ?? member?.user?.componente ?? null;
    const unidad = task.assigneeUnidad ?? member?.user?.unidad ?? null;
    const cargo = task.assigneeCargo ?? member?.user?.cargo ?? null;
    const telefono = task.assigneeTelefono ?? member?.user?.telefono ?? null;
    const correo = sanitizeContactEmail(
      task.assigneeCorreo ??
        member?.user?.correo ??
        member?.user?.email ??
        null,
    );
    const subtitle = esExterno
      ? [unidad, componente].filter(Boolean).join(" · ") ||
        "Responsable externo"
      : sanitizeContactEmail(member?.user?.email) ||
        unidad ||
        member?.role ||
        null;

    groups.set(key, {
      person: {
        key,
        userId: assigneeId,
        personaId,
        esExterno,
        name,
        nombres,
        apellidos,
        subtitle,
        fotoUrl,
        image,
        cedula,
        nacionalidad,
        grado,
        categoria,
        componente,
        unidad,
        cargo,
        telefono,
        correo,
        isAssigned: true,
        responsable: {
          userId: assigneeId,
          personaId,
          esExterno,
          name,
          nombres,
          apellidos,
          fotoUrl,
          image,
          cedula,
          nacionalidad,
          grado,
          categoria,
          componente,
          unidad,
          cargo,
          telefono,
          correo,
        },
      },
      tasks: [task],
    });
  }

  return [...groups.values()].sort((left, right) => {
    if (left.person.isAssigned !== right.person.isAssigned) {
      return left.person.isAssigned ? -1 : 1;
    }
    if (right.tasks.length !== left.tasks.length) {
      return right.tasks.length - left.tasks.length;
    }
    return localeCompareSort(left.person.name, right.person.name);
  });
}
