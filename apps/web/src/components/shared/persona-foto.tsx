import { useCallback, useState } from "react";
import { useResponsableFoto } from "@/hooks/use-responsable-foto";
import { cn } from "@/lib/cn";
import { resolveAvatarSrc } from "@/lib/resolve-avatar-src";

export const PERSONA_FOTO_POSITION_TOKEN = "--persona-foto-position";
export const PERSONA_FOTO_DEFAULT_POSITION = "50% 18%";

export type PersonaFotoSize = "xs" | "sm" | "md" | "lg" | "xl" | "ficha";
export type PersonaFotoFormato = "cuadrado" | "retrato";

export const PERSONA_FOTO_SIZE_CLASSES: Record<
  PersonaFotoFormato,
  Record<PersonaFotoSize, string>
> = {
  cuadrado: {
    xs: "size-4.5 rounded-[4px] text-[9px]",
    sm: "size-6 rounded-md text-[10px]",
    md: "size-8 rounded-md text-xs",
    lg: "size-14 rounded-lg text-base",
    xl: "size-18 rounded-lg text-xl",
    ficha: "size-20 sm:size-24 rounded-xl text-xl sm:text-2xl",
  },
  retrato: {
    xs: "w-4.5 aspect-[3/4] rounded-[4px] text-[9px]",
    sm: "w-6 aspect-[3/4] rounded-md text-[10px]",
    md: "w-8 aspect-[3/4] rounded-md text-xs",
    lg: "w-14 aspect-[3/4] rounded-lg text-base",
    xl: "w-16 aspect-[3/4] rounded-lg text-lg",
    ficha: "w-20 sm:w-24 aspect-[3/4] rounded-xl text-xl sm:text-2xl",
  },
};

export type PersonaFotoProps = {
  userId?: string | null;
  personaId?: string | null;
  esExterno?: boolean;
  name?: string | null;
  fotoUrl?: string | null;
  image?: string | null;
  cedula?: string | null;
  size?: PersonaFotoSize;
  formato?: PersonaFotoFormato;
  ring?: "auto" | "none";
  alt?: string;
  loading?: "lazy" | "eager";
  className?: string;
  imgClassName?: string;
  fallbackClassName?: string;
};

/**
 * Marco reutilizable para fotografías de personas y militares SIGEFANB.
 * Usa formato cuadrado con esquinas suavizadas (o retrato 3:4 en fichas),
 * encuadre centralizado mediante `--persona-foto-position` y fallback a
 * imagen local o iniciales institucionales sin saltos de diseño.
 */
export function PersonaFoto({
  userId,
  personaId,
  esExterno,
  name,
  fotoUrl,
  image,
  cedula,
  size = "sm",
  formato,
  ring = "auto",
  alt,
  loading = "eager",
  className,
  imgClassName,
  fallbackClassName,
}: PersonaFotoProps) {
  const { src, initials, swatch, markFailed } = useResponsableFoto({
    userId,
    personaId,
    cedula,
    fotoUrl,
    image,
    name,
  });

  const resolvedSrc = src ? resolveAvatarSrc(src) : undefined;
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const isLoaded = Boolean(resolvedSrc && loadedSrc === resolvedSrc);

  const handleImgRef = useCallback(
    (node: HTMLImageElement | null) => {
      if (!node || !node.complete || !resolvedSrc) return;
      if (node.naturalWidth > 0) {
        setLoadedSrc(resolvedSrc);
      } else {
        markFailed(src);
      }
    },
    [resolvedSrc, src, markFailed],
  );

  const resolvedFormato: PersonaFotoFormato =
    formato ?? (size === "ficha" ? "retrato" : "cuadrado");
  const isExternal = esExterno ?? Boolean(personaId && !userId);
  const ringClasses =
    ring === "none"
      ? undefined
      : isExternal
        ? "ring-1.5 ring-amber-500/75 dark:ring-amber-400/75"
        : "ring-1 ring-black/10 dark:ring-white/15";

  return (
    <span
      data-slot="persona-foto"
      data-size={size}
      data-formato={resolvedFormato}
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden bg-muted align-middle font-semibold tracking-tight",
        PERSONA_FOTO_SIZE_CLASSES[resolvedFormato][size],
        ringClasses,
        className,
      )}
    >
      <span
        data-slot="persona-foto-fallback"
        aria-hidden={isLoaded || undefined}
        style={
          fallbackClassName
            ? undefined
            : {
                backgroundColor: swatch.fill,
                color: swatch.onFill,
              }
        }
        className={cn(
          "flex size-full items-center justify-center rounded-[inherit]",
          fallbackClassName,
        )}
      >
        {initials}
      </span>
      {resolvedSrc ? (
        <img
          ref={handleImgRef}
          key={resolvedSrc}
          src={resolvedSrc}
          alt={alt ?? name?.trim() ?? ""}
          loading={loading}
          decoding="async"
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth > 0 && resolvedSrc) {
              setLoadedSrc(resolvedSrc);
            } else {
              markFailed(src);
            }
          }}
          onError={() => markFailed(src)}
          className={cn(
            "absolute inset-0 size-full rounded-[inherit] object-persona transition-opacity duration-150",
            isLoaded ? "bg-muted opacity-100" : "opacity-0",
            imgClassName,
          )}
        />
      ) : null}
    </span>
  );
}
