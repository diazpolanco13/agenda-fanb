import { Search, SlidersHorizontal, X } from "lucide-react";
import type * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { SavedFilter } from "@/fetchers/user/saved-filters";
import {
  useCreateSavedFilter,
  useDeleteSavedFilter,
  useSavedFilters,
} from "@/hooks/queries/user/use-saved-filters";
import { toast } from "@/lib/toast";
import {
  countActivePanelFilters,
  DEFAULT_MY_TASKS_FILTERS,
  hasActiveFilters,
  type MyTasksFilterState,
  type MyTasksGroupBy,
  type MyTasksScope,
  type MyTasksViewMode,
  type TaskLike,
} from "./my-tasks-filters";
import {
  type FilterOptionItem,
  MyTasksFiltersPanel,
  type UnitFilterOptionItem,
} from "./my-tasks-filters-panel";

type MyTasksFilterBarProps = {
  workspaceId: string;
  scope: MyTasksScope;
  viewMode: MyTasksViewMode;
  groupBy: MyTasksGroupBy;
  onGroupByChange: (groupBy: MyTasksGroupBy) => void;
  filters: MyTasksFilterState;
  onFiltersChange: (next: MyTasksFilterState) => void;
  tasks: readonly TaskLike[];
  workspaces?: ReadonlyArray<FilterOptionItem>;
  unidades?: ReadonlyArray<UnitFilterOptionItem>;
};

const GROUP_BY_OPTIONS: ReadonlyArray<{
  value: MyTasksGroupBy;
  label: string;
}> = [
  { value: "dueDate", label: "Fecha" },
  { value: "granUnidad", label: "Gran Unidad" },
  { value: "project", label: "Proyecto" },
  { value: "priority", label: "Prioridad" },
  { value: "status", label: "Estado" },
];

const PRIORITY_OPTIONS: ReadonlyArray<FilterOptionItem> = [
  { id: "all", name: "Todas las prioridades" },
  { id: "urgent", name: "Urgente" },
  { id: "high", name: "Alta" },
  { id: "medium", name: "Media" },
  { id: "low", name: "Baja" },
  { id: "no-priority", name: "Sin prioridad" },
];

const COMPACT_FILTERS_QUERY = "(max-width: 1023px)";

function useIsCompactFiltersViewport() {
  const [isCompact, setIsCompact] = useState(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return false;
    }
    return window.matchMedia(COMPACT_FILTERS_QUERY).matches;
  });

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mql = window.matchMedia(COMPACT_FILTERS_QUERY);
    const update = () => setIsCompact(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  return isCompact;
}

type ActiveChip = {
  key: string;
  label: string;
  onRemove: () => void;
};

export function MyTasksFilterBar({
  workspaceId,
  scope,
  viewMode,
  groupBy,
  onGroupByChange,
  filters,
  onFiltersChange,
  tasks,
  workspaces = [],
  unidades = [],
}: MyTasksFilterBarProps) {
  const filterScope = scope === "delegated" ? "delegated" : "my-tasks";
  const { data: savedFilters = [] } = useSavedFilters(workspaceId, filterScope);
  const { mutateAsync: createFilter, isPending: savingFilter } =
    useCreateSavedFilter();
  const { mutateAsync: deleteFilter } = useDeleteSavedFilter(workspaceId);
  const [panelOpen, setPanelOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const isCompactViewport = useIsCompactFiltersViewport();

  const projects = useMemo(() => {
    const map = new Map<string, string>();
    for (const task of tasks) {
      map.set(task.projectId, task.projectName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [tasks]);

  const statuses = useMemo(() => {
    const map = new Map<string, string>();
    for (const task of tasks) {
      map.set(task.status, task.statusName ?? task.status);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [tasks]);

  const labels = useMemo(() => {
    const map = new Map<string, string>();
    for (const task of tasks) {
      for (const label of task.labels) {
        map.set(label.name, label.name);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [tasks]);

  const unitOptions = useMemo<UnitFilterOptionItem[]>(() => {
    const map = new Map<string, UnitFilterOptionItem>();
    for (const u of unidades) {
      map.set(u.id, u);
    }
    for (const task of tasks) {
      for (const u of task.unidades ?? []) {
        if (!map.has(u.granUnidadId)) {
          map.set(u.granUnidadId, {
            id: u.granUnidadId,
            sigla: u.sigla,
            nombre: u.nombre,
            color: u.color,
          });
        }
      }
    }
    return [...map.values()];
  }, [unidades, tasks]);

  const active = hasActiveFilters(filters);
  const panelFilterCount = countActivePanelFilters(filters);

  const clearAllFilters = () => {
    onFiltersChange({
      ...DEFAULT_MY_TASKS_FILTERS,
      segment: filters.segment,
    });
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    try {
      await createFilter({
        workspaceId,
        scope: filterScope,
        name: trimmed,
        filters: { ...filters, groupBy, viewMode },
      });
      toast.success(`Filtro guardado: ${trimmed}`);
      setPresetName("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo guardar el filtro",
      );
    }
  };

  const applySavedFilter = (item: SavedFilter) => {
    const raw = item.filters as Partial<MyTasksFilterState> & {
      groupBy?: MyTasksGroupBy;
    };
    onFiltersChange({
      ...DEFAULT_MY_TASKS_FILTERS,
      search: typeof raw.search === "string" ? raw.search : "",
      projectId: typeof raw.projectId === "string" ? raw.projectId : "all",
      priority: typeof raw.priority === "string" ? raw.priority : "all",
      status: typeof raw.status === "string" ? raw.status : "all",
      labelId: typeof raw.labelId === "string" ? raw.labelId : "all",
      granUnidadId:
        typeof raw.granUnidadId === "string" ? raw.granUnidadId : "all",
      allWorkspaces: Boolean(raw.allWorkspaces),
      workspaceFilterId:
        typeof raw.workspaceFilterId === "string"
          ? raw.workspaceFilterId
          : "all",
      segment: raw.segment ?? "all",
    });
    if (raw.groupBy) {
      onGroupByChange(raw.groupBy);
    }
    setPanelOpen(false);
  };

  const handleDeleteSavedFilter = (id: string) => {
    void deleteFilter(id).catch(() =>
      toast.error("No se pudo eliminar el filtro"),
    );
  };

  const activeChips = useMemo<ActiveChip[]>(() => {
    const chips: ActiveChip[] = [];

    if (filters.search.trim()) {
      chips.push({
        key: "search",
        label: `Búsqueda: ${filters.search.trim()}`,
        onRemove: () => onFiltersChange({ ...filters, search: "" }),
      });
    }

    if (filters.projectId !== "all") {
      const name =
        projects.find((p) => p.id === filters.projectId)?.name ??
        filters.projectId;
      chips.push({
        key: "project",
        label: `Proyecto: ${name}`,
        onRemove: () => onFiltersChange({ ...filters, projectId: "all" }),
      });
    }

    if (filters.priority !== "all") {
      const name =
        PRIORITY_OPTIONS.find((p) => p.id === filters.priority)?.name ??
        filters.priority;
      chips.push({
        key: "priority",
        label: `Prioridad: ${name}`,
        onRemove: () => onFiltersChange({ ...filters, priority: "all" }),
      });
    }

    if (filters.status !== "all") {
      const name =
        statuses.find((s) => s.id === filters.status)?.name ?? filters.status;
      chips.push({
        key: "status",
        label: `Estado: ${name}`,
        onRemove: () => onFiltersChange({ ...filters, status: "all" }),
      });
    }

    if (filters.granUnidadId !== "all") {
      const label =
        filters.granUnidadId === "__none__"
          ? "Sin unidad"
          : (unitOptions.find((u) => u.id === filters.granUnidadId)?.sigla ??
            filters.granUnidadId);
      chips.push({
        key: "granUnidad",
        label: `Unidad: ${label}`,
        onRemove: () => onFiltersChange({ ...filters, granUnidadId: "all" }),
      });
    }

    if (filters.labelId !== "all") {
      chips.push({
        key: "label",
        label: `Etiqueta: ${filters.labelId}`,
        onRemove: () => onFiltersChange({ ...filters, labelId: "all" }),
      });
    }

    if (filters.allWorkspaces || filters.workspaceFilterId !== "all") {
      const label =
        filters.workspaceFilterId === "all"
          ? "Todos los espacios"
          : (workspaces.find((w) => w.id === filters.workspaceFilterId)?.name ??
            "Otro espacio");
      chips.push({
        key: "workspace",
        label: `Espacio: ${label}`,
        onRemove: () =>
          onFiltersChange({
            ...filters,
            allWorkspaces: false,
            workspaceFilterId: "all",
          }),
      });
    }

    return chips;
  }, [filters, onFiltersChange, projects, statuses, unitOptions, workspaces]);

  const triggerButton = (
    <Button
      type="button"
      variant={panelFilterCount > 0 ? "secondary" : "outline"}
      size="sm"
      data-testid="my-tasks-filters-trigger"
      aria-label={
        panelFilterCount > 0
          ? `Filtros (${panelFilterCount} activos)`
          : "Filtros"
      }
      className="h-11 min-h-11 shrink-0 gap-1.5 whitespace-nowrap px-3 text-xs font-medium xl:h-8 xl:min-h-8"
    >
      <SlidersHorizontal className="size-4 xl:size-3.5" />
      <span>Filtros</span>
      {panelFilterCount > 0 && (
        <span
          data-testid="my-tasks-filters-count"
          className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums text-primary-foreground"
        >
          {panelFilterCount}
        </span>
      )}
    </Button>
  );

  const panelContent = (
    <MyTasksFiltersPanel
      scope={scope}
      viewMode={viewMode}
      groupBy={groupBy}
      onGroupByChange={onGroupByChange}
      filters={filters}
      onFiltersChange={onFiltersChange}
      projects={projects}
      statuses={statuses}
      labels={labels}
      unidades={unitOptions}
      workspaces={workspaces}
      savedFilters={savedFilters}
      savingFilter={savingFilter}
      presetName={presetName}
      onPresetNameChange={setPresetName}
      onSavePreset={handleSavePreset}
      onApplySavedFilter={applySavedFilter}
      onDeleteSavedFilter={handleDeleteSavedFilter}
      priorityOptions={PRIORITY_OPTIONS}
      groupByOptions={GROUP_BY_OPTIONS}
    />
  );

  return (
    <div className="flex flex-col gap-2 border-border/60 border-b bg-background px-4 py-2 sm:px-5">
      <div className="flex flex-nowrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-3 z-10 size-4 text-muted-foreground xl:size-3.5" />
          <Input
            type="search"
            value={filters.search}
            onChange={(e) =>
              onFiltersChange({ ...filters, search: e.target.value })
            }
            placeholder="Buscar por título, código, proyecto..."
            aria-label="Buscar tareas"
            className="h-11 min-h-11 items-center pl-8 text-sm xl:h-8 xl:min-h-8 xl:text-xs"
          />
        </div>

        {isCompactViewport ? (
          <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
            <SheetTrigger render={triggerButton} />
            <SheetPopup side="right" data-testid="my-tasks-filters-sheet">
              <SheetHeader>
                <SheetTitle>Filtros</SheetTitle>
                <SheetDescription className="sr-only">
                  Filtra, agrupa y guarda vistas de tus tareas
                </SheetDescription>
              </SheetHeader>
              <SheetPanel>{panelContent}</SheetPanel>
              <SheetFooter>
                {active && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={clearAllFilters}
                    className="min-h-11 whitespace-nowrap"
                  >
                    Limpiar todo
                  </Button>
                )}
                <SheetClose
                  render={
                    <Button
                      type="button"
                      className="min-h-11 whitespace-nowrap"
                    />
                  }
                >
                  Listo
                </SheetClose>
              </SheetFooter>
            </SheetPopup>
          </Sheet>
        ) : (
          <Popover open={panelOpen} onOpenChange={setPanelOpen}>
            <PopoverTrigger render={triggerButton} />
            <PopoverContent
              align="end"
              data-testid="my-tasks-filters-popover"
              className="w-[23rem] max-w-[calc(100vw-2rem)] p-0"
            >
              <div className="flex items-center justify-between border-border/60 border-b px-4 py-2.5">
                <span className="text-xs font-semibold text-foreground">
                  Filtros
                </span>
                {active && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearAllFilters}
                    className="h-11 min-h-11 whitespace-nowrap px-2 text-xs text-muted-foreground xl:h-7 xl:min-h-7"
                  >
                    Limpiar todo
                  </Button>
                )}
              </div>
              <div className="max-h-[min(74vh,34rem)] overflow-y-auto p-4">
                {panelContent}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {activeChips.length > 0 && (
        <div
          aria-label="Filtros activos"
          data-testid="my-tasks-active-chips"
          className="flex flex-wrap items-center gap-1.5"
        >
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              data-testid={`filter-chip-${chip.key}`}
              aria-label={`Quitar filtro ${chip.label}`}
              onClick={chip.onRemove}
              className="inline-flex min-h-11 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border/80 bg-muted/50 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:min-h-7 xl:px-2.5 xl:py-0.5"
            >
              <span className="max-w-52 truncate">{chip.label}</span>
              <X className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          ))}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="my-tasks-clear-filters"
            onClick={clearAllFilters}
            className="h-11 min-h-11 shrink-0 gap-1 whitespace-nowrap px-2.5 text-xs text-muted-foreground xl:h-7 xl:min-h-7"
          >
            <X className="size-3.5" />
            <span>Limpiar todo</span>
          </Button>
        </div>
      )}
    </div>
  );
}
