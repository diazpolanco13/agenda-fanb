import { ResponsableAvatar } from "@/components/responsable-avatar";
import { cn } from "@/lib/cn";

type AssigneeAvatarProps = {
  userId?: string | null;
  personaId?: string | null;
  esExterno?: boolean;
  name: string | null | undefined;
  nombres?: string | null;
  apellidos?: string | null;
  fotoUrl?: string | null;
  image: string | null | undefined;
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
  assigned: boolean;
  className?: string;
  fallbackClassName?: string;
};

export function AssigneeAvatar({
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
  assigned,
  className,
  fallbackClassName,
}: AssigneeAvatarProps) {
  return (
    <ResponsableAvatar
      userId={userId}
      personaId={personaId}
      esExterno={esExterno}
      name={name}
      nombres={nombres}
      apellidos={apellidos}
      fotoUrl={fotoUrl}
      image={image}
      cedula={cedula}
      nacionalidad={nacionalidad}
      grado={grado}
      categoria={categoria}
      componente={componente}
      unidad={unidad}
      cargo={cargo}
      telefono={telefono}
      correo={correo}
      workspaceId={workspaceId}
      showHoverCard={showHoverCard}
      assigned={assigned}
      size="xs"
      className={cn("size-4.5", className)}
      fallbackClassName={fallbackClassName}
    />
  );
}
