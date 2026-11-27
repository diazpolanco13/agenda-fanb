import {
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  FolderKanban,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatCaracasDueStatus } from "@/components/executive/rank-format";
import { ResponsableContactActions } from "@/components/responsables/responsable-contact-actions";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import { toResponsableDisplay } from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from "@/components/ui/sheet";
import type {
  EstadoAvanceUnidad,
  OrdenEnUnidad,
  SeguimientoUnidadItem,
} from "@/fetchers/grandes-unidades";
import { useUpsertTaskUnidad } from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";
import { SemaforoBadge } from "./semaforo-badge";

type UnidadDrilldownSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  unidad: SeguimientoUnidadItem | null;
  estados: EstadoAvanceUnidad[];
  showProjectName?: boolean;
  onOpenTask: (taskId: string, projectId: string) => void;
};

type OrderFilter = "all" | "pending" | "overdue";

function DrilldownOrderCard({
  workspaceId,
  unidad,
  orden,
  estados,
  canEdit,
  showProjectName,
  onOpenTask,
}: {
  workspaceId: string;
  unidad: SeguimientoUnidadItem;
  orden: OrdenEnUnidad;
  estados: EstadoAvanceUnidad[];
  canEdit: boolean;
  showProjectName: boolean;
  onOpenTask: (taskId: string, projectId: string) => void;
}) {
  const upsertMutation = useUpsertTaskUnidad();
  const [pctInput, setPctInput] = useState(String(orden.porcentajeUnidad));

  useEffect(() => {
    setPctInput(String(orden.porcentajeUnidad));
  }, [orden.porcentajeUnidad]);

  const activeEstado = estados.find((e) => e.id === orden.estadoId) ?? null;
  const isLockedPct = Boolean(
    activeEstado?.cuentaComoCumplido ||
    activeEstado?.excluirDePromedio ||
    orden.cuentaComoCumplido ||
    orden.excluirDePromedio,
  );
  const due = formatCaracasDueStatus(
    orden.dueDate,
    orden.isFinal || orden.cuentaComoCumplido,
  );
  const code =
    orden.orderFolio ??
    (orden.number != null
      ? `${orden.projectSlug}-${orden.number}`
      : orden.projectSlug);

  const handleSelectEstado = async (estado: EstadoAvanceUnidad) => {
    const nextPct = estado.cuentaComoCumplido
      ? 100
      : estado.excluirDePromedio
        ? 0
        : estado.porcentajePorDefecto != null
          ? estado.porcentajePorDefecto
          : orden.porcentajeUnidad;

    try {
      await upsertMutation.mutateAsync({
        taskId: orden.taskId,
        granUnidadId: unidad.granUnidadId,
        estadoId: estado.id,
        porcentaje: nextPct,
      });
      toast.success(`${unidad.sigla}: ${estado.nombre} (${nextPct}%)`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el avance",
      );
    }
  };

  const handleCommitPct = async () => {
    if (!canEdit || isLockedPct) return;
    const parsed = Number(pctInput);
    const clamped = Number.isFinite(parsed)
      ? Math.max(0, Math.min(100, Math.round(parsed)))
      : 0;
    setPctInput(String(clamped));
    if (clamped === orden.porcentajeUnidad) return;
    try {
      await upsertMutation.mutateAsync({
        taskId: orden.taskId,
        granUnidadId: unidad.granUnidadId,
        estadoId: orden.estadoId,
        porcentaje: clamped,
      });
      toast.success(`${unidad.sigla}: avance actualizado a ${clamped}%`);
    } catch (error) {
      setPctInput(String(orden.porcentajeUnidad));
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el porcentaje",
      );
    }
  };

  return (
    <article
      data-testid={`unidad-order-${orden.taskId}`}
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-background p-3.5",
        orden.estaVencida ? "border-red-500/35" : "border-border/80",
      )}
    >
      {/* Cabecera: folio, proyecto, vencimiento y abrir detalle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" size="sm" className="font-mono">
            {code}
          </Badge>
          {showProjectName ? (
            <span className="inline-flex max-w-44 items-center gap-1 truncate rounded bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground">
              <FolderKanban className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{orden.projectName}</span>
            </span>
          ) : null}
          {orden.ejeAccion ? (
            <span className="max-w-44 truncate rounded border border-border/60 bg-muted/35 px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {orden.ejeAccion}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {orden.estaVencida ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-600/30 bg-red-500/10 px-2 py-0.5 font-medium text-[11px] text-red-700 tabular-nums dark:text-red-300">
              <AlertTriangle className="size-3" aria-hidden="true" />
              {orden.diasAtraso} {orden.diasAtraso === 1 ? "día" : "días"} de
              atraso
            </span>
          ) : orden.dueDate ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
              <Clock className="size-3" aria-hidden="true" />
              {due.label}
            </span>
          ) : null}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenTask(orden.taskId, orden.projectId)}
            aria-label={`Abrir orden ${orden.title}`}
            className="min-h-11 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground xl:min-h-8"
          >
            <span>Abrir</span>
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Título + avance */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => onOpenTask(orden.taskId, orden.projectId)}
          className="text-left font-medium text-sm leading-snug text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {orden.title}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span>
            Avance {unidad.sigla}:{" "}
            <strong className="font-mono text-foreground">
              {orden.excluirDePromedio
                ? "Excluido"
                : `${orden.porcentajeUnidad}%`}
            </strong>
          </span>
          {orden.ordenCompletadoPct != null ? (
            <span>
              Orden global:{" "}
              <strong className="font-mono text-foreground">
                {orden.ordenCompletadoPct}%
              </strong>
            </span>
          ) : null}
        </div>

        {!orden.excluirDePromedio ? (
          <div
            aria-hidden="true"
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full transition-[width]"
              style={{
                width: `${orden.porcentajeUnidad}%`,
                backgroundColor: orden.estadoColor || unidad.color,
              }}
            />
          </div>
        ) : null}
      </div>

      {/* Responsable SIGEFANB si existe */}
      {orden.responsable ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/25 px-2.5 py-2">
          <ResponsableTarjeta
            responsable={toResponsableDisplay(orden.responsable)}
            workspaceId={workspaceId}
            triggerClassName="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-0.5 hover:bg-muted/60"
          >
            <PersonaFoto
              userId={orden.responsable.userId}
              personaId={orden.responsable.personaId}
              esExterno={orden.responsable.esExterno}
              name={orden.responsable.name}
              fotoUrl={orden.responsable.fotoUrl}
              image={orden.responsable.fotoUrl}
              cedula={orden.responsable.cedula}
              size="sm"
            />
            <div className="min-w-0 text-left">
              <div className="flex flex-wrap items-center gap-1.5">
                {orden.responsable.insignia ? (
                  <img
                    src={orden.responsable.insignia}
                    alt={orden.responsable.grado ?? ""}
                    className="h-3.5 w-auto shrink-0 object-contain"
                  />
                ) : null}
                <PersonaNombre
                  grado={orden.responsable.grado}
                  apellidos={orden.responsable.apellidos}
                  nombres={orden.responsable.nombres}
                  nombreCompleto={orden.responsable.name}
                  cedula={orden.responsable.cedula}
                  tieneCedula={Boolean(
                    orden.responsable.cedula ||
                    orden.responsable.grado ||
                    orden.responsable.apellidos ||
                    orden.responsable.nombres ||
                    orden.responsable.personaId,
                  )}
                  className="max-w-52 font-medium text-xs text-foreground"
                />
                <ResponsableTypeBadge
                  esExterno={orden.responsable.esExterno}
                  compact
                  className="text-[10px]"
                />
              </div>
              {orden.responsable.unidad || orden.responsable.componente ? (
                <p className="truncate text-[11px] text-muted-foreground">
                  {[orden.responsable.componente, orden.responsable.unidad]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
            </div>
          </ResponsableTarjeta>

          {orden.responsable.telefono || orden.responsable.correo ? (
            <ResponsableContactActions
              personaId={orden.responsable.personaId}
              workspaceId={workspaceId}
              esExterno={orden.responsable.esExterno}
              name={orden.responsable.name}
              telefono={orden.responsable.telefono}
              correo={orden.responsable.correo}
              compact
              canEditContact={false}
              canInvite={false}
            />
          ) : null}
        </div>
      ) : null}

      {/* Edición rápida de estado a 1 toque + % opcional */}
      <div
        data-testid={`drilldown-quick-progress-${orden.taskId}`}
        className="flex flex-col gap-2 border-border/60 border-t pt-2.5"
      >
        {estados.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Configura estados en Ajustes &gt; Estados de avance para actualizar
            con un toque.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {estados.map((estado) => {
              const active = orden.estadoId === estado.id;
              return (
                <button
                  key={estado.id}
                  type="button"
                  data-testid={`drilldown-estado-${orden.taskId}-${estado.id}`}
                  aria-pressed={active}
                  aria-label={`Marcar ${orden.title} como ${estado.nombre} para ${unidad.sigla}`}
                  disabled={!canEdit || upsertMutation.isPending}
                  onClick={() => void handleSelectEstado(estado)}
                  style={
                    active
                      ? {
                          borderColor: estado.color,
                          backgroundColor: `${estado.color}22`,
                        }
                      : undefined
                  }
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-55 xl:min-h-8",
                    active
                      ? "text-foreground ring-1 ring-current/15"
                      : "border-border/80 bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: estado.color }}
                  />
                  <span>{estado.nombre}</span>
                  {active ? <Check className="size-3.5 shrink-0" /> : null}
                </button>
              );
            })}

            {canEdit && !isLockedPct ? (
              <div className="ml-auto flex items-center gap-1">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={pctInput}
                  disabled={upsertMutation.isPending}
                  data-testid={`drilldown-pct-${orden.taskId}`}
                  aria-label={`Porcentaje de ${unidad.sigla} en ${orden.title}`}
                  onChange={(e) => setPctInput(e.target.value)}
                  onBlur={() => void handleCommitPct()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCommitPct();
                    }
                  }}
                  className="w-20 text-right tabular-nums [&_input]:min-h-11 xl:[&_input]:min-h-8"
                />
                <span className="text-xs text-muted-foreground">%</span>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </article>
  );
}

export function UnidadDrilldownSheet({
  open,
  onOpenChange,
  workspaceId,
  unidad,
  estados,
  showProjectName = true,
  onOpenTask,
}: UnidadDrilldownSheetProps) {
  const { canUpdateTasks } = useWorkspacePermission();
  const canEdit = canUpdateTasks();
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");

  useEffect(() => {
    setOrderFilter("all");
  }, [unidad?.granUnidadId]);

  const filteredOrders = useMemo(() => {
    if (!unidad) return [];
    if (orderFilter === "overdue") {
      return unidad.ordenes.filter((o) => o.estaVencida);
    }
    if (orderFilter === "pending") {
      return unidad.ordenes.filter(
        (o) =>
          !o.excluirDePromedio &&
          !o.cuentaComoCumplido &&
          o.porcentajeUnidad < 100,
      );
    }
    return unidad.ordenes;
  }, [unidad, orderFilter]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetPopup
        side="right"
        data-testid="unidad-drilldown-sheet"
        className="w-full max-w-full sm:max-w-2xl"
      >
        {unidad ? (
          <>
            <SheetHeader className="border-border/70 border-b pb-4">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <span
                  className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono font-semibold text-xs text-foreground"
                  style={{
                    borderColor: `${unidad.color}55`,
                    backgroundColor: `${unidad.color}18`,
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: unidad.color }}
                  />
                  {unidad.sigla}
                </span>
                <SemaforoBadge
                  semaforo={unidad.semaforo}
                  motivo={unidad.semaforoMotivo}
                />
              </div>
              <SheetTitle className="text-left text-base sm:text-lg">
                {unidad.nombre}
              </SheetTitle>
              <SheetDescription className="text-left text-xs">
                {unidad.semaforoMotivo}
              </SheetDescription>

              <div className="mt-2 grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">
                    Cumplimiento
                  </p>
                  <p className="font-mono font-semibold text-base tabular-nums text-foreground">
                    {unidad.porcentajePromedio != null
                      ? `${unidad.porcentajePromedio}%`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">Órdenes</p>
                  <p className="font-mono font-semibold text-base tabular-nums text-foreground">
                    {unidad.completadas}/{unidad.totalAsignadas}
                  </p>
                </div>
                <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">Vencidas</p>
                  <p
                    className={cn(
                      "font-mono font-semibold text-base tabular-nums",
                      unidad.vencidas > 0
                        ? "text-red-600 dark:text-red-400"
                        : "text-foreground",
                    )}
                  >
                    {unidad.vencidas}
                  </p>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: "all",
                      label: `Todas (${unidad.ordenes.length})`,
                    },
                    {
                      id: "pending",
                      label: `Pendientes (${unidad.noCompletadas})`,
                    },
                    {
                      id: "overdue",
                      label: `Vencidas (${unidad.vencidas})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={orderFilter === tab.id}
                    onClick={() => setOrderFilter(tab.id)}
                    className={cn(
                      "min-h-11 rounded-lg border px-3 text-xs font-medium transition-colors xl:min-h-8",
                      orderFilter === tab.id
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border/70 bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </SheetHeader>

            <SheetPanel className="space-y-3 py-4">
              {filteredOrders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                  {unidad.ordenes.length === 0
                    ? "Esta gran unidad aún no tiene órdenes asignadas."
                    : "No hay órdenes para el filtro seleccionado."}
                </div>
              ) : (
                filteredOrders.map((orden) => (
                  <DrilldownOrderCard
                    key={orden.taskId}
                    workspaceId={workspaceId}
                    unidad={unidad}
                    orden={orden}
                    estados={estados}
                    canEdit={canEdit}
                    showProjectName={showProjectName}
                    onOpenTask={onOpenTask}
                  />
                ))
              )}
            </SheetPanel>
          </>
        ) : null}
      </SheetPopup>
    </Sheet>
  );
}
