import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { TaskUnidadSummary } from "@/fetchers/grandes-unidades";
import { cn } from "@/lib/cn";

type UnidadChipsProps = {
  unidades?: TaskUnidadSummary[] | null;
  max?: number;
  showPct?: boolean;
  className?: string;
};

function formatUnidadTooltipLine(u: TaskUnidadSummary): string {
  const statusLabel = u.estadoNombre || "Sin estado";
  if (u.excluirDePromedio) {
    return `${u.sigla} · ${u.nombre}: ${statusLabel}`;
  }
  const pct = u.cuentaComoCumplido ? 100 : Math.round(u.porcentaje ?? 0);
  return `${u.sigla} · ${u.nombre}: ${statusLabel} (${pct}%)`;
}

export function UnidadChips({
  unidades,
  max = 3,
  showPct = false,
  className,
}: UnidadChipsProps) {
  if (!unidades || unidades.length === 0) return null;

  const sorted = [...unidades].sort((a, b) => a.orden - b.orden);
  const visible = sorted.slice(0, max);
  const hidden = sorted.length - visible.length;

  return (
    <div
      className={cn(
        "flex max-w-full min-w-0 flex-wrap items-center gap-1 overflow-hidden",
        className,
      )}
    >
      {visible.map((u) => {
        const pct = u.cuentaComoCumplido ? 100 : Math.round(u.porcentaje ?? 0);
        const showUnidadPct = showPct && !u.excluirDePromedio && pct > 0;
        return (
          <span
            key={u.granUnidadId}
            title={formatUnidadTooltipLine(u)}
            className="inline-flex h-5 max-w-full shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium leading-none text-foreground"
            style={{
              borderColor: `${u.color}55`,
              backgroundColor: `${u.color}14`,
            }}
          >
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: u.color }}
            />
            <span className="truncate font-mono">{u.sigla}</span>
            {showUnidadPct ? (
              <span className="tabular-nums text-muted-foreground">{pct}%</span>
            ) : null}
          </span>
        );
      })}

      {hidden > 0 && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex h-5 shrink-0 cursor-default items-center rounded-sm border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
                +{hidden}
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs py-1.5">
              <ul className="space-y-1 text-left text-[11px]">
                {sorted.map((u) => {
                  const statusLabel = u.estadoNombre || "Sin estado";
                  const pct = u.cuentaComoCumplido
                    ? 100
                    : Math.round(u.porcentaje ?? 0);
                  return (
                    <li
                      key={u.granUnidadId}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: u.color }}
                        />
                        <span className="font-mono font-semibold">
                          {u.sigla}
                        </span>
                        <span className="truncate text-muted-foreground">
                          {u.nombre}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {u.excluirDePromedio
                          ? statusLabel
                          : `${statusLabel} · ${pct}%`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
    </div>
  );
}
