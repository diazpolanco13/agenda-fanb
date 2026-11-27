import {
  Check,
  ChevronDown,
  MoreHorizontal,
  Shield,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  EjeObjetivoSelector,
  type EjeObjetivoValue,
} from "@/components/grandes-unidades/eje-objetivo-selector";
import {
  computeNextEstadoPct,
  getTaskUnidadEffectivePct,
  partitionTaskUnidades,
} from "@/components/grandes-unidades/task-unidades-helpers";
import { UnidadesMultiSelect } from "@/components/grandes-unidades/unidades-multi-select";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import type {
  EstadoAvanceUnidad,
  TaskUnidadSummary,
} from "@/fetchers/grandes-unidades";
import {
  useDeleteTaskUnidad,
  useGrandesUnidades,
  useReplaceTaskUnidades,
  useTaskUnidades,
  useUpdateTaskClasificacion,
  useUpsertTaskUnidad,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import useGetTask from "@/hooks/queries/task/use-get-task";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";

type TaskUnidadesSectionProps = {
  taskId: string;
  projectId: string;
  workspaceId: string;
};

function getEstadoPctHint(estado: EstadoAvanceUnidad): string | null {
  if (estado.cuentaComoCumplido) return "100%";
  if (estado.excluirDePromedio) return "N/A";
  if (estado.porcentajePorDefecto != null) {
    return `${estado.porcentajePorDefecto}%`;
  }
  return null;
}

function TaskUnidadRow({
  unidad,
  estados,
  fallbackEstadoLabel,
  taskId,
  canEdit,
  disabled,
  onUpdate,
  onDelete,
}: {
  unidad: TaskUnidadSummary;
  estados: EstadoAvanceUnidad[];
  fallbackEstadoLabel: string;
  taskId: string;
  canEdit: boolean;
  disabled: boolean;
  onUpdate: (payload: {
    taskId: string;
    granUnidadId: string;
    estadoId?: string | null;
    porcentaje?: number;
  }) => Promise<unknown>;
  onDelete: (payload: {
    taskId: string;
    granUnidadId: string;
  }) => Promise<unknown>;
}) {
  const effectivePct = getTaskUnidadEffectivePct(unidad);
  const [pctInput, setPctInput] = useState(String(effectivePct));
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setPctInput(String(effectivePct));
  }, [effectivePct]);

  const isLockedPct = Boolean(
    unidad.excluirDePromedio || unidad.cuentaComoCumplido,
  );
  const currentEstado =
    estados.find((estado) => estado.id === unidad.estadoId) ?? null;
  const currentEstadoLabel =
    currentEstado?.nombre ?? unidad.estadoNombre ?? fallbackEstadoLabel;
  const currentEstadoColor =
    currentEstado?.color ?? unidad.estadoColor ?? "#94a3b8";
  const pctLabel = unidad.excluirDePromedio ? "N/A" : `${effectivePct}%`;

  const commitPercentage = async (): Promise<boolean> => {
    if (!canEdit || isLockedPct) return false;
    const parsed = Number(pctInput);
    const clamped = Number.isFinite(parsed)
      ? Math.max(0, Math.min(100, Math.round(parsed)))
      : 0;
    setPctInput(String(clamped));
    if (clamped === effectivePct) return true;
    try {
      await onUpdate({
        taskId,
        granUnidadId: unidad.granUnidadId,
        estadoId: unidad.estadoId,
        porcentaje: clamped,
      });
      return true;
    } catch (error) {
      setPctInput(String(effectivePct));
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el porcentaje",
      );
      return false;
    }
  };

  const handleSelectEstado = async (nextEstado: EstadoAvanceUnidad) => {
    const nextPct = computeNextEstadoPct(nextEstado, unidad.porcentaje);
    try {
      await onUpdate({
        taskId,
        granUnidadId: unidad.granUnidadId,
        estadoId: nextEstado.id,
        porcentaje: nextPct,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el estado",
      );
    }
  };

  return (
    <div
      data-testid={`task-unidad-row-${unidad.sigla}`}
      className="relative flex min-h-11 items-center gap-1.5 overflow-hidden rounded-lg border border-border/75 bg-background/85 px-2 py-0.5 sm:gap-2 sm:px-2.5"
    >
      {!unidad.excluirDePromedio && effectivePct > 0 ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-muted/60"
        >
          <div
            className="h-full transition-[width]"
            style={{
              width: `${effectivePct}%`,
              backgroundColor: unidad.estadoColor || unidad.color,
            }}
          />
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded-sm border px-1.5 text-[11px] font-semibold text-foreground"
            style={{
              borderColor: `${unidad.color}55`,
              backgroundColor: `${unidad.color}16`,
            }}
          >
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: unidad.color }}
            />
            <span className="font-mono">{unidad.sigla}</span>
          </span>
          <span
            title={unidad.nombre}
            className="min-w-0 flex-1 truncate text-xs font-medium text-foreground/90"
          >
            {unidad.nombre}
          </span>
        </div>

        <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] leading-tight text-muted-foreground sm:hidden">
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: currentEstadoColor }}
          />
          <span className="truncate">{currentEstadoLabel}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {canEdit && estados.length > 0 ? (
          <Menu>
            <MenuTrigger asChild>
              <button
                type="button"
                data-testid={`task-unidad-estado-trigger-${unidad.sigla}`}
                aria-label={`Cambiar estado de ${unidad.sigla}: ${currentEstadoLabel}`}
                title={`${currentEstadoLabel} (${pctLabel})`}
                disabled={disabled}
                style={{
                  borderColor: `${currentEstadoColor}66`,
                  backgroundColor: `${currentEstadoColor}18`,
                }}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium text-foreground whitespace-nowrap outline-none transition-colors hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-55 xl:min-h-8"
              >
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: currentEstadoColor }}
                />
                <span className="hidden max-w-[132px] truncate sm:inline">
                  {currentEstadoLabel}
                </span>
                <span
                  data-testid={`task-unidad-pct-badge-${unidad.sigla}`}
                  className="font-mono text-[11px] font-semibold tabular-nums"
                >
                  {pctLabel}
                </span>
                <ChevronDown
                  className="size-3.5 shrink-0 opacity-70"
                  aria-hidden="true"
                />
              </button>
            </MenuTrigger>
            <MenuPopup align="end" className="min-w-52">
              {estados.map((estado) => {
                const active = unidad.estadoId === estado.id;
                const hint = getEstadoPctHint(estado);
                return (
                  <MenuItem
                    key={estado.id}
                    data-testid={`task-unidad-estado-${unidad.sigla}-${estado.id}`}
                    onClick={() => void handleSelectEstado(estado)}
                    className="min-h-11 gap-2 xl:min-h-8"
                  >
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: estado.color }}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {estado.nombre}
                    </span>
                    {hint ? (
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {hint}
                      </span>
                    ) : null}
                    {active ? (
                      <Check
                        className="size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                  </MenuItem>
                );
              })}
            </MenuPopup>
          </Menu>
        ) : (
          <span
            title={`${currentEstadoLabel} (${pctLabel})`}
            style={{
              borderColor: `${currentEstadoColor}55`,
              backgroundColor: `${currentEstadoColor}14`,
            }}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium text-foreground whitespace-nowrap"
          >
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: currentEstadoColor }}
            />
            <span className="hidden max-w-[132px] truncate sm:inline">
              {currentEstadoLabel}
            </span>
            <span
              data-testid={`task-unidad-pct-badge-${unidad.sigla}`}
              className="font-mono text-[11px] font-semibold tabular-nums"
            >
              {pctLabel}
            </span>
          </span>
        )}

        {canEdit ? (
          <Popover open={moreOpen} onOpenChange={setMoreOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled}
                data-testid={`task-unidad-more-${unidad.sigla}`}
                aria-label={`Más acciones para ${unidad.sigla}`}
                title="Más acciones"
                className="size-11 shrink-0 text-muted-foreground hover:text-foreground xl:size-8"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-60 space-y-3 p-3">
              <div className="min-w-0 border-border/70 border-b pb-2">
                <p className="font-mono text-xs font-semibold text-foreground">
                  {unidad.sigla}
                </p>
                <p
                  title={unidad.nombre}
                  className="truncate text-[11px] text-muted-foreground"
                >
                  {unidad.nombre}
                </p>
              </div>

              {!isLockedPct ? (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Porcentaje manual
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={pctInput}
                      disabled={disabled}
                      data-testid={`task-unidad-pct-${unidad.sigla}`}
                      aria-label={`Porcentaje ${unidad.sigla}`}
                      onChange={(e) => setPctInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void commitPercentage().then((ok) => {
                            if (ok) setMoreOpen(false);
                          });
                        }
                      }}
                      className="flex-1 text-right tabular-nums [&_input]:min-h-11 xl:[&_input]:min-h-8"
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={disabled}
                      onClick={() => {
                        void commitPercentage().then((ok) => {
                          if (ok) setMoreOpen(false);
                        });
                      }}
                      className="min-h-11 whitespace-nowrap xl:min-h-8"
                    >
                      Aplicar
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  El porcentaje lo define el estado actual.
                </p>
              )}

              <div className="border-border/70 border-t pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  aria-label={`Quitar ${unidad.sigla}`}
                  onClick={() => {
                    setMoreOpen(false);
                    void onDelete({
                      taskId,
                      granUnidadId: unidad.granUnidadId,
                    }).catch((error) => {
                      toast.error(
                        error instanceof Error
                          ? error.message
                          : "No se pudo desasignar la unidad",
                      );
                    });
                  }}
                  className="min-h-11 w-full justify-start gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive xl:min-h-8"
                >
                  <Trash2 className="size-3.5" />
                  <span>Quitar unidad</span>
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        ) : null}
      </div>
    </div>
  );
}

export function TaskUnidadesSection({
  taskId,
  projectId,
  workspaceId,
}: TaskUnidadesSectionProps) {
  const { canUpdateTasks } = useWorkspacePermission();
  const canEdit = canUpdateTasks();

  const { data: task } = useGetTask(taskId);
  const { data: taskUnidadesData } = useTaskUnidades(taskId);
  const { data: catalogData } = useGrandesUnidades(workspaceId);

  const replaceTaskUnidades = useReplaceTaskUnidades();
  const upsertTaskUnidad = useUpsertTaskUnidad();
  const deleteTaskUnidad = useDeleteTaskUnidad();
  const updateClasificacion = useUpdateTaskClasificacion();

  const [showUnstarted, setShowUnstarted] = useState(false);

  const unidadesCatalog = catalogData?.unidades ?? [];
  const estadosCatalog = useMemo(
    () => catalogData?.estados ?? [],
    [catalogData?.estados],
  );
  const assignedUnidades = useMemo(
    () => taskUnidadesData?.unidades ?? task?.unidades ?? [],
    [taskUnidadesData?.unidades, task?.unidades],
  );
  const selectedIds = assignedUnidades.map((u) => u.granUnidadId);

  const { active, unstarted, initialEstado, initialLabel } = useMemo(
    () => partitionTaskUnidades(assignedUnidades, estadosCatalog),
    [assignedUnidades, estadosCatalog],
  );

  const completadoPct =
    taskUnidadesData?.completadoPct ?? task?.unidadesCompletadoPct ?? null;
  const faltantePct =
    taskUnidadesData?.faltantePct ??
    (completadoPct !== null ? 100 - completadoPct : null);
  const aplicables =
    taskUnidadesData?.aplicables ??
    assignedUnidades.filter((u) => !u.excluirDePromedio).length;
  const cumplidas =
    taskUnidadesData?.cumplidas ??
    assignedUnidades.filter(
      (u) =>
        !u.excluirDePromedio && (u.cuentaComoCumplido || u.porcentaje === 100),
    ).length;

  const isMutating =
    replaceTaskUnidades.isPending ||
    upsertTaskUnidad.isPending ||
    deleteTaskUnidad.isPending;

  const clasificacionValue: EjeObjetivoValue = {
    ejeId: task?.ejeId ?? null,
    ejeAccion: task?.ejeAccion ?? null,
    objetivoId: task?.objetivoId ?? null,
    objetivoEstrategico: task?.objetivoEstrategico ?? null,
  };

  const handleClasificacionChange = async (next: EjeObjetivoValue) => {
    try {
      await updateClasificacion.mutateAsync({
        taskId,
        ejeId: next.ejeId,
        objetivoId: next.objetivoId,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar la clasificación estratégica",
      );
    }
  };

  const handleReplaceUnidades = async (granUnidadIds: string[]) => {
    try {
      await replaceTaskUnidades.mutateAsync({ taskId, granUnidadIds });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudieron actualizar las Grandes Unidades",
      );
    }
  };

  return (
    <section
      aria-label="Grandes Unidades y Objetivos"
      data-testid="task-unidades-section"
      className="mt-5 space-y-3 rounded-xl border border-border/80 bg-card/60 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Shield className="size-4 shrink-0 text-[#4B5D3A]" />
          <h3 className="font-semibold text-sm text-foreground">
            Avance por Gran Unidad
          </h3>
        </div>
        {aplicables > 0 && completadoPct !== null ? (
          <div
            data-testid="task-unidades-global-pct"
            className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular-nums"
          >
            <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-foreground">
              {cumplidas}/{aplicables} cumplidas
            </span>
            <span className="font-mono font-semibold text-foreground">
              {completadoPct}%
            </span>
            <span className="hidden sm:inline">· {faltantePct}% faltante</span>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            {assignedUnidades.length > 0
              ? "Todas excluidas del promedio"
              : "Sin Grandes Unidades asignadas"}
          </span>
        )}
      </div>

      {aplicables > 0 && completadoPct !== null ? (
        <Progress value={completadoPct} />
      ) : null}

      <EjeObjetivoSelector
        workspaceId={workspaceId}
        projectId={projectId}
        value={clasificacionValue}
        onChange={(next) => void handleClasificacionChange(next)}
        disabled={!canEdit || updateClasificacion.isPending}
      />

      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-muted-foreground">
          Unidades responsables
        </span>
        <UnidadesMultiSelect
          unidades={unidadesCatalog}
          selectedIds={selectedIds}
          onChange={(ids) => void handleReplaceUnidades(ids)}
          disabled={!canEdit || isMutating}
        />
      </div>

      {assignedUnidades.length > 0 ? (
        <div className="space-y-2">
          {active.length > 0 ? (
            <div className="space-y-1.5">
              {active.map((unidad) => (
                <TaskUnidadRow
                  key={unidad.granUnidadId}
                  unidad={unidad}
                  estados={estadosCatalog}
                  fallbackEstadoLabel={initialLabel}
                  taskId={taskId}
                  canEdit={canEdit}
                  disabled={isMutating}
                  onUpdate={(payload) => upsertTaskUnidad.mutateAsync(payload)}
                  onDelete={(payload) => deleteTaskUnidad.mutateAsync(payload)}
                />
              ))}
            </div>
          ) : null}

          {unstarted.length > 0 ? (
            <Collapsible open={showUnstarted} onOpenChange={setShowUnstarted}>
              <CollapsibleTrigger
                data-testid="task-unidades-unstarted-toggle"
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-dashed border-border/80 bg-muted/30 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground xl:min-h-9"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: initialEstado?.color ?? "#94a3b8",
                    }}
                  />
                  <span className="truncate">
                    {initialLabel} ({unstarted.length})
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 whitespace-nowrap">
                  <span>{showUnstarted ? "Ocultar" : "Mostrar"}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 transition-transform",
                      showUnstarted && "rotate-180",
                    )}
                  />
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="mt-1.5 space-y-1.5">
                  {unstarted.map((unidad) => (
                    <TaskUnidadRow
                      key={unidad.granUnidadId}
                      unidad={unidad}
                      estados={estadosCatalog}
                      fallbackEstadoLabel={initialLabel}
                      taskId={taskId}
                      canEdit={canEdit}
                      disabled={isMutating}
                      onUpdate={(payload) =>
                        upsertTaskUnidad.mutateAsync(payload)
                      }
                      onDelete={(payload) =>
                        deleteTaskUnidad.mutateAsync(payload)
                      }
                    />
                  ))}
                </div>
              </CollapsibleContent>
            </Collapsible>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
