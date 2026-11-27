import { Mail, Phone } from "lucide-react";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import type { PersonaSigefanbDto } from "@/fetchers/personas";
import { cn } from "@/lib/cn";
import { resolveCargoDistinto, resolveGradoLimpio } from "@/lib/grado-cargo";
import {
  componentLogo,
  deriveMilitaryCategory,
  maskCedula,
  rankInsignia,
} from "@/lib/military-assets";
import { useInstitucionStore } from "@/store/institucion";
import { ResponsableContactActions } from "./responsable-contact-actions";
import { ResponsableTypeBadge } from "./responsable-type-badge";
import {
  type ResponsableDisplay,
  sanitizeContactEmail,
} from "./responsable-utils";

export type ResponsableCardProps = {
  responsable: ResponsableDisplay;
  workspaceId?: string | null;
  compact?: boolean;
  showActions?: boolean;
  canEditContact?: boolean;
  canInvite?: boolean;
  isUnassigning?: boolean;
  onContactUpdated?: (persona: PersonaSigefanbDto) => void;
  onUnassign?: () => unknown;
  onNavigateAway?: () => void;
  className?: string;
};

export function ResponsableCard({
  responsable,
  workspaceId,
  compact = false,
  showActions = true,
  canEditContact,
  canInvite,
  isUnassigning = false,
  onContactUpdated,
  onUnassign,
  onNavigateAway,
  className,
}: ResponsableCardProps) {
  const grados = useInstitucionStore((state) => state.grados);
  const gradoLimpio = resolveGradoLimpio(
    responsable.grado ?? responsable.cargo,
    {
      grados,
      componente: responsable.componente,
      unidad: responsable.unidad,
    },
  );
  const cargoLimpio = resolveCargoDistinto(responsable.cargo, gradoLimpio, {
    grados,
    componente: responsable.componente,
    unidad: responsable.unidad,
  });
  const insignia = gradoLimpio
    ? rankInsignia(gradoLimpio, responsable.componente, responsable.unidad)
    : null;
  const compLogo = responsable.componente
    ? componentLogo(responsable.componente)
    : null;
  const categoria =
    responsable.categoria ??
    (gradoLimpio ? deriveMilitaryCategory(gradoLimpio) : null);
  const maskedCedula = responsable.cedula
    ? maskCedula(responsable.cedula, responsable.nacionalidad)
    : "";
  const sanitizedCorreo = sanitizeContactEmail(responsable.correo);

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-lg border border-border/80 bg-muted/20 p-3.5",
        compact && "gap-2 p-2.5",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <PersonaFoto
          userId={responsable.userId}
          personaId={responsable.personaId}
          esExterno={responsable.esExterno}
          name={responsable.name}
          fotoUrl={responsable.fotoUrl}
          image={responsable.image}
          cedula={responsable.cedula}
          size={compact ? "md" : "ficha"}
          formato={compact ? "cuadrado" : "retrato"}
        />

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {gradoLimpio ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                {insignia ? (
                  <img
                    src={insignia.src}
                    alt={insignia.name}
                    className={cn(
                      "shrink-0 object-contain",
                      insignia.shape === "vertical"
                        ? "h-5 w-auto"
                        : "h-3.5 w-auto",
                    )}
                  />
                ) : null}
                <span className="truncate font-medium text-xs text-primary">
                  {gradoLimpio}
                </span>
              </span>
            ) : null}
            <ResponsableTypeBadge esExterno={responsable.esExterno} />
          </div>

          <p className="min-w-0">
            <PersonaNombre
              nombres={responsable.nombres}
              apellidos={responsable.apellidos}
              nombreCompleto={responsable.name}
              grado={gradoLimpio}
              cedula={responsable.cedula}
              tieneCedula={Boolean(
                responsable.cedula ||
                gradoLimpio ||
                responsable.apellidos ||
                responsable.nombres ||
                responsable.esExterno,
              )}
              truncateNames={false}
              fallback="Responsable"
              className={cn(
                "line-clamp-2 block break-words font-semibold leading-snug text-foreground",
                compact ? "text-sm" : "text-base",
              )}
            />
          </p>

          {categoria ? (
            <p className="text-xs font-medium text-muted-foreground">
              {categoria}
            </p>
          ) : null}

          {cargoLimpio ? (
            <p className="line-clamp-2 text-xs text-foreground/85">
              {cargoLimpio}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {compLogo || responsable.componente ? (
              <span className="inline-flex items-center gap-1">
                {compLogo ? (
                  <img
                    src={compLogo.src}
                    alt={compLogo.name}
                    className="size-4 shrink-0 object-contain"
                  />
                ) : null}
                <span>{compLogo?.name ?? responsable.componente}</span>
              </span>
            ) : null}
            {responsable.unidad ? (
              <span className="min-w-0 truncate">{responsable.unidad}</span>
            ) : null}
            {maskedCedula ? (
              <span className="font-mono text-[11px]">{maskedCedula}</span>
            ) : null}
          </div>

          {responsable.telefono || sanitizedCorreo ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5 text-xs text-muted-foreground">
              {responsable.telefono ? (
                <span className="inline-flex items-center gap-1">
                  <Phone className="size-3 shrink-0" />
                  <span>{responsable.telefono}</span>
                </span>
              ) : null}
              {sanitizedCorreo ? (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <Mail className="size-3 shrink-0" />
                  <span className="truncate">{sanitizedCorreo}</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {showActions ? (
        <ResponsableContactActions
          personaId={responsable.personaId}
          workspaceId={workspaceId}
          esExterno={responsable.esExterno}
          name={responsable.name}
          cedula={responsable.cedula}
          telefono={responsable.telefono}
          correo={sanitizedCorreo}
          canEditContact={canEditContact}
          canInvite={canInvite}
          compact={compact}
          showEmptyState
          isUnassigning={isUnassigning}
          onContactUpdated={onContactUpdated}
          onUnassign={onUnassign}
          onNavigateAway={onNavigateAway}
        />
      ) : null}
    </div>
  );
}
