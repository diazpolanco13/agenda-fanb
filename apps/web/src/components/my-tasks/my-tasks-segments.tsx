import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { MyTasksSegment, SegmentCounts } from "./my-tasks-filters";

const SEGMENTS: ReadonlyArray<{
  id: MyTasksSegment;
  label: string;
}> = [
  { id: "all", label: "Activas" },
  { id: "overdue", label: "Vencidas" },
  { id: "today", label: "Hoy" },
  { id: "thisWeek", label: "Esta semana" },
  { id: "upcoming", label: "Próximas" },
  { id: "noDueDate", label: "Sin fecha" },
  { id: "completedRecent", label: "Completadas recientes" },
];

type MyTasksSegmentsProps = {
  value: MyTasksSegment;
  counts: SegmentCounts;
  onChange: (segment: MyTasksSegment) => void;
};

export function MyTasksSegments({
  value,
  counts,
  onChange,
}: MyTasksSegmentsProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });

  const updateScrollShadows = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setCanScroll((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useEffect(() => {
    updateScrollShadows();
    const el = scrollRef.current;
    if (!el) return;
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateScrollShadows())
        : null;
    observer?.observe(el);
    window.addEventListener("resize", updateScrollShadows);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateScrollShadows);
    };
  }, [updateScrollShadows]);

  return (
    <div className="relative border-border/60 border-b">
      <div
        ref={scrollRef}
        role="tablist"
        aria-label="Segmentos de tareas"
        onScroll={updateScrollShadows}
        className="flex min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SEGMENTS.map((segment) => {
          const active = value === segment.id;
          const count = counts[segment.id] ?? 0;
          return (
            <button
              key={segment.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(segment.id)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring xl:min-h-8 xl:px-2.5 xl:py-1",
                active
                  ? "border-primary/40 bg-primary text-primary-foreground"
                  : segment.id === "overdue" && count > 0
                    ? "border-destructive/30 bg-destructive/5 text-destructive-foreground hover:bg-destructive/10"
                    : "border-border/70 bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <span className="whitespace-nowrap">{segment.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.2 text-[11px] tabular-nums",
                  active
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
      {canScroll.left ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-background to-transparent"
        />
      ) : null}
      {canScroll.right ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent"
        />
      ) : null}
    </div>
  );
}
