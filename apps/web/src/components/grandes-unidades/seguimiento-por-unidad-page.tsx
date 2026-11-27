import { Link } from "@tanstack/react-router";
import {
  Grid3x3,
  Info,
  LayoutGrid,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import CreateTaskModal from "@/components/shared/modals/create-task-modal";
import TaskDetailsSheet from "@/components/task/task-details-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  SemaforoUnidadColor,
  SeguimientoUnidadItem,
} from "@/fetchers/grandes-unidades";
import { useSeguimientoPorUnidad } from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { formatUmbralesResumen } from "./semaforo-badge";
import { UnidadDrilldownSheet } from "./unidad-drilldown-sheet";
import { UnidadSeguimientoCard } from "./unidad-seguimiento-card";

type SortMode = "criticidad" | "cumplimiento" | "orden";
type SemaforoFilter = "all" | SemaforoUnidadColor;

type SeguimientoPorUnidadPageProps = {
  workspaceId: string;
  projectId?: string;
  initialUnidadId?: string;
  initialSemaforo?: SemaforoFilter;
  onUnidadIdChange?: (unidadId: string | undefined) => void;
};

const SEMAFORO_SEVERITY: Record<SemaforoUnidadColor, number> = {
  rojo: 0,
  ambar: 1,
  verde: 2,
  sin_datos: 3,
};

function sortUnits(
  items: SeguimientoUnidadItem[],
  mode: SortMode,
): SeguimientoUnidadItem[] {
  return [...items].sort((a, b) => {
    if (mode === "orden") {
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.nombre.localeCompare(b.nombre, "es-VE");
    }
    if (mode === "cumplimiento") {
      const aHas = a.totalAsignadas > 0 ? 1 : 0;
      const bHas = b.totalAsignadas > 0 ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      const aPct = a.porcentajePromedio ?? -1;
      const bPct = b.porcentajePromedio ?? -1;
      if (aPct !== bPct) return bPct - aPct;
      if (a.vencidas !== b.vencidas) return a.vencidas - b.vencidas;
      if (a.completadas !== b.completadas) return b.completadas - a.completadas;
      return a.orden - b.orden;
    }
    const sev = SEMAFORO_SEVERITY[a.semaforo] - SEMAFORO_SEVERITY[b.semaforo];
    if (sev !== 0) return sev;
    if (a.vencidas !== b.vencidas) return b.vencidas - a.vencidas;
    if (a.maxDiasAtraso !== b.maxDiasAtraso) {
      return b.maxDiasAtraso - a.maxDiasAtraso;
    }
    const aPct = a.porcentajePromedio ?? 101;
    const bPct = b.porcentajePromedio ?? 101;
    if (aPct !== bPct) return aPct - bPct;
    return a.orden - b.orden;
  });
}

const SORT_LABELS: Record<SortMode, string> = {
  criticidad: "Criticidad (peor primero)",
  cumplimiento: "Ranking (mejor primero)",
  orden: "Orden del catálogo",
};

export function SeguimientoPorUnidadPage({
  workspaceId,
  projectId,
  initialUnidadId,
  initialSemaforo = "all",
  onUnidadIdChange,
}: SeguimientoPorUnidadPageProps) {
  const { canCreateTasks, canManageWorkspace } = useWorkspacePermission();
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 250);
  const [ejeFilter, setEjeFilter] = useState<string>("all");
  const [onlyOrders, setOnlyOrders] = useState(false);
  const [semaforoFilter, setSemaforoFilter] =
    useState<SemaforoFilter>(initialSemaforo);
  const [sortMode, setSortMode] = useState<SortMode>("criticidad");
  const [selectedUnidadId, setSelectedUnidadId] = useState<string | undefined>(
    initialUnidadId,
  );
  const [activeTask, setActiveTask] = useState<{
    id: string;
    projectId: string;
  } | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isFiltersSheetOpen, setIsFiltersSheetOpen] = useState(false);

  useEffect(() => {
    if (initialUnidadId !== undefined) {
      setSelectedUnidadId(initialUnidadId);
    }
  }, [initialUnidadId]);

  const query = useSeguimientoPorUnidad({
    workspaceId,
    projectId,
    onlyOrders,
    ejeId: ejeFilter === "all" ? undefined : ejeFilter,
    search: debouncedSearch || undefined,
  });

  const data = query.data;
  const unidades = useMemo(() => data?.unidades ?? [], [data?.unidades]);
  const ejes = data?.ejes ?? [];
  const estados = data?.estados ?? [];
  const resumen = data?.resumen;

  const visibleUnits = useMemo(() => {
    const filtered =
      semaforoFilter === "all"
        ? unidades
        : unidades.filter((u) => u.semaforo === semaforoFilter);
    return sortUnits(filtered, sortMode);
  }, [unidades, semaforoFilter, sortMode]);

  const selectedUnidad = useMemo(
    () => unidades.find((u) => u.granUnidadId === selectedUnidadId) ?? null,
    [unidades, selectedUnidadId],
  );

  const handleSelectUnidad = useCallback(
    (unidad: SeguimientoUnidadItem) => {
      setSelectedUnidadId(unidad.granUnidadId);
      onUnidadIdChange?.(unidad.granUnidadId);
    },
    [onUnidadIdChange],
  );

  const handleDrilldownOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        setSelectedUnidadId(undefined);
        onUnidadIdChange?.(undefined);
      }
    },
    [onUnidadIdChange],
  );

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    ejeFilter !== "all" ||
    onlyOrders ||
    semaforoFilter !== "all";

  const activeSheetFilterCount =
    (searchInput.trim() ? 1 : 0) +
    (ejeFilter !== "all" ? 1 : 0) +
    (onlyOrders ? 1 : 0) +
    (sortMode !== "criticidad" ? 1 : 0);

  const resetFilters = () => {
    setSearchInput("");
    setEjeFilter("all");
    setOnlyOrders(false);
    setSemaforoFilter("all");
  };

  const selectedEje = ejes.find((e) => e.id === ejeFilter);
  const umbralesResumen = data?.umbrales
    ? formatUmbralesResumen(data.umbrales)
    : null;

  return (
    <div
      data-testid="seguimiento-por-unidad-page"
      className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-2.5 overflow-x-hidden p-2.5 sm:p-3 lg:gap-4 lg:p-6"
    >
      {/* Cabecera ejecutiva */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
        <div className="flex min-w-0 items-center justify-between gap-2 lg:block">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
            <Shield
              className="size-4 shrink-0 text-[#4B5D3A] lg:size-5"
              aria-hidden="true"
            />
            <h1 className="min-w-0 truncate font-semibold text-[15px] leading-tight text-foreground sm:text-lg lg:text-xl">
              Seguimiento por <span className="hidden sm:inline">gran </span>
              unidad
            </h1>
            {resumen?.cumplimientoGlobalPct != null ? (
              <span className="shrink-0 whitespace-nowrap rounded-full border border-border/80 bg-muted/50 px-2 py-0.5 font-mono font-semibold text-[11px] tabular-nums text-foreground sm:px-2.5 sm:text-xs">
                Global: {resumen.cumplimientoGlobalPct}%
              </span>
            ) : null}
          </div>

          {umbralesResumen ? (
            <>
              <div className="shrink-0 lg:hidden">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      data-testid="semaforo-umbrales-info-btn"
                      aria-label="Ver reglas del semáforo"
                      title={umbralesResumen}
                      className="size-11 shrink-0 text-muted-foreground"
                    >
                      <Info className="size-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-72 p-3 text-xs">
                    <p className="font-medium text-foreground">
                      Reglas del semáforo
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {umbralesResumen}
                    </p>
                  </PopoverContent>
                </Popover>
              </div>
              <p
                data-testid="semaforo-umbrales-resumen"
                className="mt-1 hidden text-xs text-muted-foreground lg:block"
              >
                Semáforo: {umbralesResumen}
              </p>
            </>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-1.5 lg:justify-end lg:gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {/* Conmutador secundario a Matriz solo dentro de proyecto */}
            {projectId ? (
              <div
                role="group"
                aria-label="Modo de visualización"
                className="inline-flex shrink-0 items-center rounded-lg border border-border/80 bg-muted/35 p-0.5"
              >
                <span
                  data-testid="view-mode-por-unidad"
                  aria-label="Por unidad"
                  title="Por unidad"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md bg-background px-2 text-xs font-medium text-foreground whitespace-nowrap shadow-xs sm:min-w-0 sm:px-2.5 xl:min-h-8"
                >
                  <LayoutGrid
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Por unidad</span>
                </span>
                <Link
                  to="/dashboard/workspace/$workspaceId/project/$projectId/matriz"
                  params={{ workspaceId, projectId }}
                  data-testid="view-mode-matriz"
                  aria-label="Matriz"
                  title="Matriz"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground whitespace-nowrap transition-colors hover:text-foreground sm:min-w-0 sm:px-2.5 xl:min-h-8"
                >
                  <Grid3x3 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Matriz</span>
                </Link>
              </div>
            ) : null}

            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="seguimiento-filtros-trigger"
              onClick={() => setIsFiltersSheetOpen(true)}
              className={cn(
                "min-h-11 shrink-0 gap-1.5 whitespace-nowrap px-2.5 lg:hidden",
                activeSheetFilterCount > 0 &&
                  "border-primary/60 bg-primary/8 text-primary",
              )}
            >
              <SlidersHorizontal className="size-4 shrink-0" />
              <span>Filtros</span>
              {activeSheetFilterCount > 0 ? (
                <span
                  data-testid="seguimiento-filtros-count"
                  className="inline-flex size-5 items-center justify-center rounded-full bg-primary font-semibold text-[11px] tabular-nums text-primary-foreground"
                >
                  {activeSheetFilterCount}
                </span>
              ) : null}
            </Button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
            {canManageWorkspace() ? (
              <Link
                to="/dashboard/settings/workspace/grandes-unidades"
                aria-label="Ajustes y semáforo"
                title="Ajustes y semáforo"
                className="inline-flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-input bg-background px-0 text-xs font-medium text-foreground whitespace-nowrap transition-colors hover:bg-accent lg:size-auto lg:min-h-11 lg:px-3 xl:min-h-9"
              >
                <Settings
                  className="size-4 shrink-0 lg:size-3.5"
                  aria-hidden="true"
                />
                <span className="hidden lg:inline">Ajustes y semáforo</span>
              </Link>
            ) : null}

            {canCreateTasks() ? (
              <Button
                type="button"
                size="sm"
                aria-label="Nueva orden"
                onClick={() => setIsCreateModalOpen(true)}
                className="min-h-11 shrink-0 whitespace-nowrap px-2.5 lg:px-3 xl:min-h-9"
              >
                <Plus className="size-4 shrink-0" />
                <span className="sm:hidden">Orden</span>
                <span className="hidden sm:inline">Nueva orden</span>
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Tira de semáforo clickable: chips horizontales en <1024px, tarjetas KPI en >=1024px */}
      <div
        role="group"
        aria-label="Filtrar por estado del semáforo"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-4 lg:gap-2.5 lg:overflow-visible lg:pb-0"
      >
        <button
          type="button"
          data-testid="semaforo-filter-all"
          aria-pressed={semaforoFilter === "all"}
          onClick={() => setSemaforoFilter("all")}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-left whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex lg:min-h-16 lg:flex-col lg:items-stretch lg:justify-between lg:rounded-xl lg:px-3.5 lg:py-2.5",
            semaforoFilter === "all"
              ? "border-primary ring-1 ring-primary/25"
              : "border-border/80 hover:border-foreground/25",
          )}
        >
          <span className="text-xs font-medium text-foreground lg:text-[11px] lg:uppercase lg:tracking-wider lg:text-muted-foreground">
            <span className="lg:hidden">Todas</span>
            <span className="hidden lg:inline">Todas las unidades</span>
          </span>
          <div className="flex items-baseline justify-between gap-2 lg:mt-1">
            <span className="font-mono font-bold text-xs tabular-nums text-foreground lg:text-xl">
              {resumen?.totalUnidades ?? "—"}
            </span>
            <span className="hidden text-[11px] text-muted-foreground tabular-nums lg:inline">
              {resumen ? `${resumen.totalOrdenes} órdenes` : ""}
            </span>
          </div>
        </button>

        <button
          type="button"
          data-testid="semaforo-filter-rojo"
          aria-pressed={semaforoFilter === "rojo"}
          onClick={() =>
            setSemaforoFilter((prev) => (prev === "rojo" ? "all" : "rojo"))
          }
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-left whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex lg:min-h-16 lg:flex-col lg:items-stretch lg:justify-between lg:rounded-xl lg:px-3.5 lg:py-2.5",
            semaforoFilter === "rojo"
              ? "border-red-500 ring-1 ring-red-500/30"
              : "border-red-500/30 hover:border-red-500/60",
          )}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400 lg:text-[11px] lg:uppercase lg:tracking-wider">
            <span className="size-2 rounded-full bg-red-500" aria-hidden />
            <span className="lg:hidden">Rojo</span>
            <span className="hidden lg:inline">Crítico (Rojo)</span>
          </span>
          <div className="flex items-baseline justify-between gap-2 lg:mt-1">
            <span
              data-testid="semaforo-count-rojo"
              className="font-mono font-bold text-xs tabular-nums text-red-700 dark:text-red-400 lg:text-xl"
            >
              {resumen?.rojo ?? "—"}
            </span>
            <span className="hidden text-[11px] text-muted-foreground tabular-nums lg:inline">
              {resumen ? `${resumen.totalVencidas} venc.` : ""}
            </span>
          </div>
        </button>

        <button
          type="button"
          data-testid="semaforo-filter-ambar"
          aria-pressed={semaforoFilter === "ambar"}
          onClick={() =>
            setSemaforoFilter((prev) => (prev === "ambar" ? "all" : "ambar"))
          }
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-left whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex lg:min-h-16 lg:flex-col lg:items-stretch lg:justify-between lg:rounded-xl lg:px-3.5 lg:py-2.5",
            semaforoFilter === "ambar"
              ? "border-amber-500 ring-1 ring-amber-500/30"
              : "border-amber-500/30 hover:border-amber-500/60",
          )}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-400 lg:text-[11px] lg:uppercase lg:tracking-wider">
            <span className="size-2 rounded-full bg-amber-500" aria-hidden />
            <span className="lg:hidden">Ámbar</span>
            <span className="hidden lg:inline">En alerta (Ámbar)</span>
          </span>
          <div className="flex items-baseline justify-between gap-2 lg:mt-1">
            <span
              data-testid="semaforo-count-ambar"
              className="font-mono font-bold text-xs tabular-nums text-amber-800 dark:text-amber-400 lg:text-xl"
            >
              {resumen?.ambar ?? "—"}
            </span>
            <span className="hidden text-[11px] text-muted-foreground lg:inline">
              Seguimiento
            </span>
          </div>
        </button>

        <button
          type="button"
          data-testid="semaforo-filter-verde"
          aria-pressed={semaforoFilter === "verde"}
          onClick={() =>
            setSemaforoFilter((prev) => (prev === "verde" ? "all" : "verde"))
          }
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-left whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex lg:min-h-16 lg:flex-col lg:items-stretch lg:justify-between lg:rounded-xl lg:px-3.5 lg:py-2.5",
            semaforoFilter === "verde"
              ? "border-emerald-600 ring-1 ring-emerald-600/30"
              : "border-emerald-600/30 hover:border-emerald-600/60",
          )}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-400 lg:text-[11px] lg:uppercase lg:tracking-wider">
            <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
            <span className="lg:hidden">Verde</span>
            <span className="hidden lg:inline">Cumplen (Verde)</span>
          </span>
          <div className="flex items-baseline justify-between gap-2 lg:mt-1">
            <span
              data-testid="semaforo-count-verde"
              className="font-mono font-bold text-xs tabular-nums text-emerald-800 dark:text-emerald-400 lg:text-xl"
            >
              {resumen?.verde ?? "—"}
            </span>
            <span className="hidden text-[11px] text-muted-foreground lg:inline">
              Al día
            </span>
          </div>
        </button>
      </div>

      {/* Barra de búsqueda, orden y filtros (escritorio >=1024px) */}
      <div className="hidden flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card p-2.5 lg:flex">
        <div className="relative min-w-48 flex-1 sm:max-w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Buscar unidad, orden o responsable..."
            aria-label="Buscar en seguimiento por unidad"
            className="[&_input]:min-h-11 [&_input]:pl-8 xl:[&_input]:min-h-9"
          />
        </div>

        <Select
          value={sortMode}
          onValueChange={(value) => {
            if (
              value === "criticidad" ||
              value === "cumplimiento" ||
              value === "orden"
            ) {
              setSortMode(value);
            }
          }}
        >
          <SelectTrigger
            aria-label="Ordenar unidades"
            data-testid="seguimiento-sort-select"
            className="min-h-11 w-full sm:w-56 xl:min-h-9"
          >
            <SelectValue>{SORT_LABELS[sortMode]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="criticidad">
              Criticidad (peor primero)
            </SelectItem>
            <SelectItem value="cumplimiento">
              Ranking (mejor primero)
            </SelectItem>
            <SelectItem value="orden">Orden del catálogo</SelectItem>
          </SelectContent>
        </Select>

        {ejes.length > 0 ? (
          <Select
            value={ejeFilter}
            onValueChange={(value) => setEjeFilter(value ?? "all")}
          >
            <SelectTrigger
              aria-label="Filtrar por eje de acción"
              className="min-h-11 w-full sm:w-48 xl:min-h-9"
            >
              <SelectValue>
                {ejeFilter === "all"
                  ? "Todos los ejes"
                  : (selectedEje?.nombre ?? "Eje seleccionado")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los ejes</SelectItem>
              {ejes.map((eje) => (
                <SelectItem key={eje.id} value={eje.id}>
                  {eje.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <button
          type="button"
          aria-pressed={onlyOrders}
          onClick={() => setOnlyOrders((prev) => !prev)}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring xl:min-h-9",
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
            className="min-h-11 whitespace-nowrap xl:min-h-9"
          >
            Limpiar
          </Button>
        ) : null}
      </div>

      {/* Cuadrícula de tarjetas por unidad */}
      {query.isLoading && !data ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4"
            >
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          ))}
        </div>
      ) : query.isError && !data ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
        >
          <span>No se pudo cargar el seguimiento por gran unidad.</span>
          <Button
            size="sm"
            variant="outline"
            className="min-h-11 xl:min-h-9"
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="size-3.5" />
            Reintentar
          </Button>
        </div>
      ) : visibleUnits.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border/80 bg-card px-6 py-12 text-center">
          <Shield
            className="size-8 text-muted-foreground/60"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-medium text-sm text-foreground">
              {hasActiveFilters
                ? "Sin unidades que coincidan con los filtros"
                : "Todavía no hay grandes unidades configuradas"}
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              {hasActiveFilters
                ? "Ajusta los filtros o el semáforo seleccionado para ver el resto de las unidades."
                : "Crea las grandes unidades o componentes en Ajustes del espacio para organizar las órdenes y su seguimiento."}
            </p>
          </div>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetFilters}
              className="min-h-11 xl:min-h-9"
            >
              Restablecer filtros
            </Button>
          ) : canManageWorkspace() ? (
            <Link
              to="/dashboard/settings/workspace/grandes-unidades"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground xl:min-h-9"
            >
              Configurar grandes unidades
            </Link>
          ) : null}
        </div>
      ) : (
        <div
          data-testid="unidades-seguimiento-grid"
          className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3"
        >
          {visibleUnits.map((unidad, index) => (
            <UnidadSeguimientoCard
              key={unidad.granUnidadId}
              unidad={unidad}
              rankIndex={sortMode === "cumplimiento" ? index : null}
              onSelect={handleSelectUnidad}
            />
          ))}
        </div>
      )}

      {/* Sheet lateral de búsqueda y filtros para móvil/tablet (<1024px) */}
      <Sheet open={isFiltersSheetOpen} onOpenChange={setIsFiltersSheetOpen}>
        <SheetPopup side="right" data-testid="seguimiento-filtros-sheet">
          <SheetHeader>
            <SheetTitle>Buscar y filtrar</SheetTitle>
            <SheetDescription>
              Filtra las grandes unidades por nombre, orden, eje o criterio de
              ordenación.
            </SheetDescription>
          </SheetHeader>

          <SheetPanel className="space-y-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">
                Buscar
              </span>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Buscar unidad, orden o responsable..."
                  aria-label="Buscar unidad, orden o responsable"
                  data-testid="seguimiento-sheet-search"
                  className="[&_input]:min-h-11 [&_input]:pl-8"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">
                Ordenar por
              </span>
              <Select
                value={sortMode}
                onValueChange={(value) => {
                  if (
                    value === "criticidad" ||
                    value === "cumplimiento" ||
                    value === "orden"
                  ) {
                    setSortMode(value);
                  }
                }}
              >
                <SelectTrigger
                  aria-label="Ordenar unidades en filtros"
                  data-testid="seguimiento-sheet-sort-select"
                  className="min-h-11 w-full"
                >
                  <SelectValue>{SORT_LABELS[sortMode]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="criticidad">
                    Criticidad (peor primero)
                  </SelectItem>
                  <SelectItem value="cumplimiento">
                    Ranking (mejor primero)
                  </SelectItem>
                  <SelectItem value="orden">Orden del catálogo</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {ejes.length > 0 ? (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-muted-foreground">
                  Eje de acción
                </span>
                <Select
                  value={ejeFilter}
                  onValueChange={(value) => setEjeFilter(value ?? "all")}
                >
                  <SelectTrigger
                    aria-label="Filtrar por eje de acción en filtros"
                    data-testid="seguimiento-sheet-eje-select"
                    className="min-h-11 w-full"
                  >
                    <SelectValue>
                      {ejeFilter === "all"
                        ? "Todos los ejes"
                        : (selectedEje?.nombre ?? "Eje seleccionado")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los ejes</SelectItem>
                    {ejes.map((eje) => (
                      <SelectItem key={eje.id} value={eje.id}>
                        {eje.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">
                Tipo de elemento
              </span>
              <button
                type="button"
                aria-pressed={onlyOrders}
                data-testid="seguimiento-sheet-only-orders"
                onClick={() => setOnlyOrders((prev) => !prev)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  onlyOrders
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-input bg-background text-foreground hover:bg-muted/50",
                )}
              >
                <span>Solo órdenes</span>
                <span className="font-mono text-[11px]">
                  {onlyOrders ? "Activo" : "Todas"}
                </span>
              </button>
            </div>
          </SheetPanel>

          <SheetFooter>
            {hasActiveFilters || sortMode !== "criticidad" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  resetFilters();
                  setSortMode("criticidad");
                }}
                className="min-h-11 whitespace-nowrap"
              >
                Limpiar
              </Button>
            ) : null}
            <Button
              type="button"
              onClick={() => setIsFiltersSheetOpen(false)}
              className="min-h-11 whitespace-nowrap"
            >
              Ver resultados ({visibleUnits.length})
            </Button>
          </SheetFooter>
        </SheetPopup>
      </Sheet>

      <UnidadDrilldownSheet
        open={Boolean(selectedUnidad)}
        onOpenChange={handleDrilldownOpenChange}
        workspaceId={workspaceId}
        unidad={selectedUnidad}
        estados={estados}
        showProjectName={!projectId}
        onOpenTask={(taskId, taskProjectId) =>
          setActiveTask({ id: taskId, projectId: taskProjectId })
        }
      />

      <TaskDetailsSheet
        taskId={activeTask?.id}
        projectId={activeTask?.projectId ?? projectId ?? ""}
        workspaceId={workspaceId}
        onClose={() => setActiveTask(null)}
      />

      <CreateTaskModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        projectId={projectId}
      />
    </div>
  );
}
