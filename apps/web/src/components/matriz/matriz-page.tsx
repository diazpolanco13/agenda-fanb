import { Link } from "@tanstack/react-router";
import { Grid3x3, LayoutGrid, Plus, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import CreateTaskModal from "@/components/shared/modals/create-task-modal";
import TaskDetailsSheet from "@/components/task/task-details-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useMatrizProyecto } from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { MatrizDesktopTable } from "./matriz-desktop-table";
import { MatrizMobileCards } from "./matriz-mobile-cards";

type MatrizPageProps = {
  projectId: string;
  workspaceId: string;
  initialTaskId?: string;
  onTaskIdChange?: (taskId: string | undefined) => void;
};

function useIsCompactViewport() {
  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    if (typeof window.matchMedia === "function") {
      return window.matchMedia("(max-width: 1023px)").matches;
    }
    return window.innerWidth < 1024;
  });

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mql = window.matchMedia("(max-width: 1023px)");
    const onChange = () => setIsCompact(mql.matches);
    setIsCompact(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isCompact;
}

export function MatrizPage({
  projectId,
  workspaceId,
  initialTaskId,
  onTaskIdChange,
}: MatrizPageProps) {
  const isCompact = useIsCompactViewport();
  const { canCreateTasks } = useWorkspacePermission();

  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 250);
  const [ejeFilter, setEjeFilter] = useState<string>("all");
  const [unidadFilter, setUnidadFilter] = useState<string>("all");
  const [onlyOrders, setOnlyOrders] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [localTaskId, setLocalTaskId] = useState<string | undefined>(
    initialTaskId,
  );

  const activeTaskId = onTaskIdChange ? initialTaskId : localTaskId;

  const handleOpenTask = useCallback(
    (nextTaskId: string) => {
      if (onTaskIdChange) {
        onTaskIdChange(nextTaskId);
      } else {
        setLocalTaskId(nextTaskId);
      }
    },
    [onTaskIdChange],
  );

  const handleCloseTask = useCallback(() => {
    if (onTaskIdChange) {
      onTaskIdChange(undefined);
    } else {
      setLocalTaskId(undefined);
    }
  }, [onTaskIdChange]);

  const matrizQuery = useMatrizProyecto(projectId, {
    onlyOrders,
    ejeId: ejeFilter === "all" ? undefined : ejeFilter,
    granUnidadId: unidadFilter === "all" ? undefined : unidadFilter,
    search: debouncedSearch || undefined,
  });

  const data = matrizQuery.data;
  const resumen = data?.resumenGlobal;
  const unidades = data?.unidades ?? [];
  const ejesDisponibles = data?.ejes ?? [];
  const estadosDisponibles = data?.estados ?? [];
  const filas = data?.filas ?? [];

  const selectedEje = ejesDisponibles.find((e) => e.id === ejeFilter);

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    ejeFilter !== "all" ||
    unidadFilter !== "all" ||
    onlyOrders;

  const resetFilters = () => {
    setSearchInput("");
    setEjeFilter("all");
    setUnidadFilter("all");
    setOnlyOrders(false);
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 p-3 sm:p-4 lg:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-semibold text-base text-foreground sm:text-lg">
            Matriz órdenes × grandes unidades
          </h1>
          <p className="text-xs text-muted-foreground">
            Vista secundaria de cruce completo por fila y unidad.
          </p>
        </div>
        <div
          role="group"
          aria-label="Modo de visualización"
          className="inline-flex items-center rounded-lg border border-border/80 bg-muted/35 p-0.5"
        >
          <Link
            to="/dashboard/workspace/$workspaceId/project/$projectId/unidades"
            params={{ workspaceId, projectId }}
            data-testid="view-mode-por-unidad"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground xl:min-h-8"
          >
            <LayoutGrid className="size-3.5" aria-hidden="true" />
            Por unidad
          </Link>
          <span
            data-testid="view-mode-matriz"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-background px-2.5 text-xs font-medium text-foreground shadow-xs xl:min-h-8"
          >
            <Grid3x3 className="size-3.5" aria-hidden="true" />
            Matriz
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Total filas
          </p>
          <p className="mt-0.5 font-mono font-semibold text-lg tabular-nums text-foreground">
            {resumen?.totalTareas ?? "—"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {resumen ? `${resumen.totalOrdenes} órdenes` : "Cargando"}
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Con unidades
          </p>
          <p className="mt-0.5 font-mono font-semibold text-lg tabular-nums text-foreground">
            {resumen?.conUnidades ?? "—"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {resumen ? `${resumen.sinUnidades} sin asignar` : "Cargando"}
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Avance global
          </p>
          <p className="mt-0.5 font-mono font-semibold text-lg tabular-nums text-emerald-700 dark:text-emerald-400">
            {resumen?.completadoPromedioPct != null
              ? `${resumen.completadoPromedioPct}%`
              : "—"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Promedio de cumplimiento
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Unidades activas
          </p>
          <p className="mt-0.5 font-mono font-semibold text-lg tabular-nums text-foreground">
            {resumen?.unidadesActivas ?? "—"}
          </p>
          <p className="text-[11px] text-muted-foreground">Grandes Unidades</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card p-2.5">
        <div className="relative min-w-48 flex-1 sm:max-w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Buscar orden, folio o objetivo..."
            aria-label="Buscar en matriz"
            className="[&_input]:min-h-11 [&_input]:pl-8 xl:[&_input]:min-h-9"
          />
        </div>

        <Select
          value={ejeFilter}
          onValueChange={(value) => setEjeFilter(value ?? "all")}
        >
          <SelectTrigger
            aria-label="Filtrar por eje de acción"
            className="min-h-11 w-full sm:w-52 xl:min-h-9"
          >
            <SelectValue>
              {ejeFilter === "all"
                ? "Todos los ejes"
                : (selectedEje?.nombre ?? "Eje seleccionado")}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los ejes</SelectItem>
            {ejesDisponibles.map((eje) => (
              <SelectItem key={eje.id} value={eje.id}>
                {eje.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={unidadFilter}
          onValueChange={(value) => setUnidadFilter(value ?? "all")}
        >
          <SelectTrigger
            aria-label="Filtrar por Gran Unidad"
            className="min-h-11 w-full sm:w-48 xl:min-h-9"
          >
            <SelectValue>
              {unidadFilter === "all"
                ? "Todas las unidades"
                : (() => {
                    const selected = unidades.find(
                      (u) => u.id === unidadFilter,
                    );
                    return selected
                      ? `${selected.sigla} — ${selected.nombre}`
                      : "Todas las unidades";
                  })()}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las unidades</SelectItem>
            {unidades.map((unit) => (
              <SelectItem key={unit.id} value={unit.id}>
                {unit.sigla} — {unit.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <button
          type="button"
          aria-pressed={onlyOrders}
          onClick={() => setOnlyOrders((prev) => !prev)}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring xl:min-h-9",
            onlyOrders
              ? "border-primary bg-primary/10 text-primary"
              : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground",
          )}
        >
          Solo órdenes
        </button>

        {hasActiveFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={resetFilters}
            className="min-h-11 xl:min-h-9"
          >
            Limpiar
          </Button>
        ) : null}

        {canCreateTasks() ? (
          <Button
            type="button"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            className="ml-auto min-h-11 xl:min-h-9"
          >
            <Plus className="size-4" />
            Nueva orden
          </Button>
        ) : null}
      </div>

      {matrizQuery.isLoading && !data ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : matrizQuery.isError && !data ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
        >
          <span className="text-foreground">
            No se pudo cargar la matriz de objetivos ministeriales.
          </span>
          <Button
            size="sm"
            variant="outline"
            className="min-h-11 xl:min-h-9"
            onClick={() => void matrizQuery.refetch()}
          >
            <RefreshCw />
            Reintentar
          </Button>
        </div>
      ) : filas.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border/80 bg-card px-6 py-12 text-center">
          <Grid3x3
            className="size-8 text-muted-foreground/60"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-1">
            <p className="font-medium text-sm text-foreground">
              {hasActiveFilters
                ? "Sin órdenes o tareas para los filtros seleccionados"
                : "Aún no hay órdenes ni tareas en este proyecto"}
            </p>
            <p className="text-xs text-muted-foreground">
              {hasActiveFilters
                ? "Ajusta o limpia los filtros para ver la matriz completa."
                : "Crea una orden o tarea y clasifícala por Eje de acción y Grandes Unidades."}
            </p>
          </div>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetFilters}
              className="mt-1 min-h-11 xl:min-h-9"
            >
              Restablecer filtros
            </Button>
          ) : null}
        </div>
      ) : isCompact ? (
        <MatrizMobileCards
          projectSlug={data?.project.slug}
          unidades={unidades}
          ejes={ejesDisponibles}
          objetivos={data?.objetivos ?? []}
          estados={estadosDisponibles}
          filas={filas}
          totalesPorUnidad={data?.totalesPorUnidad ?? []}
          onOpenTask={handleOpenTask}
        />
      ) : (
        <MatrizDesktopTable
          projectSlug={data?.project.slug}
          unidades={unidades}
          ejes={ejesDisponibles}
          objetivos={data?.objetivos ?? []}
          estados={estadosDisponibles}
          filas={filas}
          totalesPorUnidad={data?.totalesPorUnidad ?? []}
          completadoPromedioPct={resumen?.completadoPromedioPct ?? null}
          onOpenTask={handleOpenTask}
        />
      )}

      <CreateTaskModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        projectId={projectId}
      />

      <TaskDetailsSheet
        taskId={activeTaskId}
        projectId={projectId}
        workspaceId={workspaceId}
        onClose={handleCloseTask}
      />
    </div>
  );
}
