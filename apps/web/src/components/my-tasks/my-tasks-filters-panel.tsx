import { Bookmark, BookmarkPlus, Trash2 } from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SavedFilter } from "@/fetchers/user/saved-filters";
import type {
  MyTasksFilterState,
  MyTasksGroupBy,
  MyTasksScope,
  MyTasksViewMode,
} from "./my-tasks-filters";

export type FilterOptionItem = { id: string; name: string };
export type UnitFilterOptionItem = {
  id: string;
  sigla: string;
  nombre: string;
  color: string;
};

type MyTasksFiltersPanelProps = {
  scope: MyTasksScope;
  viewMode: MyTasksViewMode;
  groupBy: MyTasksGroupBy;
  onGroupByChange: (groupBy: MyTasksGroupBy) => void;
  filters: MyTasksFilterState;
  onFiltersChange: (next: MyTasksFilterState) => void;
  projects: ReadonlyArray<FilterOptionItem>;
  statuses: ReadonlyArray<FilterOptionItem>;
  labels: ReadonlyArray<FilterOptionItem>;
  unidades: ReadonlyArray<UnitFilterOptionItem>;
  workspaces: ReadonlyArray<FilterOptionItem>;
  savedFilters: ReadonlyArray<SavedFilter>;
  savingFilter: boolean;
  presetName: string;
  onPresetNameChange: (name: string) => void;
  onSavePreset: (e: React.FormEvent) => void;
  onApplySavedFilter: (item: SavedFilter) => void;
  onDeleteSavedFilter: (id: string) => void;
  priorityOptions: ReadonlyArray<FilterOptionItem>;
  groupByOptions: ReadonlyArray<{ value: MyTasksGroupBy; label: string }>;
};

export function MyTasksFiltersPanel({
  scope,
  viewMode,
  groupBy,
  onGroupByChange,
  filters,
  onFiltersChange,
  projects,
  statuses,
  labels,
  unidades,
  workspaces,
  savedFilters,
  savingFilter,
  presetName,
  onPresetNameChange,
  onSavePreset,
  onApplySavedFilter,
  onDeleteSavedFilter,
  priorityOptions,
  groupByOptions,
}: MyTasksFiltersPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-medium text-muted-foreground">
            Proyecto
          </Label>
          <Select
            value={filters.projectId}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, projectId: value || "all" })
            }
          >
            <SelectTrigger
              size="sm"
              aria-label="Filtrar por proyecto"
              className="h-11 min-h-11 w-full min-w-0 text-xs xl:h-8 xl:min-h-8"
            >
              <SelectValue placeholder="Todos los proyectos">
                {filters.projectId === "all"
                  ? "Todos los proyectos"
                  : (projects.find((p) => p.id === filters.projectId)?.name ??
                    "Proyecto")}
              </SelectValue>
            </SelectTrigger>
            <SelectPopup>
              <SelectItem value="all">Todos los proyectos</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-medium text-muted-foreground">
            Prioridad
          </Label>
          <Select
            value={filters.priority}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, priority: value || "all" })
            }
          >
            <SelectTrigger
              size="sm"
              aria-label="Filtrar por prioridad"
              className="h-11 min-h-11 w-full min-w-0 text-xs xl:h-8 xl:min-h-8"
            >
              <SelectValue placeholder="Todas las prioridades">
                {filters.priority === "all"
                  ? "Todas las prioridades"
                  : (priorityOptions.find((p) => p.id === filters.priority)
                      ?.name ?? "Prioridad")}
              </SelectValue>
            </SelectTrigger>
            <SelectPopup>
              {priorityOptions.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-medium text-muted-foreground">
            Estado
          </Label>
          <Select
            value={filters.status}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, status: value || "all" })
            }
          >
            <SelectTrigger
              size="sm"
              aria-label="Filtrar por estado"
              className="h-11 min-h-11 w-full min-w-0 text-xs xl:h-8 xl:min-h-8"
            >
              <SelectValue placeholder="Todos los estados">
                {filters.status === "all"
                  ? "Todos los estados"
                  : (statuses.find((s) => s.id === filters.status)?.name ??
                    "Estado")}
              </SelectValue>
            </SelectTrigger>
            <SelectPopup>
              <SelectItem value="all">Todos los estados</SelectItem>
              {statuses.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>

        {unidades.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs font-medium text-muted-foreground">
              Gran Unidad
            </Label>
            <Select
              value={filters.granUnidadId}
              onValueChange={(value) =>
                onFiltersChange({ ...filters, granUnidadId: value || "all" })
              }
            >
              <SelectTrigger
                size="sm"
                aria-label="Filtrar por gran unidad"
                className="h-11 min-h-11 w-full min-w-0 text-xs xl:h-8 xl:min-h-8"
              >
                <SelectValue placeholder="Todas las unidades">
                  {filters.granUnidadId === "all"
                    ? "Todas las unidades"
                    : filters.granUnidadId === "__none__"
                      ? "Sin unidad asignada"
                      : (() => {
                          const found = unidades.find(
                            (u) => u.id === filters.granUnidadId,
                          );
                          return found
                            ? `${found.sigla} — ${found.nombre}`
                            : "Gran Unidad";
                        })()}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="all">Todas las unidades</SelectItem>
                <SelectItem value="__none__">Sin unidad asignada</SelectItem>
                {unidades.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: u.color }}
                      />
                      <span className="font-mono font-semibold">{u.sigla}</span>
                      <span>— {u.nombre}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        )}

        {labels.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs font-medium text-muted-foreground">
              Etiqueta
            </Label>
            <Select
              value={filters.labelId}
              onValueChange={(value) =>
                onFiltersChange({ ...filters, labelId: value || "all" })
              }
            >
              <SelectTrigger
                size="sm"
                aria-label="Filtrar por etiqueta"
                className="h-11 min-h-11 w-full min-w-0 text-xs xl:h-8 xl:min-h-8"
              >
                <SelectValue placeholder="Todas las etiquetas">
                  {filters.labelId === "all"
                    ? "Todas las etiquetas"
                    : filters.labelId}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="all">Todas las etiquetas</SelectItem>
                {labels.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        )}

        {workspaces.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs font-medium text-muted-foreground">
              Espacio
            </Label>
            <Select
              value={
                filters.allWorkspaces ? filters.workspaceFilterId : "current"
              }
              onValueChange={(value) => {
                if (!value || value === "current") {
                  onFiltersChange({
                    ...filters,
                    allWorkspaces: false,
                    workspaceFilterId: "all",
                  });
                } else {
                  onFiltersChange({
                    ...filters,
                    allWorkspaces: true,
                    workspaceFilterId: value,
                  });
                }
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="Filtrar por espacio"
                className="h-11 min-h-11 w-full min-w-0 text-xs xl:h-8 xl:min-h-8"
              >
                <SelectValue placeholder="Espacio">
                  {!filters.allWorkspaces
                    ? "Este espacio"
                    : filters.workspaceFilterId === "all"
                      ? "Todos los espacios"
                      : (workspaces.find(
                          (w) => w.id === filters.workspaceFilterId,
                        )?.name ?? "Espacio")}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="current">Este espacio</SelectItem>
                <SelectItem value="all">Todos los espacios</SelectItem>
                {workspaces.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        )}

        {scope === "assigned" && viewMode === "list" && (
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs font-medium text-muted-foreground">
              Agrupar por
            </Label>
            <Select
              value={groupBy}
              onValueChange={(value) =>
                onGroupByChange((value as MyTasksGroupBy) || "dueDate")
              }
            >
              <SelectTrigger
                size="sm"
                aria-label="Agrupar por"
                className="h-11 min-h-11 w-full min-w-0 text-xs xl:h-8 xl:min-h-8"
              >
                <SelectValue>
                  {groupByOptions.find((g) => g.value === groupBy)?.label ??
                    "Fecha"}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {groupByOptions.map((g) => (
                  <SelectItem key={g.value} value={g.value}>
                    {g.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        )}
      </div>

      <div className="border-border/60 border-t pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Bookmark className="size-3.5" />
            Filtros guardados
          </span>
          {savedFilters.length > 0 && (
            <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">
              {savedFilters.length}
            </span>
          )}
        </div>
        {savedFilters.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No hay filtros guardados todavía.
          </p>
        ) : (
          <div className="flex max-h-44 flex-col gap-1 overflow-y-auto">
            {savedFilters.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-1 rounded-md border border-border/50 px-2 py-1 hover:bg-accent/50"
              >
                <button
                  type="button"
                  onClick={() => onApplySavedFilter(item)}
                  className="min-h-11 min-w-0 flex-1 truncate text-left text-xs font-medium text-foreground xl:min-h-8"
                >
                  {item.name}
                </button>
                <button
                  type="button"
                  aria-label={`Eliminar filtro ${item.name}`}
                  onClick={() => onDeleteSavedFilter(item.id)}
                  className="flex size-11 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-destructive-foreground xl:size-8"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={onSavePreset}
        className="flex flex-col gap-2 border-border/60 border-t pt-3"
      >
        <Label
          htmlFor="my-tasks-save-preset"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
        >
          <BookmarkPlus className="size-3.5" />
          Guardar filtro actual
        </Label>
        <div className="flex items-center gap-1.5">
          <Input
            id="my-tasks-save-preset"
            value={presetName}
            onChange={(e) => onPresetNameChange(e.target.value)}
            placeholder="Ej. Urgentes esta semana"
            className="h-11 min-h-11 flex-1 text-sm xl:h-8 xl:min-h-8 xl:text-xs"
            maxLength={80}
          />
          <Button
            type="submit"
            size="sm"
            disabled={!presetName.trim() || savingFilter}
            className="h-11 min-h-11 shrink-0 whitespace-nowrap px-3 text-xs xl:h-8 xl:min-h-8"
          >
            Guardar filtro
          </Button>
        </div>
      </form>
    </div>
  );
}
