import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  clampGanttRailWidth,
  GANTT_STORAGE_KEYS,
  getGanttRailBounds,
  getNextGanttZoom,
  readStoredBoolean,
  readStoredNumber,
  resolveGanttRailColumns,
} from "./use-gantt-layout";

describe("use-gantt-layout helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("steps zoom levels in and out cleanly", () => {
    expect(getNextGanttZoom("months", "in")).toBe("weeks");
    expect(getNextGanttZoom("weeks", "in")).toBe("days");
    expect(getNextGanttZoom("days", "in")).toBe("days");

    expect(getNextGanttZoom("days", "out")).toBe("weeks");
    expect(getNextGanttZoom("weeks", "out")).toBe("months");
    expect(getNextGanttZoom("months", "out")).toBe("months");
  });

  it("caps compact rail width to <= 38% of container width so timeline keeps >= 62%", () => {
    const phoneBounds = getGanttRailBounds(390, true);
    expect(phoneBounds.minPx).toBe(136);
    expect(phoneBounds.maxPx).toBeLessThanOrEqual(Math.floor(390 * 0.38));
    expect(clampGanttRailWidth(320, 390, true)).toBe(phoneBounds.maxPx);
    expect(clampGanttRailWidth(80, 390, true)).toBe(136);

    const tabletBounds = getGanttRailBounds(820, true);
    expect(tabletBounds.maxPx).toBe(260);
    expect(tabletBounds.defaultPx).toBe(196);
    expect(tabletBounds.maxPx / 820).toBeLessThanOrEqual(0.38);
  });

  it("calculates wide rail bounds and falls back safely for zero container width", () => {
    const jsdomWide = getGanttRailBounds(0, false);
    expect(jsdomWide.minPx).toBe(160);
    expect(jsdomWide.maxPx).toBe(560);
    expect(jsdomWide.defaultPx).toBe(Math.floor(1024 * 0.37));

    const desktopBounds = getGanttRailBounds(1152, false);
    expect(desktopBounds.defaultPx).toBe(Math.floor(1152 * 0.37));
    expect(clampGanttRailWidth(900, 1152, false)).toBe(560);
    expect(clampGanttRailWidth(100, 1152, false)).toBe(160);
  });

  it("resolves visible columns progressively based on rail width and compact mode", () => {
    expect(resolveGanttRailColumns(260, true)).toEqual({
      showNumber: false,
      showAssignee: false,
      showDuration: false,
    });

    expect(resolveGanttRailColumns(200, false)).toEqual({
      showNumber: false,
      showAssignee: false,
      showDuration: false,
    });

    expect(resolveGanttRailColumns(280, false)).toEqual({
      showNumber: true,
      showAssignee: false,
      showDuration: false,
    });

    expect(resolveGanttRailColumns(360, false)).toEqual({
      showNumber: true,
      showAssignee: false,
      showDuration: true,
    });

    expect(resolveGanttRailColumns(426, false)).toEqual({
      showNumber: true,
      showAssignee: true,
      showDuration: true,
    });
  });

  it("reads stored boolean and number values safely from localStorage", () => {
    expect(readStoredBoolean(GANTT_STORAGE_KEYS.railOpenCompact, false)).toBe(
      false,
    );
    window.localStorage.setItem(GANTT_STORAGE_KEYS.railOpenCompact, "true");
    expect(readStoredBoolean(GANTT_STORAGE_KEYS.railOpenCompact, false)).toBe(
      true,
    );

    expect(readStoredNumber(GANTT_STORAGE_KEYS.railWidthPx)).toBeNull();
    window.localStorage.setItem(GANTT_STORAGE_KEYS.railWidthPx, "312");
    expect(readStoredNumber(GANTT_STORAGE_KEYS.railWidthPx)).toBe(312);
    window.localStorage.setItem(GANTT_STORAGE_KEYS.railWidthPx, "invalid");
    expect(readStoredNumber(GANTT_STORAGE_KEYS.railWidthPx)).toBeNull();
  });
});
