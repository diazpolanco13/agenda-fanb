import { Check, Trash2 } from "lucide-react";
import type * as React from "react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import type {
  EstadoAvanceUnidad,
  TaskUnidadSummary,
} from "@/fetchers/grandes-unidades";
import {
  useDeleteTaskUnidad,
  useUpsertTaskUnidad,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";

const QUICK_PERCENTAGES = [0, 25, 50, 75, 100] as const;

type MatrizCellUnitInfo = {
  id: string;
  nombre: string;
  sigla: string;
  color: string;
};

type MatrizCellPopoverProps = {
  taskId: string;
  taskTitle: string;
  taskFolio?: string | null;
  granUnidad: MatrizCellUnitInfo;
  estados: EstadoAvanceUnidad[];
  asignacionActual?: TaskUnidadSummary | null;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  asDialog?: boolean;
};

function clampPercentage(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function pickDefaultEstado(
  estados: EstadoAvanceUnidad[],
): EstadoAvanceUnidad | null {
  return (
    estados.find((e) => !e.cuentaComoCumplido && !e.excluirDePromedio) ??
    estados[0] ??
    null
  );
}

function MatrizCellEditorBody({
  taskId,
  taskTitle,
  taskFolio,
  granUnidad,
  estados,
  asignacionActual,
  onClose,
  isOpen,
}: {
  taskId: string;
  taskTitle: string;
  taskFolio?: string | null;
  granUnidad: MatrizCellUnitInfo;
  estados: EstadoAvanceUnidad[];
  asignacionActual?: TaskUnidadSummary | null;
  onClose: () => void;
  isOpen: boolean;
}) {
  const upsertMutation = useUpsertTaskUnidad();
  const deleteMutation = useDeleteTaskUnidad();

  const defaultEstado = pickDefaultEstado(estados);
  const [estadoId, setEstadoId] = useState<string | null>(
    asignacionActual?.estadoId ?? defaultEstado?.id ?? null,
  );
  const [porcentaje, setPorcentaje] = useState<number>(
    asignacionActual?.porcentaje ?? defaultEstado?.porcentajePorDefecto ?? 0,
  );
  const [nota, setNota] = useState<string>(asignacionActual?.nota ?? "");

  useEffect(() => {
    if (!isOpen) return;
    const initialEstado =
      estados.find((e) => e.id === asignacionActual?.estadoId) ??
      pickDefaultEstado(estados);
    setEstadoId(asignacionActual?.estadoId ?? initialEstado?.id ?? null);
    setPorcentaje(
      asignacionActual?.porcentaje ?? initialEstado?.porcentajePorDefecto ?? 0,
    );
    setNota(asignacionActual?.nota ?? "");
  }, [
    isOpen,
    taskId,
    granUnidad.id,
    estados,
    asignacionActual?.estadoId,
    asignacionActual?.porcentaje,
    asignacionActual?.nota,
  ]);

  const activeEstado = estados.find((e) => e.id === estadoId) ?? null;
  const isBusy = upsertMutation.isPending || deleteMutation.isPending;
  const isLockedPct = Boolean(
    activeEstado?.excluirDePromedio || activeEstado?.cuentaComoCumplido,
  );

  const handleSelectEstado = (option: EstadoAvanceUnidad) => {
    setEstadoId(option.id);
    if (option.cuentaComoCumplido) {
      setPorcentaje(100);
    } else if (option.excluirDePromedio) {
      setPorcentaje(0);
    } else if (option.porcentajePorDefecto != null) {
      setPorcentaje(option.porcentajePorDefecto);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const nextPct = activeEstado?.cuentaComoCumplido
        ? 100
        : activeEstado?.excluirDePromedio
          ? 0
          : clampPercentage(porcentaje);
      await upsertMutation.mutateAsync({
        taskId,
        granUnidadId: granUnidad.id,
        estadoId,
        porcentaje: nextPct,
        nota: nota.trim() ? nota.trim() : null,
      });
      toast.success(
        asignacionActual
          ? `Avance de ${granUnidad.sigla} actualizado`
          : `${granUnidad.sigla} asignada a la orden`,
      );
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el avance de la unidad",
      );
    }
  };

  const handleRemove = async () => {
    try {
      await deleteMutation.mutateAsync({
        taskId,
        granUnidadId: granUnidad.id,
      });
      toast.success(`${granUnidad.sigla} quitada de la orden`);
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo quitar la unidad de la orden",
      );
    }
  };

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5 border-border/70 border-b pb-2.5">
        <p className="line-clamp-2 font-medium text-foreground text-xs leading-snug">
          {taskFolio ? (
            <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">
              {taskFolio}
            </span>
          ) : null}
          {taskTitle}
        </p>
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 text-xs font-medium text-foreground"
            title={granUnidad.nombre}
          >
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: granUnidad.color }}
              aria-hidden="true"
            />
            <span className="font-semibold">{granUnidad.sigla}</span>
            <span className="truncate text-muted-foreground font-normal max-w-44">
              {granUnidad.nombre}
            </span>
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="font-medium text-muted-foreground text-[11px] uppercase tracking-wider">
          Estado
        </span>
        {estados.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-2.5 py-2 text-xs text-muted-foreground">
            Sin estados configurados en Ajustes &gt; Estados de avance.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {estados.map((option) => {
              const active = estadoId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  data-testid={`matriz-estado-${option.id}`}
                  aria-pressed={active}
                  disabled={isBusy}
                  onClick={() => handleSelectEstado(option)}
                  style={
                    active
                      ? {
                          borderColor: option.color,
                          backgroundColor: `${option.color}20`,
                        }
                      : undefined
                  }
                  className={cn(
                    "inline-flex min-h-11 xl:min-h-9 items-center justify-between gap-1.5 rounded-lg border px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "text-foreground ring-1 ring-current/20"
                      : "border-border/80 bg-background text-foreground hover:bg-muted/50",
                  )}
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: option.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{option.nombre}</span>
                  </span>
                  {active ? <Check className="size-3.5 shrink-0" /> : null}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`pct-${taskId}-${granUnidad.id}`}
            className="font-medium text-muted-foreground text-[11px] uppercase tracking-wider"
          >
            Porcentaje de avance
          </label>
          <div className="flex items-center gap-1">
            <input
              id={`pct-${taskId}-${granUnidad.id}`}
              type="number"
              min={0}
              max={100}
              aria-label="Porcentaje de avance"
              data-testid="matriz-porcentaje-input"
              disabled={isBusy || isLockedPct}
              value={
                activeEstado?.excluirDePromedio
                  ? 0
                  : activeEstado?.cuentaComoCumplido
                    ? 100
                    : porcentaje
              }
              onChange={(event) =>
                setPorcentaje(clampPercentage(Number(event.target.value)))
              }
              className="h-8 w-16 rounded-md border border-input bg-background px-2 text-right font-mono text-xs tabular-nums text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50"
            />
            <span className="text-muted-foreground text-xs">%</span>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          aria-label="Porcentaje de avance"
          disabled={isBusy || isLockedPct}
          value={
            activeEstado?.excluirDePromedio
              ? 0
              : activeEstado?.cuentaComoCumplido
                ? 100
                : porcentaje
          }
          onChange={(event) =>
            setPorcentaje(clampPercentage(Number(event.target.value)))
          }
          className="h-2 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
        />

        <div className="grid grid-cols-5 gap-1">
          {QUICK_PERCENTAGES.map((pct) => {
            const active = !isLockedPct && porcentaje === pct;
            return (
              <button
                key={pct}
                type="button"
                disabled={isBusy || isLockedPct}
                onClick={() => setPorcentaje(pct)}
                className={cn(
                  "min-h-9 xl:min-h-7 rounded-md border text-[11px] font-medium tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border/80 bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {pct}%
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`nota-${taskId}-${granUnidad.id}`}
          className="font-medium text-muted-foreground text-[11px] uppercase tracking-wider"
        >
          Nota de seguimiento
        </label>
        <Textarea
          id={`nota-${taskId}-${granUnidad.id}`}
          aria-label="Nota de seguimiento"
          placeholder="Observación opcional..."
          disabled={isBusy}
          value={nota}
          onChange={(event) => setNota(event.target.value)}
          rows={2}
          className="text-xs"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {asignacionActual ? (
          <Button
            type="button"
            variant="destructive-outline"
            size="sm"
            data-testid="matriz-cell-remove"
            disabled={isBusy}
            onClick={() => void handleRemove()}
            className="min-h-11 xl:min-h-9"
          >
            <Trash2 className="size-3.5" />
            Quitar unidad
          </Button>
        ) : (
          <span />
        )}

        <Button
          type="submit"
          size="sm"
          data-testid="matriz-cell-save"
          disabled={isBusy}
          loading={upsertMutation.isPending}
          className="min-h-11 xl:min-h-9"
        >
          Guardar
        </Button>
      </div>
    </form>
  );
}

export function MatrizCellPopover({
  taskId,
  taskTitle,
  taskFolio,
  granUnidad,
  estados,
  asignacionActual,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  asDialog = false,
}: MatrizCellPopoverProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;

  if (asDialog) {
    return (
      <Dialog open={isOpen} onOpenChange={setOpen}>
        {trigger}
        <DialogContent className="max-w-sm p-4">
          <DialogHeader className="p-0 pb-2">
            <DialogTitle className="text-base">
              Seguimiento por Gran Unidad
            </DialogTitle>
            <DialogDescription className="sr-only">
              Actualizar estado y porcentaje de avance de {granUnidad.nombre}
            </DialogDescription>
          </DialogHeader>
          <MatrizCellEditorBody
            taskId={taskId}
            taskTitle={taskTitle}
            taskFolio={taskFolio}
            granUnidad={granUnidad}
            estados={estados}
            asignacionActual={asignacionActual}
            onClose={() => setOpen(false)}
            isOpen={isOpen}
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      {trigger ? <PopoverTrigger asChild>{trigger}</PopoverTrigger> : null}
      <PopoverContent
        align="center"
        side="bottom"
        sideOffset={6}
        className="w-80 max-w-[calc(100vw-2rem)] p-3.5"
      >
        <MatrizCellEditorBody
          taskId={taskId}
          taskTitle={taskTitle}
          taskFolio={taskFolio}
          granUnidad={granUnidad}
          estados={estados}
          asignacionActual={asignacionActual}
          onClose={() => setOpen(false)}
          isOpen={isOpen}
        />
      </PopoverContent>
    </Popover>
  );
}
