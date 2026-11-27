import { type ReactNode, useState } from "react";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/cn";
import { resolveGradoLimpio } from "@/lib/grado-cargo";
import { formatPersonaNombre } from "@/lib/persona-nombre";
import { useInstitucionStore } from "@/store/institucion";
import { ResponsableCard } from "./responsable-card";
import {
  isResponsableAssigned,
  type ResponsableDisplay,
} from "./responsable-utils";

export type ResponsableTarjetaProps = {
  responsable: ResponsableDisplay | null | undefined;
  workspaceId?: string | null;
  children: ReactNode;
  triggerClassName?: string;
  triggerLabel?: string;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  canEditContact?: boolean;
  canInvite?: boolean;
  disabled?: boolean;
  isUnassigning?: boolean;
  onUnassign?: () => unknown;
};

/**
 * Disparador único accesible y tarjeta flotante de responsable:
 * Popover en escritorio (>=768px) y Sheet inferior en teléfono (<768px).
 * Detiene la propagación del clic para no activar tarjetas o filas contenedoras.
 */
export function ResponsableTarjeta({
  responsable,
  workspaceId,
  children,
  triggerClassName,
  triggerLabel,
  side = "bottom",
  align = "start",
  canEditContact,
  canInvite,
  disabled = false,
  isUnassigning = false,
  onUnassign,
}: ResponsableTarjetaProps) {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile(768);
  const grados = useInstitucionStore((state) => state.grados);

  const hasContent = Boolean(
    responsable &&
    (isResponsableAssigned(responsable) ||
      responsable.name ||
      responsable.grado ||
      responsable.componente ||
      responsable.unidad ||
      responsable.cargo ||
      responsable.cedula),
  );

  if (disabled || !hasContent || !responsable) {
    return <>{children}</>;
  }

  const gradoLimpio = resolveGradoLimpio(
    responsable.grado ?? responsable.cargo,
    {
      grados,
      componente: responsable.componente,
      unidad: responsable.unidad,
    },
  );
  const formatted = formatPersonaNombre({
    grado: gradoLimpio,
    apellidos: responsable.apellidos,
    nombres: responsable.nombres,
    nombreCompleto: responsable.name,
    cedula: responsable.cedula,
    tieneCedula: Boolean(
      responsable.cedula ||
      gradoLimpio ||
      responsable.apellidos ||
      responsable.nombres ||
      responsable.esExterno,
    ),
    grados,
    fallback: "Responsable",
  });

  const handleUnassign = onUnassign
    ? async () => {
        await onUnassign();
        setOpen(false);
      }
    : undefined;

  const accessibleLabel =
    triggerLabel ?? `Ver ficha de ${formatted.display || "responsable"}`;

  const triggerButton = (
    <button
      type="button"
      data-slot="responsable-tarjeta-trigger"
      aria-label={accessibleLabel}
      onClick={(event) => {
        event.stopPropagation();
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.stopPropagation();
        }
      }}
      className={cn(
        "group/resp inline-flex max-w-full min-w-0 cursor-pointer items-center rounded-sm text-left transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        triggerClassName,
      )}
    >
      {children}
    </button>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger render={triggerButton} />
        <SheetPopup
          side="bottom"
          data-slot="responsable-tarjeta-sheet"
          className="max-h-[85dvh] rounded-t-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <SheetHeader className="pb-2">
            <SheetTitle className="truncate text-base">
              {formatted.display || "Responsable"}
            </SheetTitle>
            <SheetDescription>
              Ficha institucional del responsable
            </SheetDescription>
          </SheetHeader>
          <SheetPanel className="pb-5">
            <ResponsableCard
              responsable={responsable}
              workspaceId={workspaceId}
              canEditContact={canEditContact}
              canInvite={canInvite}
              isUnassigning={isUnassigning}
              onUnassign={handleUnassign}
              onNavigateAway={() => setOpen(false)}
              showActions
            />
          </SheetPanel>
        </SheetPopup>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={triggerButton} />
      <PopoverPopup
        side={side}
        align={align}
        data-slot="responsable-tarjeta-popover"
        className="w-[min(24rem,calc(100vw-2rem))] p-0"
        onClick={(event) => event.stopPropagation()}
      >
        <ResponsableCard
          responsable={responsable}
          workspaceId={workspaceId}
          canEditContact={canEditContact}
          canInvite={canInvite}
          isUnassigning={isUnassigning}
          onUnassign={handleUnassign}
          onNavigateAway={() => setOpen(false)}
          showActions
          className="border-0 bg-transparent shadow-none"
        />
      </PopoverPopup>
    </Popover>
  );
}
