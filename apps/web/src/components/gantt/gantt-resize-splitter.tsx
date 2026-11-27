import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";

type GanttResizeSplitterProps = {
  widthPx: number;
  minPx: number;
  maxPx: number;
  onResize: (nextWidthPx: number) => void;
  onReset: () => void;
};

export function GanttResizeSplitter({
  widthPx,
  minPx,
  maxPx,
  onResize,
  onReset,
}: GanttResizeSplitterProps) {
  const { t } = useTranslation();

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const target = event.currentTarget;
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      // Ignore environments without pointer capture support.
    }

    const startX = event.clientX;
    const startWidth = widthPx;
    const activePointerId = event.pointerId;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== activePointerId) return;
      onResize(startWidth + (ev.clientX - startX));
    };

    const cleanup = (ev: PointerEvent) => {
      if (ev.pointerId !== activePointerId) return;
      try {
        if (target.hasPointerCapture?.(activePointerId)) {
          target.releasePointerCapture(activePointerId);
        }
      } catch {
        // Ignore release errors.
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup);
    window.addEventListener("pointercancel", cleanup);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 48 : 16;
    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        onResize(widthPx - step);
        break;
      case "ArrowRight":
        event.preventDefault();
        onResize(widthPx + step);
        break;
      case "Home":
        event.preventDefault();
        onResize(minPx);
        break;
      case "End":
        event.preventDefault();
        onResize(maxPx);
        break;
    }
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t("tasks:gantt.resizeTaskList")}
      aria-valuemin={minPx}
      aria-valuemax={maxPx}
      aria-valuenow={Math.round(widthPx)}
      data-testid="gantt-rail-splitter"
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      onDoubleClick={onReset}
      className="group/splitter absolute inset-y-0 -right-2 z-[35] flex w-4 cursor-col-resize touch-none select-none items-center justify-center focus-visible:outline-none xl:-right-1.5 xl:w-3"
    >
      <span
        aria-hidden="true"
        className="h-full w-px bg-transparent transition-colors group-hover/splitter:bg-primary/70 group-focus-visible/splitter:bg-primary"
      />
      <span
        aria-hidden="true"
        className="absolute h-8 w-1 rounded-full bg-border/80 transition-colors group-hover/splitter:bg-primary group-focus-visible/splitter:bg-primary"
      />
    </div>
  );
}
