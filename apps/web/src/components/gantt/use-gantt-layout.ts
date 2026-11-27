import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { GanttZoom } from "./timeline";

export const GANTT_COMPACT_BREAKPOINT_PX = 1024;

export const GANTT_STORAGE_KEYS = {
  railOpenCompact: "agenda.gantt.railOpen.compact",
  railOpenWide: "agenda.gantt.railOpen.wide",
  railWidthPx: "agenda.gantt.railWidthPx",
} as const;

export const GANTT_ZOOM_ORDER: readonly GanttZoom[] = [
  "days",
  "weeks",
  "months",
];

export type GanttRailBounds = {
  minPx: number;
  maxPx: number;
  defaultPx: number;
};

export type GanttRailColumns = {
  showNumber: boolean;
  showAssignee: boolean;
  showDuration: boolean;
};

export function getNextGanttZoom(
  current: GanttZoom,
  direction: "in" | "out",
): GanttZoom {
  const index = GANTT_ZOOM_ORDER.indexOf(current);
  if (index === -1) return current;
  if (direction === "in") {
    return GANTT_ZOOM_ORDER[Math.max(0, index - 1)];
  }
  return GANTT_ZOOM_ORDER[Math.min(GANTT_ZOOM_ORDER.length - 1, index + 1)];
}

export function getGanttRailBounds(
  containerWidthPx: number,
  isCompact: boolean,
): GanttRailBounds {
  const safeWidth =
    Number.isFinite(containerWidthPx) && containerWidthPx > 0
      ? containerWidthPx
      : isCompact
        ? 390
        : 1024;

  if (isCompact) {
    const minPx = 136;
    const maxPx = Math.max(minPx, Math.min(260, Math.floor(safeWidth * 0.38)));
    const defaultPx = Math.min(196, maxPx);
    return { minPx, maxPx, defaultPx };
  }

  const minPx = 160;
  const maxPx = Math.max(200, Math.min(560, Math.floor(safeWidth * 0.55)));
  const defaultPx =
    safeWidth < 940
      ? Math.min(288, Math.floor(safeWidth * 0.35))
      : Math.min(430, Math.floor(safeWidth * 0.37));

  return {
    minPx,
    maxPx,
    defaultPx: Math.max(minPx, Math.min(defaultPx, maxPx)),
  };
}

export function clampGanttRailWidth(
  widthPx: number,
  containerWidthPx: number,
  isCompact: boolean,
): number {
  const { minPx, maxPx, defaultPx } = getGanttRailBounds(
    containerWidthPx,
    isCompact,
  );
  if (!Number.isFinite(widthPx)) return defaultPx;
  return Math.round(Math.max(minPx, Math.min(widthPx, maxPx)));
}

export function resolveGanttRailColumns(
  railWidthPx: number,
  isCompact: boolean,
): GanttRailColumns {
  if (isCompact) {
    return {
      showNumber: false,
      showAssignee: false,
      showDuration: false,
    };
  }

  return {
    showNumber: railWidthPx >= 240,
    showDuration: railWidthPx >= 340,
    showAssignee: railWidthPx >= 410,
  };
}

export function readStoredBoolean(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "true") return true;
    if (raw === "false") return false;
    return fallback;
  } catch {
    return fallback;
  }
}

function writeStoredBoolean(key: string, value: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value ? "true" : "false");
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

export function readStoredNumber(key: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredNumber(key: string, value: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, String(Math.round(value)));
  } catch {
    // Ignore storage errors.
  }
}

function removeStoredValue(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

export function useGanttLayout(
  scrollContainerRef: RefObject<HTMLDivElement | null>,
  hasTimeline = true,
) {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024,
  );
  const isCompact = viewportWidth < GANTT_COMPACT_BREAKPOINT_PX;

  const [containerWidthPx, setContainerWidthPx] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024,
  );

  const [isTaskRailOpen, setIsTaskRailOpenState] = useState<boolean>(() =>
    readStoredBoolean(
      isCompact
        ? GANTT_STORAGE_KEYS.railOpenCompact
        : GANTT_STORAGE_KEYS.railOpenWide,
      !isCompact,
    ),
  );

  const [storedRailWidthPx, setStoredRailWidthPx] = useState<number | null>(
    () => readStoredNumber(GANTT_STORAGE_KEYS.railWidthPx),
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleResize = () => {
      setViewportWidth(window.innerWidth);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setIsTaskRailOpenState(
      readStoredBoolean(
        isCompact
          ? GANTT_STORAGE_KEYS.railOpenCompact
          : GANTT_STORAGE_KEYS.railOpenWide,
        !isCompact,
      ),
    );
  }, [isCompact]);

  useEffect(() => {
    const element = scrollContainerRef.current;
    if (!element) {
      setContainerWidthPx(viewportWidth);
      return;
    }

    const measure = () => {
      if (element.clientWidth > 0) {
        setContainerWidthPx(element.clientWidth);
      } else {
        setContainerWidthPx(viewportWidth);
      }
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scrollContainerRef, viewportWidth, hasTimeline]);

  const setTaskRailOpen = useCallback(
    (next: boolean) => {
      setIsTaskRailOpenState(next);
      writeStoredBoolean(
        isCompact
          ? GANTT_STORAGE_KEYS.railOpenCompact
          : GANTT_STORAGE_KEYS.railOpenWide,
        next,
      );
    },
    [isCompact],
  );

  const toggleTaskRail = useCallback(() => {
    setIsTaskRailOpenState((prev) => {
      const next = !prev;
      writeStoredBoolean(
        isCompact
          ? GANTT_STORAGE_KEYS.railOpenCompact
          : GANTT_STORAGE_KEYS.railOpenWide,
        next,
      );
      return next;
    });
  }, [isCompact]);

  const bounds = useMemo(
    () => getGanttRailBounds(containerWidthPx, isCompact),
    [containerWidthPx, isCompact],
  );

  const clampedRailWidthPx = useMemo(
    () =>
      clampGanttRailWidth(
        storedRailWidthPx ?? bounds.defaultPx,
        containerWidthPx,
        isCompact,
      ),
    [storedRailWidthPx, bounds.defaultPx, containerWidthPx, isCompact],
  );

  const setRailWidthPx = useCallback(
    (nextWidthPx: number) => {
      const clamped = clampGanttRailWidth(
        nextWidthPx,
        containerWidthPx,
        isCompact,
      );
      setStoredRailWidthPx(clamped);
      writeStoredNumber(GANTT_STORAGE_KEYS.railWidthPx, clamped);
    },
    [containerWidthPx, isCompact],
  );

  const resetRailWidth = useCallback(() => {
    setStoredRailWidthPx(null);
    removeStoredValue(GANTT_STORAGE_KEYS.railWidthPx);
  }, []);

  const showTaskRail = isTaskRailOpen;
  const effectiveRailWidthPx = showTaskRail ? clampedRailWidthPx : 0;

  const railColumns = useMemo(
    () => resolveGanttRailColumns(clampedRailWidthPx, isCompact),
    [clampedRailWidthPx, isCompact],
  );

  return {
    isCompact,
    showTaskRail,
    setTaskRailOpen,
    toggleTaskRail,
    containerWidthPx,
    minRailWidthPx: bounds.minPx,
    maxRailWidthPx: bounds.maxPx,
    defaultRailWidthPx: bounds.defaultPx,
    effectiveRailWidthPx,
    setRailWidthPx,
    resetRailWidth,
    railColumns,
  };
}
