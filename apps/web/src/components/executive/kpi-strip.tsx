import { Link } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExecutiveKpis } from "@/fetchers/executive";
import { cn } from "@/lib/cn";

type KpiStripProps = {
  workspaceId: string;
  kpis?: ExecutiveKpis;
  isLoading: boolean;
};

type KpiCardItem = {
  id: string;
  label: string;
  value: string;
  sublabel: string;
  dotClass: string;
  surfaceClass: string;
  valueClass?: string;
  spanTwoMobile?: boolean;
  to?:
    | "/dashboard/workspace/$workspaceId/ordenes"
    | "/dashboard/workspace/$workspaceId/my-tasks";
};

export function KpiStrip({ workspaceId, kpis, isLoading }: KpiStripProps) {
  if (isLoading && !kpis) {
    return (
      <div className="@container">
        <section
          aria-label="Indicadores de gestión"
          className="grid grid-cols-2 gap-3 @[28rem]:grid-cols-[repeat(auto-fit,minmax(10.75rem,1fr))]"
        >
          {[1, 2, 3, 4, 5].map((item) => (
            <div
              key={item}
              className={cn(
                "rounded-xl border border-border/80 bg-card px-3 py-3 sm:p-4",
                item === 5 && "col-span-2 @[28rem]:col-span-1",
              )}
            >
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2.5 h-7 w-12" />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
          ))}
        </section>
      </div>
    );
  }

  const data = kpis ?? {
    vencidas: 0,
    vencenHoy: 0,
    vencenSemana: 0,
    ordenesPendientes: 0,
    cumplimientoATiempoPct: null,
    cumplimientoEnPlazo: 0,
    cumplimientoBase: 0,
    totalAbiertas: 0,
    totalCompletadas: 0,
  };

  const items: KpiCardItem[] = [
    {
      id: "vencidas",
      label: "Vencidas",
      value: String(data.vencidas),
      sublabel: data.vencidas > 0 ? "Requieren atención" : "Sin retrasos",
      dotClass: data.vencidas > 0 ? "bg-red-500" : "bg-muted-foreground/40",
      surfaceClass:
        data.vencidas > 0
          ? "border-red-500/30 bg-red-500/[0.03] dark:bg-red-500/[0.05]"
          : "border-border/80 bg-card",
      valueClass:
        data.vencidas > 0 ? "text-red-600 dark:text-red-400" : undefined,
      to: "/dashboard/workspace/$workspaceId/my-tasks",
    },
    {
      id: "vencen-hoy",
      label: "Vencen hoy",
      value: String(data.vencenHoy),
      sublabel: data.vencenHoy > 0 ? "Cierre jornada" : "Despacho al día",
      dotClass: data.vencenHoy > 0 ? "bg-amber-500" : "bg-muted-foreground/40",
      surfaceClass:
        data.vencenHoy > 0
          ? "border-amber-500/30 bg-amber-500/[0.03] dark:bg-amber-500/[0.05]"
          : "border-border/80 bg-card",
      valueClass:
        data.vencenHoy > 0 ? "text-amber-700 dark:text-amber-400" : undefined,
      to: "/dashboard/workspace/$workspaceId/my-tasks",
    },
    {
      id: "esta-semana",
      label: "Esta semana",
      value: String(data.vencenSemana),
      sublabel: "Próximos 7 días",
      dotClass: "bg-[#213368] dark:bg-[#4f72c4]",
      surfaceClass: "border-border/80 bg-card",
      to: "/dashboard/workspace/$workspaceId/my-tasks",
    },
    {
      id: "ordenes-pendientes",
      label: "Órdenes pendientes",
      value: String(data.ordenesPendientes),
      sublabel: `${data.totalAbiertas} tareas abiertas`,
      dotClass: "bg-[#556b2f] dark:bg-[#7fa646]",
      surfaceClass: "border-border/80 bg-card",
      to: "/dashboard/workspace/$workspaceId/ordenes",
    },
    {
      id: "cumplimiento",
      label: "Cumplimiento",
      value:
        data.cumplimientoATiempoPct !== null
          ? `${data.cumplimientoATiempoPct}%`
          : "—",
      sublabel:
        data.cumplimientoBase > 0
          ? `${data.cumplimientoEnPlazo} de ${data.cumplimientoBase} en plazo`
          : `${data.totalCompletadas} finalizadas`,
      dotClass: "bg-emerald-500",
      surfaceClass: "border-border/80 bg-card",
      valueClass:
        data.cumplimientoATiempoPct !== null &&
        data.cumplimientoATiempoPct >= 80
          ? "text-emerald-700 dark:text-emerald-400"
          : undefined,
      spanTwoMobile: true,
    },
  ];

  return (
    <div className="@container">
      <section
        aria-label="Indicadores de gestión"
        className="grid grid-cols-2 gap-3 @[28rem]:grid-cols-[repeat(auto-fit,minmax(10.75rem,1fr))]"
      >
        {items.map((item) => {
          const cardClasses = cn(
            "flex min-h-11 min-w-0 flex-col justify-between rounded-xl border px-3 py-3 transition-colors sm:p-4",
            item.surfaceClass,
            item.spanTwoMobile && "col-span-2 @[28rem]:col-span-1",
            item.to &&
              "outline-none hover:border-foreground/25 hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-ring",
          );

          const inner = (
            <>
              <div className="flex items-start justify-between gap-2">
                <span
                  title={item.label}
                  className="font-medium leading-tight text-muted-foreground text-xs"
                >
                  {item.label}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 size-2 shrink-0 rounded-full",
                    item.dotClass,
                  )}
                />
              </div>
              <p
                className={cn(
                  "mt-2 font-semibold text-2xl text-foreground tracking-tight tabular-nums sm:text-[26px]",
                  item.valueClass,
                )}
              >
                {item.value}
              </p>
              <p
                title={item.sublabel}
                className="mt-1 leading-snug text-[11px] text-muted-foreground tabular-nums"
              >
                {item.sublabel}
              </p>
            </>
          );

          if (item.to) {
            return (
              <Link
                key={item.id}
                to={item.to}
                params={{ workspaceId }}
                className={cardClasses}
              >
                {inner}
              </Link>
            );
          }

          return (
            <div key={item.id} className={cardClasses}>
              {inner}
            </div>
          );
        })}
      </section>
    </div>
  );
}
