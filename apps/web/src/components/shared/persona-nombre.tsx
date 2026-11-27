import { cn } from "@/lib/cn";
import {
  formatPersonaNombre,
  type FormatPersonaNombreInput,
} from "@/lib/persona-nombre";
import { useInstitucionStore } from "@/store/institucion";

export type PersonaNombreProps = Omit<FormatPersonaNombreInput, "grados"> & {
  className?: string;
  truncateNames?: boolean;
};

/**
 * Muestra un nombre militar/SIGEFANB en formato `"GradoAbrev Apellidos, Nombres"`.
 * Con `truncateNames` (por defecto true) trunca únicamente `", Nombres"` al final
 * conservando visibles el grado y los apellidos en columnas estrechas.
 */
export function PersonaNombre({
  className,
  truncateNames = true,
  ...input
}: PersonaNombreProps) {
  const grados = useInstitucionStore((state) => state.grados);
  const formatted = formatPersonaNombre({ ...input, grados });

  if (!formatted.display) {
    return null;
  }

  if (!truncateNames) {
    return (
      <span
        title={formatted.fullTitle || undefined}
        aria-label={formatted.fullTitle || undefined}
        className={cn("min-w-0", className)}
      >
        {formatted.display}
      </span>
    );
  }

  return (
    <span
      title={formatted.fullTitle || undefined}
      aria-label={formatted.fullTitle || undefined}
      className={cn(
        "inline-flex max-w-full min-w-0 items-baseline overflow-hidden whitespace-nowrap",
        className,
      )}
    >
      <span className="shrink-0">{formatted.prefix}</span>
      {formatted.suffix ? (
        <span className="min-w-0 truncate">{formatted.suffix}</span>
      ) : null}
    </span>
  );
}
