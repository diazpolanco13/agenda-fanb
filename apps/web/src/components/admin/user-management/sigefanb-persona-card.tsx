import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import { Badge } from "@/components/ui/badge";
import type { SigefanbPersonalItem } from "@/fetchers/sigefanb";
import { cn } from "@/lib/cn";
import {
  componentLogo,
  deriveMilitaryCategory,
  maskCedula,
  rankInsignia,
} from "@/lib/military-assets";

type SigefanbPersonaCardProps = {
  persona: SigefanbPersonalItem;
  maskCedulaDisplay?: boolean;
  badge?: ReactNode;
  className?: string;
};

/**
 * Ficha oficial de solo lectura para previsualizar personal consultado en SIGEFANB.
 */
export function SigefanbPersonaCard({
  persona,
  maskCedulaDisplay = false,
  badge,
  className,
}: SigefanbPersonaCardProps) {
  const { t } = useTranslation();

  const insignia =
    rankInsignia(persona.grado, persona.componente, persona.unidad) ??
    (persona.insignia
      ? {
          name: persona.grado || "Insignia",
          src: persona.insignia,
          shape: "horizontal" as const,
        }
      : null);
  const compLogo = persona.componente
    ? componentLogo(persona.componente)
    : null;
  const categoria = persona.categoria ?? deriveMilitaryCategory(persona.grado);
  const cedulaText = maskCedulaDisplay
    ? (persona.cedulaEnmascarada ??
      maskCedula(persona.cedula, persona.nacionalidad))
    : `${persona.nacionalidad}-${persona.cedula}`;

  return (
    <div
      className={cn("space-y-3 rounded-lg border bg-muted/25 p-3.5", className)}
    >
      <div className="flex items-start gap-3">
        <ResponsableAvatar
          name={persona.nombreCompleto}
          fotoUrl={persona.fotoUrl}
          image={persona.fotoUrl}
          cedula={persona.cedula}
          nacionalidad={persona.nacionalidad}
          grado={persona.grado}
          componente={persona.componente}
          unidad={persona.unidad}
          size="xl"
          formato="retrato"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {insignia ? (
              <img
                src={insignia.src}
                alt={insignia.name}
                className={cn(
                  "shrink-0 object-contain",
                  insignia.shape === "vertical" ? "h-5 w-auto" : "h-3.5 w-auto",
                )}
              />
            ) : null}
            <span className="text-sm font-semibold leading-snug text-foreground">
              {persona.nombreCompleto}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono tabular-nums">{cedulaText}</span>
            {persona.grado ? (
              <Badge variant="outline" size="sm">
                {persona.grado}
              </Badge>
            ) : null}
            {badge}
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-2 border-t border-border/60 pt-2.5 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">
            {t("settings:adminUsers.create.grado")}
          </dt>
          <dd className="mt-0.5 font-medium text-foreground">
            {persona.grado || "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            {t("settings:adminUsers.create.categoria")}
          </dt>
          <dd className="mt-0.5 font-medium text-foreground">
            {categoria || "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            {t("settings:adminUsers.create.componente")}
          </dt>
          <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
            {compLogo ? (
              <img
                src={compLogo.src}
                alt={compLogo.name}
                className="size-4 shrink-0 object-contain"
              />
            ) : null}
            <span>{compLogo?.name ?? persona.componente ?? "—"}</span>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            {t("settings:adminUsers.create.unidad")}
          </dt>
          <dd className="mt-0.5 font-medium text-foreground">
            {persona.unidad || "—"}
          </dd>
        </div>
        {persona.cargo ? (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">
              {t("settings:adminUsers.create.cargo")}
            </dt>
            <dd className="mt-0.5 font-medium text-foreground">
              {persona.cargo}
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
