import type { ReactNode } from "react";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";

type ResponsableHoverCardProps = {
  userId?: string | null;
  personaId?: string | null;
  esExterno?: boolean;
  name?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  fotoUrl?: string | null;
  image?: string | null;
  cedula?: string | null;
  nacionalidad?: string | null;
  grado?: string | null;
  categoria?: string | null;
  componente?: string | null;
  unidad?: string | null;
  cargo?: string | null;
  telefono?: string | null;
  correo?: string | null;
  workspaceId?: string | null;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
};

/**
 * Mantiene compatibilidad con callers existentes delegando en el componente único
 * `ResponsableTarjeta` (Popover en escritorio, Sheet inferior en móvil).
 */
export function ResponsableHoverCard({
  userId = null,
  personaId = null,
  esExterno,
  name = null,
  nombres,
  apellidos,
  fotoUrl,
  image,
  cedula,
  nacionalidad,
  grado,
  categoria,
  componente,
  unidad,
  cargo,
  telefono,
  correo,
  workspaceId,
  children,
  side = "bottom",
  align = "start",
}: ResponsableHoverCardProps) {
  const isExternal = esExterno ?? Boolean(personaId && !userId);
  return (
    <ResponsableTarjeta
      responsable={{
        userId,
        personaId,
        esExterno: isExternal,
        name,
        nombres,
        apellidos,
        fotoUrl,
        image,
        cedula,
        nacionalidad,
        grado,
        categoria,
        componente,
        unidad,
        cargo,
        telefono,
        correo,
      }}
      workspaceId={workspaceId}
      side={side}
      align={align}
    >
      {children}
    </ResponsableTarjeta>
  );
}
