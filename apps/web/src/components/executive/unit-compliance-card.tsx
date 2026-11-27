import { Link } from "@tanstack/react-router";
import { AlertTriangle, ChevronRight, Shield } from "lucide-react";
import { SemaforoBadge } from "@/components/grandes-unidades/semaforo-badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExecutiveUnidadRanking } from "@/fetchers/grandes-unidades";

type UnitComplianceCardProps = {
  workspaceId: string;
  items?: ExecutiveUnidadRanking[];
  isLoading: boolean;
  isError: boolean;
};

export function UnitComplianceCard({
  workspaceId,
  items,
  isLoading,
  isError,
}: UnitComplianceCardProps) {
  const withAssignments =
    items?.filter((item) => item.totalAsignadas > 0) ?? [];
  const displayItems =
    withAssignments.length > 0 ? withAssignments : (items?.slice(0, 6) ?? []);

  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border/80 bg-card">
      <div className="flex items-center justify-between gap-3 border-border/70 border-b px-4 py-3 sm:px-5">
        <h2 className="font-semibold text-sm leading-snug text-foreground xl:text-[15px]">
          Cumplimiento por gran unidad
        </h2>
        <Link
          to="/dashboard/workspace/$workspaceId/unidades"
          params={{ workspaceId }}
          className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-xs font-medium text-primary hover:underline xl:min-h-0"
        >
          <span>Ver tablero</span>
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {isLoading && !items ? (
        <div className="flex flex-col gap-3.5 p-4 sm:p-5">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-3 rounded-full" />
                <Skeleton className="h-3.5 flex-1" />
                <Skeleton className="h-3.5 w-12" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : isError && !items ? (
        <p
          role="alert"
          className="px-4 py-6 text-muted-foreground text-sm sm:px-5"
        >
          No se pudo cargar el cumplimiento por gran unidad.
        </p>
      ) : displayItems.length === 0 ? (
        <div className="flex items-center gap-3 px-4 py-6 text-muted-foreground sm:px-5">
          <Shield
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground/70"
          />
          <p className="text-sm">
            Sin grandes unidades configuradas o asignadas.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border/50">
          {displayItems.map((item) => {
            const pct = item.porcentajePromedio ?? 0;
            const barWidth = item.totalAsignadas > 0 ? Math.max(4, pct) : 0;
            const vencidas = item.vencidas ?? 0;

            return (
              <li key={item.granUnidadId} className="min-w-0">
                <Link
                  to="/dashboard/workspace/$workspaceId/unidades"
                  params={{ workspaceId }}
                  search={{ unidadId: item.granUnidadId }}
                  data-testid={`home-unit-rank-${item.sigla}`}
                  className="flex min-h-11 min-w-0 flex-col justify-center gap-2 px-4 py-3 outline-none transition-colors hover:bg-muted/35 focus-visible:bg-muted/35 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5 xl:min-h-9"
                >
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="shrink-0 font-mono font-semibold text-xs text-foreground">
                        {item.sigla}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {item.nombre}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {item.semaforo ? (
                        <SemaforoBadge
                          semaforo={item.semaforo}
                          motivo={item.semaforoMotivo}
                          compact
                        />
                      ) : null}
                      {vencidas > 0 ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-red-500/12 px-1.5 py-0.5 font-mono text-[10px] font-medium text-red-700 tabular-nums dark:text-red-300">
                          <AlertTriangle className="size-2.5" aria-hidden />
                          {vencidas}
                        </span>
                      ) : null}
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {item.completadas}/{item.totalAsignadas}
                      </span>
                      <span className="font-mono font-semibold text-xs text-foreground tabular-nums">
                        {item.porcentajePromedio != null ? `${pct}%` : "0%"}
                      </span>
                    </div>
                  </div>

                  <div
                    aria-hidden="true"
                    className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full transition-[width]"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
