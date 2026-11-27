import { AlertTriangle, ChevronRight, Clock } from "lucide-react";
import type { SeguimientoUnidadItem } from "@/fetchers/grandes-unidades";
import { cn } from "@/lib/cn";
import { SemaforoBadge } from "./semaforo-badge";

type UnidadSeguimientoCardProps = {
  unidad: SeguimientoUnidadItem;
  rankIndex?: number | null;
  onSelect: (unidad: SeguimientoUnidadItem) => void;
};

export function UnidadSeguimientoCard({
  unidad,
  rankIndex,
  onSelect,
}: UnidadSeguimientoCardProps) {
  const pct = unidad.porcentajePromedio ?? 0;
  const barWidth = unidad.totalAsignadas > 0 ? Math.max(4, pct) : 0;

  return (
    <button
      type="button"
      data-testid={`unidad-card-${unidad.sigla}`}
      data-semaforo={unidad.semaforo}
      onClick={() => onSelect(unidad)}
      aria-label={`Ver seguimiento de ${unidad.sigla} ${unidad.nombre}`}
      className={cn(
        "group relative flex min-w-0 w-full flex-col overflow-hidden rounded-xl border bg-card text-left outline-none transition-all hover:border-foreground/25 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring",
        unidad.semaforo === "rojo"
          ? "border-red-500/40"
          : unidad.semaforo === "ambar"
            ? "border-amber-500/40"
            : "border-border/80",
      )}
    >
      <div
        aria-hidden="true"
        className="h-1.5 w-full shrink-0"
        style={{ backgroundColor: unidad.color }}
      />

      <div className="flex flex-1 flex-col gap-3 p-4">
        {/* Cabecera: sigla + nombre + semáforo */}
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <span
              className="inline-flex min-w-12 shrink-0 items-center justify-center rounded-md border px-2 py-1 font-mono font-semibold text-xs text-foreground"
              style={{
                borderColor: `${unidad.color}55`,
                backgroundColor: `${unidad.color}18`,
              }}
            >
              {unidad.sigla}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {rankIndex != null ? (
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                    #{rankIndex + 1}
                  </span>
                ) : null}
                <h3
                  title={unidad.nombre}
                  className="line-clamp-2 font-semibold text-sm leading-snug text-foreground"
                >
                  {unidad.nombre}
                </h3>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {unidad.semaforoMotivo}
              </p>
            </div>
          </div>

          <SemaforoBadge
            semaforo={unidad.semaforo}
            motivo={unidad.semaforoMotivo}
          />
        </div>

        {/* Porcentaje + barra */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-muted-foreground">Cumplimiento</span>
            <span
              data-testid={`unidad-card-pct-${unidad.sigla}`}
              className="font-mono text-2xl font-bold leading-none tabular-nums text-foreground"
            >
              {unidad.porcentajePromedio != null ? `${pct}%` : "—"}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${barWidth}%`,
                backgroundColor: unidad.color,
              }}
            />
          </div>
        </div>

        {/* Contadores compactos */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
          <span className="inline-flex items-center rounded-md bg-muted/65 px-2 py-0.5 font-medium text-foreground">
            {unidad.completadas}/{unidad.totalAsignadas} cumplidas
          </span>
          {unidad.enCurso > 0 ? (
            <span className="inline-flex items-center rounded-md bg-muted/45 px-2 py-0.5 text-muted-foreground">
              {unidad.enCurso} en curso
            </span>
          ) : null}
          {unidad.vencidas > 0 ? (
            <span
              data-testid={`unidad-card-vencidas-${unidad.sigla}`}
              className="inline-flex items-center gap-1 rounded-md border border-red-600/30 bg-red-500/10 px-2 py-0.5 font-medium text-red-700 dark:text-red-300"
            >
              <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
              {unidad.vencidas} {unidad.vencidas === 1 ? "vencida" : "vencidas"}
            </span>
          ) : null}
        </div>

        {/* Orden más atrasada */}
        {unidad.ordenMasAtrasada ? (
          <div className="rounded-lg border border-red-500/25 bg-red-500/6 px-2.5 py-2 text-xs">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-red-700 dark:text-red-300">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3 shrink-0" aria-hidden="true" />
                Más atrasada
              </span>
              <span className="shrink-0 font-mono tabular-nums">
                {unidad.ordenMasAtrasada.diasAtraso}{" "}
                {unidad.ordenMasAtrasada.diasAtraso === 1 ? "día" : "días"}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-1 font-medium text-foreground">
              {unidad.ordenMasAtrasada.orderFolio ? (
                <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">
                  {unidad.ordenMasAtrasada.orderFolio}
                </span>
              ) : null}
              {unidad.ordenMasAtrasada.title}
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-border/50 bg-muted/25 px-2.5 py-2 text-xs text-muted-foreground">
            {unidad.totalAsignadas === 0
              ? "Sin órdenes asignadas en este ámbito."
              : "Sin órdenes vencidas."}
          </div>
        )}

        {/* Pie clicable */}
        <div className="mt-auto flex items-center justify-between border-border/50 border-t pt-2.5 text-xs text-muted-foreground">
          <span>
            {unidad.ordenes.length}{" "}
            {unidad.ordenes.length === 1
              ? "orden registrada"
              : "órdenes registradas"}
          </span>
          <span className="inline-flex items-center gap-0.5 font-medium text-foreground/85 transition-transform group-hover:translate-x-0.5">
            Ver detalle
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </button>
  );
}
