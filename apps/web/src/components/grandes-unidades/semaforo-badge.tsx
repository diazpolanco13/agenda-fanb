import type {
  SemaforoUnidadColor,
  SemaforoUnidadUmbrales,
} from "@/fetchers/grandes-unidades";
import { cn } from "@/lib/cn";

export const SEMAFORO_META: Record<
  SemaforoUnidadColor,
  {
    label: string;
    shortLabel: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  verde: {
    label: "En cumplimiento",
    shortLabel: "Verde",
    dotClass: "bg-emerald-500",
    badgeClass:
      "border-emerald-600/30 bg-emerald-500/12 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  ambar: {
    label: "En alerta",
    shortLabel: "Ámbar",
    dotClass: "bg-amber-500",
    badgeClass:
      "border-amber-600/35 bg-amber-500/12 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-300",
  },
  rojo: {
    label: "Crítico",
    shortLabel: "Rojo",
    dotClass: "bg-red-500",
    badgeClass:
      "border-red-600/35 bg-red-500/12 text-red-700 dark:border-red-400/35 dark:bg-red-500/15 dark:text-red-300",
  },
  sin_datos: {
    label: "Sin órdenes",
    shortLabel: "Sin datos",
    dotClass: "bg-muted-foreground/50",
    badgeClass:
      "border-border bg-muted/60 text-muted-foreground dark:bg-muted/40",
  },
};

type SemaforoBadgeProps = {
  semaforo: SemaforoUnidadColor;
  motivo?: string;
  compact?: boolean;
  className?: string;
};

export function SemaforoBadge({
  semaforo,
  motivo,
  compact = false,
  className,
}: SemaforoBadgeProps) {
  const meta = SEMAFORO_META[semaforo];
  return (
    <span
      title={motivo || meta.label}
      data-semaforo={semaforo}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border font-medium leading-none",
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        meta.badgeClass,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "shrink-0 rounded-full",
          compact ? "size-1.5" : "size-2",
          meta.dotClass,
        )}
      />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function formatUmbralesResumen(
  umbrales: SemaforoUnidadUmbrales,
): string {
  const rojoExtra: string[] = [];
  if (umbrales.rojoDiasAtraso > 0) {
    rojoExtra.push(`≥ ${umbrales.rojoDiasAtraso} d atraso`);
  }
  if (umbrales.rojoMinVencidas > 0) {
    rojoExtra.push(`≥ ${umbrales.rojoMinVencidas} venc.`);
  }
  const rojoTail = rojoExtra.length > 0 ? ` o ${rojoExtra.join(" / ")}` : "";
  const ambarDias =
    umbrales.ambarDiasAtraso > 0
      ? ` o ≥ ${umbrales.ambarDiasAtraso} d atraso`
      : " o vencida";
  return `Verde ≥ ${umbrales.verdeMinPct}% · Ámbar ≥ ${umbrales.ambarMinPct}%${ambarDias} · Rojo < ${umbrales.ambarMinPct}%${rojoTail}`;
}
