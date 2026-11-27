import {
  addDays,
  differenceInCalendarDays,
  format,
  startOfDay,
} from "date-fns";
import { type CSSProperties, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import {
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import { useUpdateTask } from "@/hooks/mutations/task/use-update-task";
import { useTaskHoverPrefetch } from "@/hooks/use-task-hover-prefetch";
import {
  AGENDA_VIVID_PALETTE,
  type AgendaColorSwatch,
  GANTT_SUMMARY_COLOR,
} from "@/lib/agenda-palette";
import { cn } from "@/lib/cn";
import { formatPersonaNombre } from "@/lib/persona-nombre";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";

const CLICK_MOVE_THRESHOLD_PX = 4;
const MOBILE_MOVE_THRESHOLD_PX = 12;
// Below this width a phone bar can't fit two resize handles plus a
// usable move/tap area, so it's left as one target; dates stay editable from
// the task sheet.
const MIN_TOUCH_RESIZABLE_PX = 120;

type ScheduledTask = Task & {
  scheduleStart: Date;
  scheduleEnd: Date;
};

type GanttTaskBarProps = {
  task: ScheduledTask;
  timeline: {
    days: Date[];
    rangeStart: Date;
    gridTemplateColumns: string;
  };
  pixelsPerDay: number;
  isMobile?: boolean;
  isCompact?: boolean;
  isSummary?: boolean;
  isMilestone?: boolean;
  isCompleted?: boolean;
  isOverdue?: boolean;
  progressPercent?: number;
  swatch?: AgendaColorSwatch;
  scheduleStart?: Date;
  scheduleEnd?: Date;
  assigneeId?: string | null;
  responsablePersonaId?: string | null;
  assigneeEsExterno?: boolean;
  assigneeFotoUrl?: string | null;
  assigneeName?: string | null;
  assigneeNombres?: string | null;
  assigneeApellidos?: string | null;
  assigneeImage?: string | null;
  assigneeCedula?: string | null;
  assigneeGrado?: string | null;
  assigneeComponente?: string | null;
  assigneeUnidad?: string | null;
  onOpenTask: () => void;
};

function getBarGridColumns(
  scheduleStart: Date,
  scheduleEnd: Date,
  rangeStart: Date,
  trackCount: number,
): { barInView: boolean; lineStart: number; lineEnd: number } {
  const startIndex = differenceInCalendarDays(scheduleStart, rangeStart);
  const endIndex = differenceInCalendarDays(scheduleEnd, rangeStart);
  const barInView = endIndex >= 0 && startIndex < trackCount && trackCount > 0;
  if (!barInView) {
    return { barInView: false, lineStart: 1, lineEnd: 1 };
  }
  const lineStart = Math.max(1, Math.min(startIndex + 1, trackCount));
  const lineEnd = Math.max(
    lineStart + 1,
    Math.min(endIndex + 2, trackCount + 1),
  );
  return { barInView: true, lineStart, lineEnd };
}

function toIsoDay(d: Date) {
  return startOfDay(d).toISOString();
}

export function GanttTaskBar({
  task,
  timeline,
  pixelsPerDay,
  isMobile = false,
  isCompact,
  isSummary = false,
  isMilestone = false,
  isCompleted = false,
  isOverdue = false,
  progressPercent = 0,
  swatch = AGENDA_VIVID_PALETTE[1],
  scheduleStart: effectiveScheduleStart,
  scheduleEnd: effectiveScheduleEnd,
  assigneeId,
  responsablePersonaId,
  assigneeEsExterno,
  assigneeFotoUrl,
  assigneeName,
  assigneeNombres,
  assigneeApellidos,
  assigneeImage,
  assigneeCedula,
  assigneeGrado,
  assigneeComponente,
  assigneeUnidad,
  onOpenTask,
}: GanttTaskBarProps) {
  const { t } = useTranslation();
  const { mutateAsync: updateTask } = useUpdateTask();
  const hoverPrefetch = useTaskHoverPrefetch(task.id);
  const [dragDisplay, setDragDisplay] = useState<{
    start: Date;
    end: Date;
  } | null>(null);

  const effectiveCompact = isCompact ?? isMobile;
  const baseStart = effectiveScheduleStart ?? task.scheduleStart;
  const baseEnd = effectiveScheduleEnd ?? task.scheduleEnd;

  // Drop the drag overlay once server data matches
  useEffect(() => {
    if (!dragDisplay) return;
    const startMatches =
      differenceInCalendarDays(baseStart, dragDisplay.start) === 0;
    const endMatches = differenceInCalendarDays(baseEnd, dragDisplay.end) === 0;
    if (startMatches && endMatches) {
      setDragDisplay(null);
    }
  }, [dragDisplay, baseEnd, baseStart]);

  const displayStart = dragDisplay?.start ?? baseStart;
  const displayEnd = dragDisplay?.end ?? baseEnd;

  const trackCount = timeline.days.length;
  const { barInView, lineStart, lineEnd } = getBarGridColumns(
    displayStart,
    displayEnd,
    timeline.rangeStart,
    trackCount,
  );

  const startIsVisible =
    differenceInCalendarDays(baseStart, timeline.rangeStart) >= 0;
  const endIsVisible =
    differenceInCalendarDays(baseEnd, timeline.rangeStart) < trackCount;

  const persistDates = useCallback(
    async (nextStart: Date, nextEnd: Date): Promise<boolean> => {
      try {
        await updateTask({
          ...task,
          startDate: toIsoDay(nextStart),
          dueDate: toIsoDay(nextEnd),
        });
        return true;
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t("tasks:gantt.updateDatesError"),
        );
        return false;
      }
    },
    [task, updateTask, t],
  );

  const pxPerDay = Math.max(pixelsPerDay, 1e-6);
  const moveThresholdPx = effectiveCompact
    ? MOBILE_MOVE_THRESHOLD_PX
    : CLICK_MOVE_THRESHOLD_PX;

  const handleResizeLeftPointerDown = (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const originX = event.clientX;
    const initialStart = task.scheduleStart;
    const initialEnd = task.scheduleEnd;
    const startIdx = differenceInCalendarDays(
      initialStart,
      timeline.rangeStart,
    );
    const endIdx = differenceInCalendarDays(initialEnd, timeline.rangeStart);

    const onMove = (ev: PointerEvent) => {
      const deltaDays = Math.round((ev.clientX - originX) / pxPerDay);
      let nextStartIdx = startIdx + deltaDays;
      nextStartIdx = Math.max(0, Math.min(nextStartIdx, endIdx));
      const nextStart = timeline.days[nextStartIdx] ?? initialStart;
      setDragDisplay({ start: nextStart, end: initialEnd });
    };

    const onUp = async (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      if (ev.type === "pointercancel") {
        setDragDisplay(null);
        return;
      }
      const deltaDays = Math.round((ev.clientX - originX) / pxPerDay);
      let nextStartIdx = startIdx + deltaDays;
      nextStartIdx = Math.max(0, Math.min(nextStartIdx, endIdx));
      const nextStart = timeline.days[nextStartIdx] ?? initialStart;
      if (nextStart.getTime() === initialStart.getTime()) {
        setDragDisplay(null);
        return;
      }
      const ok = await persistDates(nextStart, initialEnd);
      if (!ok) {
        setDragDisplay(null);
      }
    };

    const onCancel = onUp;

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const handleResizeRightPointerDown = (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const originX = event.clientX;
    const initialStart = task.scheduleStart;
    const initialEnd = task.scheduleEnd;
    const startIdx = differenceInCalendarDays(
      initialStart,
      timeline.rangeStart,
    );
    const endIdx = differenceInCalendarDays(initialEnd, timeline.rangeStart);

    const onMove = (ev: PointerEvent) => {
      const deltaDays = Math.round((ev.clientX - originX) / pxPerDay);
      let nextEndIdx = endIdx + deltaDays;
      nextEndIdx = Math.max(startIdx, Math.min(nextEndIdx, trackCount - 1));
      const nextEnd = timeline.days[nextEndIdx] ?? initialEnd;
      setDragDisplay({ start: initialStart, end: nextEnd });
    };

    const onUp = async (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      if (ev.type === "pointercancel") {
        setDragDisplay(null);
        return;
      }
      const deltaDays = Math.round((ev.clientX - originX) / pxPerDay);
      let nextEndIdx = endIdx + deltaDays;
      nextEndIdx = Math.max(startIdx, Math.min(nextEndIdx, trackCount - 1));
      const nextEnd = timeline.days[nextEndIdx] ?? initialEnd;
      if (nextEnd.getTime() === initialEnd.getTime()) {
        setDragDisplay(null);
        return;
      }
      const ok = await persistDates(initialStart, nextEnd);
      if (!ok) {
        setDragDisplay(null);
      }
    };

    const onCancel = onUp;

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const handleMovePointerDown = (event: React.PointerEvent) => {
    const isTouchOrPen =
      event.pointerType === "touch" || event.pointerType === "pen";

    // On touch/pen, let the browser handle native H/V scrolling without
    // blocking pointer events; open the task sheet only on a clean tap.
    if (isTouchOrPen) {
      const originX = event.clientX;
      const originY = event.clientY;
      const activePointerId = event.pointerId;

      const cleanup = () => {
        window.removeEventListener("pointerup", onTouchEnd);
        window.removeEventListener("pointercancel", onTouchCancel);
      };

      const onTouchEnd = (ev: PointerEvent) => {
        if (ev.pointerId !== activePointerId) return;
        cleanup();
        const distance = Math.hypot(ev.clientX - originX, ev.clientY - originY);
        if (distance < MOBILE_MOVE_THRESHOLD_PX) {
          onOpenTask();
        }
      };

      const onTouchCancel = (ev: PointerEvent) => {
        if (ev.pointerId !== activePointerId) return;
        cleanup();
      };

      window.addEventListener("pointerup", onTouchEnd);
      window.addEventListener("pointercancel", onTouchCancel);
      return;
    }

    if (event.button !== 0) return;
    event.preventDefault();
    const originX = event.clientX;
    const initialStart = task.scheduleStart;
    const initialEnd = task.scheduleEnd;
    if (!startIsVisible || !endIsVisible) {
      onOpenTask();
      return;
    }
    const durationDays = differenceInCalendarDays(initialEnd, initialStart);
    const startIdx = differenceInCalendarDays(
      initialStart,
      timeline.rangeStart,
    );

    const onMove = (ev: PointerEvent) => {
      const deltaDays = Math.round((ev.clientX - originX) / pxPerDay);
      let nextStartIdx = startIdx + deltaDays;
      const maxStart = trackCount - 1 - durationDays;
      nextStartIdx = Math.max(0, Math.min(nextStartIdx, maxStart));
      const nextStart = timeline.days[nextStartIdx] ?? initialStart;
      const nextEnd = addDays(nextStart, durationDays);
      setDragDisplay({ start: nextStart, end: nextEnd });
    };

    const onUp = async (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      if (ev.type === "pointercancel") {
        setDragDisplay(null);
        return;
      }
      const moved = Math.abs(ev.clientX - originX);
      const deltaDays = Math.round((ev.clientX - originX) / pxPerDay);
      let nextStartIdx = startIdx + deltaDays;
      const maxStart = trackCount - 1 - durationDays;
      nextStartIdx = Math.max(0, Math.min(nextStartIdx, maxStart));
      const nextStart = timeline.days[nextStartIdx] ?? initialStart;
      const nextEnd = addDays(nextStart, durationDays);

      if (moved < moveThresholdPx) {
        setDragDisplay(null);
        onOpenTask();
        return;
      }
      if (
        nextStart.getTime() === initialStart.getTime() &&
        nextEnd.getTime() === initialEnd.getTime()
      ) {
        setDragDisplay(null);
        return;
      }
      const ok = await persistDates(nextStart, nextEnd);
      if (!ok) {
        setDragDisplay(null);
      }
    };

    const onCancel = onUp;

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  if (!barInView || lineEnd <= lineStart) {
    return null;
  }

  const resolvedAssigneeId = assigneeId ?? task.userId ?? task.assigneeId;
  const resolvedPersonaId =
    responsablePersonaId ?? task.responsablePersonaId ?? null;
  const resolvedEsExterno =
    assigneeEsExterno ??
    isResponsableExterno({
      userId: resolvedAssigneeId,
      responsablePersonaId: resolvedPersonaId,
      assigneeEsExterno: task.assigneeEsExterno,
    });
  const resolvedFotoUrl = assigneeFotoUrl ?? task.assigneeFotoUrl ?? null;
  const resolvedAssigneeName = assigneeName ?? task.assigneeName;
  const resolvedNombres = assigneeNombres ?? task.assigneeNombres ?? null;
  const resolvedApellidos = assigneeApellidos ?? task.assigneeApellidos ?? null;
  const resolvedAssigneeImage = assigneeImage ?? task.assigneeImage ?? null;
  const resolvedAssigneeCedula = assigneeCedula ?? task.assigneeCedula ?? null;
  const resolvedAssigneeGrado = assigneeGrado ?? task.assigneeGrado ?? null;
  const resolvedAssigneeComponente =
    assigneeComponente ?? task.assigneeComponente ?? null;
  const resolvedAssigneeUnidad = assigneeUnidad ?? task.assigneeUnidad ?? null;
  const hasAssignee =
    isResponsableAssigned({
      userId: resolvedAssigneeId,
      responsablePersonaId: resolvedPersonaId,
    }) || Boolean(resolvedAssigneeName);
  const formattedAssigneeLabel = hasAssignee
    ? formatPersonaNombre({
        grado: resolvedAssigneeGrado,
        apellidos: resolvedApellidos,
        nombres: resolvedNombres,
        nombreCompleto: resolvedAssigneeName,
        cedula: resolvedAssigneeCedula,
        tieneCedula: Boolean(
          resolvedAssigneeCedula ||
          resolvedAssigneeGrado ||
          resolvedApellidos ||
          resolvedNombres ||
          resolvedPersonaId,
        ),
      }).display
    : "";

  const barTooltip = `${task.title} (${format(displayStart, "dd/MM/yyyy")} – ${format(displayEnd, "dd/MM/yyyy")})${formattedAssigneeLabel ? ` · ${formattedAssigneeLabel}` : ""}`;

  const colorStyle = {
    "--gantt-bar-fill": swatch.fill,
    "--gantt-bar-fill-dark": swatch.fillDark,
    "--gantt-bar-border": swatch.border,
    "--gantt-bar-on-fill": swatch.onFill,
  } as CSSProperties;

  if (isSummary) {
    const summaryStyle = {
      gridColumn: `${lineStart} / ${lineEnd}`,
      "--gantt-summary-fill": GANTT_SUMMARY_COLOR.fill,
      "--gantt-summary-fill-dark": GANTT_SUMMARY_COLOR.fillDark,
      "--gantt-summary-track": GANTT_SUMMARY_COLOR.trackBg,
    } as CSSProperties;

    return (
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-[1] grid h-[44px] grid-rows-[1fr_auto] items-end"
        style={{ gridTemplateColumns: timeline.gridTemplateColumns }}
      >
        <button
          type="button"
          data-gantt-hit="summary"
          title={barTooltip}
          aria-label={t("tasks:gantt.taskAriaLabel", { title: task.title })}
          onClick={onOpenTask}
          style={{
            gridColumn: `${lineStart} / ${trackCount + 1}`,
            gridRow: "1 / -1",
          }}
          className={cn(
            "pointer-events-auto relative z-[2] flex h-11 max-w-full min-w-0 cursor-pointer items-start overflow-hidden px-0.5 text-left text-[11px] font-semibold leading-none text-[#356618] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-[#a3e635]",
            isCompleted && "opacity-65",
          )}
        >
          <span className="flex h-[28px] max-w-full min-w-0 items-center gap-1">
            <span
              className={cn("min-w-0 truncate", isCompleted && "line-through")}
            >
              {task.title}
            </span>
            <span className="hidden shrink-0 font-normal opacity-80 sm:inline">
              | {format(displayStart, "yyyy/MM/dd")} -{" "}
              {format(displayEnd, "yyyy/MM/dd")}
            </span>
          </span>
        </button>

        <div
          aria-hidden="true"
          style={{ ...summaryStyle, gridRow: 2 }}
          className={cn(
            "pointer-events-none relative z-[1] mx-0.5 mb-1.5 flex h-[9px] min-w-0 items-center",
            isCompleted && "opacity-65",
          )}
        >
          <div className="relative h-[7px] w-full rounded-[2px] bg-[var(--gantt-summary-track)]">
            <div
              className="h-full rounded-[2px] bg-[var(--gantt-summary-fill)] transition-[width] dark:bg-[var(--gantt-summary-fill-dark)]"
              style={{
                width: `${Math.max(0, Math.min(100, progressPercent))}%`,
              }}
            />
            {startIsVisible && (
              <span
                aria-hidden="true"
                className="absolute -bottom-[3px] left-0 h-[4px] w-[3px] rounded-b-[1px] bg-[var(--gantt-summary-fill)] dark:bg-[var(--gantt-summary-fill-dark)]"
              />
            )}
            {endIsVisible && (
              <span
                aria-hidden="true"
                className="absolute -bottom-[3px] right-0 h-[4px] w-[3px] rounded-b-[1px] bg-[var(--gantt-summary-fill)] dark:bg-[var(--gantt-summary-fill-dark)]"
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  const remainingRightPx = Math.max(0, (trackCount - lineEnd + 1) * pxPerDay);

  if (isMilestone) {
    const placeMilestoneLabelLeft = remainingRightPx < 72 && lineStart > 1;
    return (
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-[1] grid h-[44px] items-center"
        style={{ gridTemplateColumns: timeline.gridTemplateColumns }}
      >
        <div
          style={{ gridColumn: `${lineStart} / ${lineEnd}`, ...colorStyle }}
          className="pointer-events-auto relative flex items-center justify-center"
        >
          <button
            type="button"
            data-gantt-hit="milestone"
            title={barTooltip}
            aria-label={t("tasks:gantt.taskAriaLabel", { title: task.title })}
            {...hoverPrefetch}
            onPointerDown={handleMovePointerDown}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenTask();
              }
            }}
            className="group relative flex size-11 cursor-grab items-center justify-center touch-pan-x touch-pan-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing xl:size-7"
          >
            <span
              className={cn(
                "block size-3.5 rotate-45 rounded-[2px] bg-[var(--gantt-bar-fill)] shadow-sm transition-transform group-hover:scale-110 dark:bg-[var(--gantt-bar-fill-dark)]",
                isOverdue && "ring-2 ring-destructive ring-offset-1",
                isCompleted && "opacity-60",
              )}
            />
            {isOverdue && (
              <span
                title={t("tasks:gantt.overdue")}
                className="absolute right-0.5 top-0.5 size-2 rounded-full bg-destructive ring-1 ring-background"
              />
            )}
          </button>
        </div>

        {!placeMilestoneLabelLeft && lineEnd <= trackCount && (
          <button
            type="button"
            tabIndex={-1}
            title={barTooltip}
            onClick={onOpenTask}
            style={{ gridColumn: `${lineEnd} / ${trackCount + 1}` }}
            className="pointer-events-auto flex min-h-11 max-w-full min-w-0 cursor-pointer items-center gap-1.5 overflow-hidden pl-2 text-left touch-manipulation xl:min-h-0"
          >
            <ResponsableAvatar
              size="xs"
              userId={resolvedAssigneeId}
              personaId={resolvedPersonaId}
              esExterno={resolvedEsExterno}
              fotoUrl={resolvedFotoUrl}
              name={resolvedAssigneeName}
              nombres={resolvedNombres}
              apellidos={resolvedApellidos}
              image={resolvedAssigneeImage}
              cedula={resolvedAssigneeCedula}
              grado={resolvedAssigneeGrado}
              componente={resolvedAssigneeComponente}
              unidad={resolvedAssigneeUnidad}
              assigned={hasAssignee}
            />
            <span className="shrink-0 text-[11px] text-muted-foreground/50">
              |
            </span>
            <span
              className={cn(
                "min-w-0 truncate text-xs font-medium text-foreground/85",
                isCompleted && "line-through text-muted-foreground opacity-70",
              )}
            >
              {task.title}
            </span>
          </button>
        )}

        {placeMilestoneLabelLeft && (
          <button
            type="button"
            tabIndex={-1}
            title={barTooltip}
            onClick={onOpenTask}
            style={{ gridColumn: `1 / ${lineStart}` }}
            className="pointer-events-auto flex min-h-11 max-w-full min-w-0 cursor-pointer items-center justify-end gap-1.5 overflow-hidden pr-2 text-right touch-manipulation xl:min-h-0"
          >
            <span
              className={cn(
                "min-w-0 truncate text-xs font-medium text-foreground/85",
                isCompleted && "line-through text-muted-foreground opacity-70",
              )}
            >
              {task.title}
            </span>
            <span className="shrink-0 text-[11px] text-muted-foreground/50">
              |
            </span>
            <ResponsableAvatar
              size="xs"
              userId={resolvedAssigneeId}
              personaId={resolvedPersonaId}
              esExterno={resolvedEsExterno}
              fotoUrl={resolvedFotoUrl}
              name={resolvedAssigneeName}
              nombres={resolvedNombres}
              apellidos={resolvedApellidos}
              image={resolvedAssigneeImage}
              cedula={resolvedAssigneeCedula}
              grado={resolvedAssigneeGrado}
              componente={resolvedAssigneeComponente}
              unidad={resolvedAssigneeUnidad}
              assigned={hasAssignee}
            />
          </button>
        )}
      </div>
    );
  }

  const barWidthPx = (lineEnd - lineStart) * pxPerDay;
  const estimatedLabelPx = task.title.length * 6.8 + 16;
  const showResizeHandles =
    !effectiveCompact && (!isMobile || barWidthPx >= MIN_TOUCH_RESIZABLE_PX);

  const labelInside =
    (barWidthPx >= 110 &&
      (barWidthPx >= estimatedLabelPx || remainingRightPx < 96)) ||
    (remainingRightPx < 48 && lineStart <= 1);
  const showRightLabel =
    !labelInside && lineEnd <= trackCount && remainingRightPx >= 48;
  const showLeftLabel = !labelInside && !showRightLabel && lineStart > 1;
  const showRightAvatarOnly =
    labelInside && lineEnd <= trackCount && remainingRightPx >= 36;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 z-[1] grid h-[44px] items-center"
      style={{
        gridTemplateColumns: timeline.gridTemplateColumns,
      }}
    >
      <div
        style={{ gridColumn: `${lineStart} / ${lineEnd}`, ...colorStyle }}
        className={cn(
          "group pointer-events-auto relative mx-0.5 flex h-7 min-w-[14px] items-center rounded-[4px] bg-[var(--gantt-bar-fill)] text-left text-xs font-medium leading-none shadow-xs transition-opacity has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring dark:bg-[var(--gantt-bar-fill-dark)] sm:h-6",
          isCompleted && "opacity-60",
          isOverdue &&
            "ring-2 ring-destructive ring-offset-1 ring-offset-background",
        )}
      >
        {showResizeHandles && (
          <button
            type="button"
            aria-label={t("tasks:gantt.resizeStart")}
            disabled={!startIsVisible}
            onPointerDown={handleResizeLeftPointerDown}
            className={cn(
              "relative z-20 hidden shrink-0 cursor-ew-resize touch-none rounded-l-[4px] bg-black/15 transition-opacity hover:bg-black/25 xl:block",
              "h-full w-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
            )}
          />
        )}
        <button
          type="button"
          data-gantt-hit="task"
          title={barTooltip}
          aria-label={t("tasks:gantt.taskAriaLabel", { title: task.title })}
          className="relative z-10 flex h-11 min-w-0 flex-1 cursor-grab touch-pan-x touch-pan-y items-center overflow-hidden px-1.5 text-left focus-visible:outline-none active:cursor-grabbing xl:h-full"
          {...hoverPrefetch}
          onPointerDown={handleMovePointerDown}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenTask();
            }
          }}
        >
          <span
            className={cn(
              "relative z-10 block min-w-0 truncate text-[11px] font-medium",
              !labelInside && "sr-only",
              isCompleted && "line-through",
            )}
            style={labelInside ? { color: swatch.onFill } : undefined}
          >
            {task.title}
          </span>
        </button>
        {showResizeHandles && (
          <button
            type="button"
            aria-label={t("tasks:gantt.resizeDue")}
            disabled={!endIsVisible}
            onPointerDown={handleResizeRightPointerDown}
            className={cn(
              "relative z-20 hidden shrink-0 cursor-ew-resize touch-none rounded-r-[4px] bg-black/15 transition-opacity hover:bg-black/25 xl:block",
              "h-full w-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
            )}
          />
        )}
        {isOverdue && (
          <span
            title={t("tasks:gantt.overdue")}
            className="pointer-events-none absolute -right-1 -top-1 z-30 size-2.5 rounded-full bg-destructive ring-2 ring-background"
          />
        )}
      </div>

      {showRightLabel && (
        <button
          type="button"
          tabIndex={-1}
          title={barTooltip}
          onClick={onOpenTask}
          style={{ gridColumn: `${lineEnd} / ${trackCount + 1}` }}
          className="pointer-events-auto flex min-h-11 max-w-full min-w-0 cursor-pointer items-center gap-1.5 overflow-hidden pl-2 text-left touch-manipulation xl:min-h-0"
        >
          <ResponsableAvatar
            size="xs"
            userId={resolvedAssigneeId}
            personaId={resolvedPersonaId}
            esExterno={resolvedEsExterno}
            fotoUrl={resolvedFotoUrl}
            name={resolvedAssigneeName}
            nombres={resolvedNombres}
            apellidos={resolvedApellidos}
            image={resolvedAssigneeImage}
            cedula={resolvedAssigneeCedula}
            grado={resolvedAssigneeGrado}
            componente={resolvedAssigneeComponente}
            unidad={resolvedAssigneeUnidad}
            assigned={hasAssignee}
          />
          <span className="shrink-0 text-[11px] text-muted-foreground/50">
            |
          </span>
          <span
            className={cn(
              "min-w-0 truncate text-xs font-medium text-foreground/85",
              isCompleted && "line-through text-muted-foreground opacity-70",
            )}
          >
            {task.title}
          </span>
        </button>
      )}

      {showLeftLabel && (
        <button
          type="button"
          tabIndex={-1}
          title={barTooltip}
          onClick={onOpenTask}
          style={{ gridColumn: `1 / ${lineStart}` }}
          className="pointer-events-auto flex min-h-11 max-w-full min-w-0 cursor-pointer items-center justify-end gap-1.5 overflow-hidden pr-2 text-right touch-manipulation xl:min-h-0"
        >
          <span
            className={cn(
              "min-w-0 truncate text-xs font-medium text-foreground/85",
              isCompleted && "line-through text-muted-foreground opacity-70",
            )}
          >
            {task.title}
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground/50">
            |
          </span>
          <ResponsableAvatar
            size="xs"
            userId={resolvedAssigneeId}
            personaId={resolvedPersonaId}
            esExterno={resolvedEsExterno}
            fotoUrl={resolvedFotoUrl}
            name={resolvedAssigneeName}
            nombres={resolvedNombres}
            apellidos={resolvedApellidos}
            image={resolvedAssigneeImage}
            cedula={resolvedAssigneeCedula}
            grado={resolvedAssigneeGrado}
            componente={resolvedAssigneeComponente}
            unidad={resolvedAssigneeUnidad}
            assigned={hasAssignee}
          />
        </button>
      )}

      {showRightAvatarOnly && (
        <div
          aria-hidden="true"
          style={{ gridColumn: `${lineEnd} / ${trackCount + 1}` }}
          className="pointer-events-none flex items-center pl-1.5"
        >
          <ResponsableAvatar
            size="xs"
            userId={resolvedAssigneeId}
            personaId={resolvedPersonaId}
            esExterno={resolvedEsExterno}
            fotoUrl={resolvedFotoUrl}
            name={resolvedAssigneeName}
            nombres={resolvedNombres}
            apellidos={resolvedApellidos}
            image={resolvedAssigneeImage}
            cedula={resolvedAssigneeCedula}
            grado={resolvedAssigneeGrado}
            componente={resolvedAssigneeComponente}
            unidad={resolvedAssigneeUnidad}
            assigned={hasAssignee}
          />
        </div>
      )}
    </div>
  );
}
