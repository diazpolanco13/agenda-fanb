import { type RefObject, useEffect, useRef } from "react";

type UseGanttPinchZoomOptions = {
  onZoomIn: () => void;
  onZoomOut: () => void;
  enabled?: boolean;
};

function getTouchDistance(t1: Touch, t2: Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

export function useGanttPinchZoom(
  containerRef: RefObject<HTMLDivElement | null>,
  { onZoomIn, onZoomOut, enabled = true }: UseGanttPinchZoomOptions,
) {
  const callbacksRef = useRef({ onZoomIn, onZoomOut });
  callbacksRef.current = { onZoomIn, onZoomOut };

  useEffect(() => {
    const element = containerRef.current;
    if (!element || !enabled) return;

    let initialDistance: number | null = null;

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        initialDistance = getTouchDistance(event.touches[0], event.touches[1]);
      } else {
        initialDistance = null;
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 2) {
        initialDistance = null;
        return;
      }

      event.preventDefault();
      const distance = getTouchDistance(event.touches[0], event.touches[1]);
      if (!initialDistance || initialDistance <= 0) {
        initialDistance = distance;
        return;
      }

      const ratio = distance / initialDistance;
      if (ratio >= 1.25) {
        initialDistance = distance;
        callbacksRef.current.onZoomIn();
      } else if (ratio <= 0.8) {
        initialDistance = distance;
        callbacksRef.current.onZoomOut();
      }
    };

    const reset = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        initialDistance = null;
      }
    };

    element.addEventListener("touchstart", handleTouchStart, { passive: true });
    element.addEventListener("touchmove", handleTouchMove, { passive: false });
    element.addEventListener("touchend", reset, { passive: true });
    element.addEventListener("touchcancel", reset, { passive: true });

    return () => {
      element.removeEventListener("touchstart", handleTouchStart);
      element.removeEventListener("touchmove", handleTouchMove);
      element.removeEventListener("touchend", reset);
      element.removeEventListener("touchcancel", reset);
    };
  }, [containerRef, enabled]);
}
