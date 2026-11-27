import { UnassignedAvatar } from "@/components/common/unassigned-avatar";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import {
  PERSONA_FOTO_SIZE_CLASSES,
  PersonaFoto,
  type PersonaFotoFormato,
  type PersonaFotoSize,
} from "@/components/shared/persona-foto";
import { cn } from "@/lib/cn";

export type ResponsableAvatarSize = PersonaFotoSize;

type ResponsableAvatarProps = {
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
  showHoverCard?: boolean;
  assigned?: boolean;
  size?: ResponsableAvatarSize;
  formato?: PersonaFotoFormato;
  loading?: "lazy" | "eager";
  ring?: "auto" | "none";
  className?: string;
  fallbackClassName?: string;
  alt?: string;
};

/**
 * Avatar institucional reutilizable para responsables en Gantt, Tablero, Lista,
 * Carga de trabajo, Fichas y Personas. Delega el renderizado en `PersonaFoto`
 * y opcionalmente envuelve en `ResponsableTarjeta`.
 */
export function ResponsableAvatar({
  userId,
  personaId,
  esExterno,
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
  workspaceId,
  showHoverCard = false,
  assigned = true,
  size = "sm",
  formato,
  loading,
  ring,
  className,
  fallbackClassName,
  alt,
}: ResponsableAvatarProps) {
  const resolvedFormato: PersonaFotoFormato =
    formato ?? (size === "ficha" ? "retrato" : "cuadrado");

  if (!assigned) {
    return (
      <UnassignedAvatar
        className={cn(
          PERSONA_FOTO_SIZE_CLASSES[resolvedFormato][size],
          className,
        )}
      />
    );
  }

  const isExternal = esExterno ?? Boolean(personaId && !userId);

  const avatar = (
    <PersonaFoto
      userId={userId}
      personaId={personaId}
      esExterno={isExternal}
      name={name}
      fotoUrl={fotoUrl}
      image={image}
      cedula={cedula}
      size={size}
      formato={resolvedFormato}
      loading={loading}
      ring={ring}
      className={className}
      fallbackClassName={fallbackClassName}
      alt={alt}
    />
  );

  const hasHoverDetails = Boolean(
    name || grado || componente || unidad || cedula || cargo,
  );
  if (showHoverCard && hasHoverDetails) {
    return (
      <ResponsableTarjeta
        responsable={{
          userId: userId ?? null,
          personaId: personaId ?? null,
          esExterno: isExternal,
          name: name ?? null,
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
      >
        {avatar}
      </ResponsableTarjeta>
    );
  }

  return avatar;
}
