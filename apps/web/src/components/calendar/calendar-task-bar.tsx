import type { JSX } from "react";
import { useTranslation } from "react-i18next";
import {
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format";
import { formatPersonaNombre } from "@/lib/persona-nombre";
import type { PackableTask, WeekSegment } from "./month-grid-model";

export type CalendarTask = PackableTask & {
  title: string;
  number: number | null;
  status: string;
  userId?: string | null;
  responsablePersonaId?: string | null;
  assigneeName?: string | null;
  assigneeNombres?: string | null;
  assigneeApellidos?: string | null;
  assigneeFotoUrl?: string | null;
  assigneeImage?: string | null;
  assigneeCedula?: string | null;
  assigneeNacionalidad?: string | null;
  assigneeGrado?: string | null;
  assigneeCategoria?: string | null;
  assigneeComponente?: string | null;
  assigneeUnidad?: string | null;
  assigneeCargo?: string | null;
  assigneeTelefono?: string | null;
  assigneeCorreo?: string | null;
  assigneeEsExterno?: boolean;
  subtasks?: readonly { id: string; title: string }[];
};

const STATUS_CLASSES: Record<string, string> = {
  "to-do":
    "border-slate-500/35 bg-slate-500/15 hover:border-slate-500/50 hover:bg-slate-500/20",
  "in-progress":
    "border-blue-500/35 bg-blue-500/15 hover:border-blue-500/50 hover:bg-blue-500/20",
  "in-review":
    "border-amber-500/40 bg-amber-500/15 hover:border-amber-500/55 hover:bg-amber-500/20",
  done: "border-emerald-500/35 bg-emerald-500/15 hover:border-emerald-500/50 hover:bg-emerald-500/20",
};

export function getCalendarTaskStatusClass(status: string): string {
  return (
    STATUS_CLASSES[status] ??
    "border-primary/25 bg-primary/12 hover:border-primary/40 hover:bg-primary/18"
  );
}

type CalendarTaskBarProps = {
  segment: WeekSegment<CalendarTask>;
  projectSlug?: string;
  onOpenTask: (taskId: string) => void;
};

export default function CalendarTaskBar({
  segment,
  projectSlug,
  onOpenTask,
}: CalendarTaskBarProps): JSX.Element {
  const { t } = useTranslation();
  const {
    task,
    lane,
    columnStart,
    columnEnd,
    continuesBefore,
    continuesAfter,
  } = segment;

  const taskKey =
    projectSlug && task.number != null
      ? `${projectSlug}-${task.number}`
      : undefined;

  const range = `${formatDateShort(task.scheduleStart)} – ${formatDateShort(
    task.scheduleEnd,
  )}`;

  const subtasksTitle = task.subtasks?.length
    ? ` · ${task.subtasks.length} subtareas: ${task.subtasks.map((subtask) => subtask.title).join(", ")}`
    : "";
  const assigned = isResponsableAssigned(task);
  const assigneeLabel = assigned
    ? formatPersonaNombre({
        grado: task.assigneeGrado,
        apellidos: task.assigneeApellidos,
        nombres: task.assigneeNombres,
        nombreCompleto: task.assigneeName,
        cedula: task.assigneeCedula,
        tieneCedula: Boolean(
          task.assigneeCedula ||
          task.assigneeGrado ||
          task.assigneeApellidos ||
          task.assigneeNombres ||
          task.responsablePersonaId,
        ),
      }).display
    : "";

  return (
    <button
      type="button"
      style={{
        gridColumn: `${columnStart} / ${columnEnd}`,
        // Row 1 holds the date numbers, so lanes start at row 2.
        gridRow: lane + 2,
      }}
      title={
        taskKey
          ? `${taskKey} · ${task.title} · ${range}${assigneeLabel ? ` · ${assigneeLabel}` : ""}${subtasksTitle}`
          : `${task.title} · ${range}${assigneeLabel ? ` · ${assigneeLabel}` : ""}${subtasksTitle}`
      }
      aria-label={t("tasks:calendar.taskAriaLabel", {
        title: task.title,
        range,
      })}
      data-task-status={task.status}
      onClick={() => onOpenTask(task.id)}
      className={cn(
        "z-10 mb-0.5 flex min-h-11 min-w-0 items-center gap-1 overflow-hidden border px-1.5 text-left text-[11px] font-medium leading-none text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:h-5 xl:min-h-0",
        getCalendarTaskStatusClass(task.status),
        // Bars that run past a week edge lose their cap there so the two halves
        // read as one continuous span across rows.
        continuesBefore ? "rounded-l-none border-l-0" : "ml-1 rounded-l-md",
        continuesAfter ? "rounded-r-none border-r-0" : "mr-1 rounded-r-md",
      )}
    >
      {assigned ? (
        <PersonaFoto
          size="xs"
          userId={task.userId}
          personaId={task.responsablePersonaId}
          esExterno={isResponsableExterno(task)}
          name={task.assigneeName}
          fotoUrl={task.assigneeFotoUrl}
          image={task.assigneeImage}
          cedula={task.assigneeCedula}
          className="size-3.5 text-[8px]"
        />
      ) : null}
      <span className="min-w-0 flex-1 truncate">{task.title}</span>
      {task.subtasks?.length ? (
        <span
          data-testid="calendar-subtasks-count"
          title={task.subtasks.map((subtask) => subtask.title).join(", ")}
          className="inline-flex shrink-0 items-center rounded bg-background/60 px-1 py-0.5 text-[10px] leading-none text-foreground/80 tabular-nums"
        >
          +{task.subtasks.length}
        </span>
      ) : null}
    </button>
  );
}
