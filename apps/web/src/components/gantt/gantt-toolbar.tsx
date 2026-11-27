import { addDays, format } from "date-fns";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  FileSpreadsheet,
  MoreHorizontal,
  PanelLeft,
  PanelLeftClose,
  Printer,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { type GanttZoom, parseTaskDate } from "./timeline";

export type GanttColorMode = "group" | "status" | "priority" | "assignee";

type GanttTimelineInfo = {
  rangeStart: Date;
  minimumStart: Date;
  maximumStart: Date;
  windowDays: number;
  hasPrevious: boolean;
  hasNext: boolean;
};

type GanttToolbarProps = {
  isCompact: boolean;
  showTaskRail: boolean;
  onToggleTaskRail: () => void;
  hasParents: boolean;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  colorMode: GanttColorMode;
  onColorModeChange: (mode: GanttColorMode) => void;
  activeZoom: GanttZoom;
  onZoomChange: (zoom: GanttZoom) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  timeline: GanttTimelineInfo | null;
  onShowDate: (date: Date) => void;
  onJumpToToday: () => void;
  canJumpToToday: boolean;
  onExportCsv: () => void;
  onPrint: () => void;
};

const COLOR_MODES: readonly GanttColorMode[] = [
  "group",
  "status",
  "priority",
  "assignee",
];

const ZOOM_OPTIONS: readonly GanttZoom[] = ["days", "weeks", "months"];

export function GanttToolbar({
  isCompact,
  showTaskRail,
  onToggleTaskRail,
  hasParents,
  onExpandAll,
  onCollapseAll,
  colorMode,
  onColorModeChange,
  activeZoom,
  onZoomChange,
  onZoomIn,
  onZoomOut,
  timeline,
  onShowDate,
  onJumpToToday,
  canJumpToToday,
  onExportCsv,
  onPrint,
}: GanttToolbarProps) {
  const { t } = useTranslation();

  const canZoomIn = activeZoom !== "days";
  const canZoomOut = activeZoom !== "months";

  return (
    <div
      data-testid="gantt-toolbar"
      className="border-b border-border/60 px-2 py-1 print:hidden sm:px-3 xl:py-1.5"
    >
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 xl:min-h-8">
        <Button
          variant="outline"
          size="icon-sm"
          className="size-11 shrink-0 border-border/70 touch-manipulation xl:size-8"
          aria-pressed={showTaskRail}
          aria-label={
            showTaskRail
              ? t("tasks:gantt.hideTasks")
              : t("tasks:gantt.showTasks")
          }
          title={
            showTaskRail
              ? t("tasks:gantt.hideTasks")
              : t("tasks:gantt.showTasks")
          }
          data-testid="gantt-toggle-rail"
          onClick={onToggleTaskRail}
        >
          {showTaskRail ? (
            <PanelLeftClose className="size-4" />
          ) : (
            <PanelLeft className="size-4" />
          )}
        </Button>

        {!isCompact && (
          <>
            <Button
              variant="outline"
              size="icon-sm"
              className="size-11 shrink-0 border-border/70 touch-manipulation xl:size-8"
              aria-label={t("tasks:gantt.expandAll")}
              title={t("tasks:gantt.expandAll")}
              disabled={!hasParents}
              onClick={onExpandAll}
            >
              <ChevronsUpDown className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              className="size-11 shrink-0 border-border/70 touch-manipulation xl:size-8"
              aria-label={t("tasks:gantt.collapseAll")}
              title={t("tasks:gantt.collapseAll")}
              disabled={!hasParents}
              onClick={onCollapseAll}
            >
              <ChevronsDownUp className="size-4" />
            </Button>

            <div className="hidden items-center gap-1.5 xl:flex">
              <span className="hidden text-xs text-muted-foreground 2xl:inline">
                {t("tasks:gantt.colorBy")}:
              </span>
              <Select
                value={colorMode}
                onValueChange={(value) => {
                  if (value) onColorModeChange(value as GanttColorMode);
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label={t("tasks:gantt.colorBy")}
                  title={t("tasks:gantt.colorBy")}
                  className="h-8 min-h-8 w-[8.5rem] text-xs"
                >
                  <SelectValue>
                    {(value: GanttColorMode | null) =>
                      t(`tasks:gantt.colorMode.${value ?? "group"}`)
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  {COLOR_MODES.map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {t(`tasks:gantt.colorMode.${mode}`)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
          </>
        )}

        {isCompact && (
          <div
            role="group"
            aria-label="Zoom"
            className="inline-flex shrink-0 items-center rounded-md border border-border bg-muted/40 p-0.5"
          >
            {ZOOM_OPTIONS.map((zoomOption) => {
              const labelKey =
                zoomOption === "days"
                  ? "tasks:gantt.zoomDays"
                  : zoomOption === "weeks"
                    ? "tasks:gantt.zoomWeeks"
                    : "tasks:gantt.zoomMonths";
              const selected = activeZoom === zoomOption;
              return (
                <button
                  key={zoomOption}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onZoomChange(zoomOption)}
                  className={cn(
                    "min-h-11 min-w-11 whitespace-nowrap rounded-xs px-2 text-xs font-medium transition-colors touch-manipulation",
                    selected
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(labelKey)}
                </button>
              );
            })}
          </div>
        )}

        {isCompact && (
          <div className="hidden shrink-0 items-center gap-1 sm:flex">
            <Button
              variant="outline"
              size="icon-sm"
              className="size-11 touch-manipulation"
              aria-label={t("tasks:gantt.zoomOut")}
              title={t("tasks:gantt.zoomOut")}
              disabled={!canZoomOut}
              onClick={onZoomOut}
            >
              <ZoomOut className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              className="size-11 touch-manipulation"
              aria-label={t("tasks:gantt.zoomIn")}
              title={t("tasks:gantt.zoomIn")}
              disabled={!canZoomIn}
              onClick={onZoomIn}
            >
              <ZoomIn className="size-4" />
            </Button>
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {!isCompact && (
            <>
              <Button
                variant="outline"
                size="icon-sm"
                className="hidden size-8 touch-manipulation xl:inline-flex"
                aria-label={t("tasks:gantt.zoomOut")}
                title={t("tasks:gantt.zoomOut")}
                disabled={!canZoomOut}
                onClick={onZoomOut}
              >
                <ZoomOut className="size-4" />
              </Button>

              <div
                role="group"
                aria-label="Zoom"
                className="inline-flex shrink-0 items-center rounded-md border border-border bg-muted/40 p-0.5"
              >
                {ZOOM_OPTIONS.map((zoomOption) => {
                  const labelKey =
                    zoomOption === "days"
                      ? "tasks:gantt.zoomDays"
                      : zoomOption === "weeks"
                        ? "tasks:gantt.zoomWeeks"
                        : "tasks:gantt.zoomMonths";
                  const selected = activeZoom === zoomOption;
                  return (
                    <button
                      key={zoomOption}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onZoomChange(zoomOption)}
                      className={cn(
                        "min-h-11 min-w-11 whitespace-nowrap rounded-xs px-2 text-xs font-medium transition-colors touch-manipulation xl:min-h-0 xl:min-w-0 xl:h-7 xl:px-2.5",
                        selected
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t(labelKey)}
                    </button>
                  );
                })}
              </div>

              <Button
                variant="outline"
                size="icon-sm"
                className="hidden size-8 touch-manipulation xl:inline-flex"
                aria-label={t("tasks:gantt.zoomIn")}
                title={t("tasks:gantt.zoomIn")}
                disabled={!canZoomIn}
                onClick={onZoomIn}
              >
                <ZoomIn className="size-4" />
              </Button>

              {timeline && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="size-11 touch-manipulation xl:size-8"
                    aria-label={t("tasks:gantt.previousPeriod")}
                    disabled={!timeline.hasPrevious}
                    onClick={() =>
                      onShowDate(
                        addDays(timeline.rangeStart, -timeline.windowDays),
                      )
                    }
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <input
                    type="date"
                    aria-label={t("tasks:gantt.periodStart")}
                    className="h-11 min-h-11 w-[8.25rem] min-w-0 rounded-md border border-border bg-background px-2 text-xs xl:h-8 xl:min-h-8 xl:w-[8.25rem]"
                    min={format(timeline.minimumStart, "yyyy-MM-dd")}
                    max={format(timeline.maximumStart, "yyyy-MM-dd")}
                    value={format(timeline.rangeStart, "yyyy-MM-dd")}
                    onChange={(event) => {
                      const date = parseTaskDate(event.target.value);
                      if (date) onShowDate(date);
                    }}
                  />
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="size-11 touch-manipulation xl:size-8"
                    aria-label={t("tasks:gantt.nextPeriod")}
                    disabled={!timeline.hasNext}
                    onClick={() =>
                      onShowDate(
                        addDays(timeline.rangeStart, timeline.windowDays),
                      )
                    }
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              )}
            </>
          )}

          <Button
            variant="outline"
            size="xs"
            className="min-h-11 min-w-11 shrink-0 whitespace-nowrap px-2.5 touch-manipulation xl:h-8 xl:min-h-8 xl:min-w-0"
            aria-label={t("tasks:gantt.jumpToToday")}
            onClick={onJumpToToday}
            disabled={!canJumpToToday}
          >
            <Calendar className="hidden size-3.5 sm:inline" />
            <span>{t("tasks:gantt.todayShort")}</span>
          </Button>

          {!isCompact && (
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="xs"
                    className="hidden h-8 min-h-8 shrink-0 whitespace-nowrap px-2.5 xl:inline-flex"
                  >
                    <Download className="size-3.5" />
                    <span>{t("tasks:gantt.export")}</span>
                  </Button>
                }
              />
              <MenuPopup align="end">
                <MenuItem onClick={onExportCsv}>
                  <FileSpreadsheet className="size-4" />
                  {t("tasks:gantt.exportCsv")}
                </MenuItem>
                <MenuItem onClick={onPrint}>
                  <Printer className="size-4" />
                  {t("tasks:gantt.exportPrint")}
                </MenuItem>
              </MenuPopup>
            </Menu>
          )}

          <Popover>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  data-testid="gantt-more-menu"
                  aria-label={t("tasks:gantt.moreActions")}
                  title={t("tasks:gantt.moreActions")}
                  className={cn(
                    "size-11 shrink-0 touch-manipulation",
                    !isCompact && "xl:hidden",
                  )}
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              }
            />
            <PopoverPopup align="end" className="w-72 p-2">
              <div className="flex flex-col gap-2">
                {isCompact && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 justify-start text-xs"
                      disabled={!hasParents}
                      onClick={onExpandAll}
                    >
                      <ChevronsUpDown className="size-3.5 shrink-0" />
                      <span className="truncate">
                        {t("tasks:gantt.expandAll")}
                      </span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 justify-start text-xs"
                      disabled={!hasParents}
                      onClick={onCollapseAll}
                    >
                      <ChevronsDownUp className="size-3.5 shrink-0" />
                      <span className="truncate">
                        {t("tasks:gantt.collapseAll")}
                      </span>
                    </Button>
                  </div>
                )}

                <div
                  className={cn(
                    "grid grid-cols-2 gap-1.5",
                    isCompact ? "sm:hidden" : "",
                  )}
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 justify-start text-xs"
                    disabled={!canZoomOut}
                    onClick={onZoomOut}
                  >
                    <ZoomOut className="size-3.5 shrink-0" />
                    <span className="truncate">{t("tasks:gantt.zoomOut")}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 justify-start text-xs"
                    disabled={!canZoomIn}
                    onClick={onZoomIn}
                  >
                    <ZoomIn className="size-3.5 shrink-0" />
                    <span className="truncate">{t("tasks:gantt.zoomIn")}</span>
                  </Button>
                </div>

                <div className="border-t border-border/60 pt-2">
                  <div className="mb-1 px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    {t("tasks:gantt.colorBy")}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {COLOR_MODES.map((mode) => {
                      const active = colorMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onColorModeChange(mode)}
                          className={cn(
                            "flex min-h-11 items-center justify-between gap-1 rounded-md px-2 text-left text-xs transition-colors",
                            active
                              ? "bg-accent font-medium text-accent-foreground"
                              : "hover:bg-accent/60",
                          )}
                        >
                          <span className="truncate">
                            {t(`tasks:gantt.colorMode.${mode}`)}
                          </span>
                          {active && <Check className="size-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isCompact && timeline && (
                  <div className="border-t border-border/60 pt-2">
                    <div className="mb-1 px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      {t("tasks:gantt.period")}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        className="size-11 shrink-0"
                        aria-label={t("tasks:gantt.previousPeriod")}
                        disabled={!timeline.hasPrevious}
                        onClick={() =>
                          onShowDate(
                            addDays(timeline.rangeStart, -timeline.windowDays),
                          )
                        }
                      >
                        <ChevronLeft className="size-4" />
                      </Button>
                      <input
                        type="date"
                        aria-label={t("tasks:gantt.periodStart")}
                        className="h-11 min-h-11 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs"
                        min={format(timeline.minimumStart, "yyyy-MM-dd")}
                        max={format(timeline.maximumStart, "yyyy-MM-dd")}
                        value={format(timeline.rangeStart, "yyyy-MM-dd")}
                        onChange={(event) => {
                          const date = parseTaskDate(event.target.value);
                          if (date) onShowDate(date);
                        }}
                      />
                      <Button
                        variant="outline"
                        size="icon-sm"
                        className="size-11 shrink-0"
                        aria-label={t("tasks:gantt.nextPeriod")}
                        disabled={!timeline.hasNext}
                        onClick={() =>
                          onShowDate(
                            addDays(timeline.rangeStart, timeline.windowDays),
                          )
                        }
                      >
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1 border-t border-border/60 pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11 w-full justify-start text-xs"
                    onClick={onExportCsv}
                  >
                    <FileSpreadsheet className="size-4 shrink-0" />
                    {t("tasks:gantt.exportCsv")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11 w-full justify-start text-xs"
                    onClick={onPrint}
                  >
                    <Printer className="size-4 shrink-0" />
                    {t("tasks:gantt.exportPrint")}
                  </Button>
                </div>
              </div>
            </PopoverPopup>
          </Popover>
        </div>
      </div>
    </div>
  );
}
