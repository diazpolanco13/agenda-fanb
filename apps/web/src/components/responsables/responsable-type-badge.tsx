import { UserCheck, UserRound, UserX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { translateResponsable } from "./responsable-utils";

export type ResponsableTypeBadgeProps = {
  esExterno: boolean;
  cuentaInactiva?: boolean;
  compact?: boolean;
  className?: string;
};

export function ResponsableTypeBadge({
  esExterno,
  cuentaInactiva = false,
  compact = false,
  className,
}: ResponsableTypeBadgeProps) {
  const { t } = useTranslation();

  if (cuentaInactiva) {
    const label = compact
      ? translateResponsable(
          t,
          "tasks:responsable.inactiveAccountShort",
          "Inactiva",
        )
      : translateResponsable(
          t,
          "tasks:responsable.inactiveAccount",
          "Cuenta inactiva",
        );

    return (
      <Badge
        variant="outline"
        size="sm"
        className={cn(
          "shrink-0 border-rose-600/35 bg-rose-500/10 text-rose-800 dark:border-rose-400/35 dark:bg-rose-400/15 dark:text-rose-300",
          className,
        )}
      >
        <UserX className="size-2.5 shrink-0" />
        <span>{label}</span>
      </Badge>
    );
  }

  if (esExterno) {
    const label = compact
      ? translateResponsable(t, "tasks:responsable.externalShort", "Externo")
      : translateResponsable(
          t,
          "tasks:responsable.external",
          "Responsable externo",
        );

    return (
      <Badge
        variant="outline"
        size="sm"
        className={cn(
          "shrink-0 border-amber-600/35 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300",
          className,
        )}
      >
        <UserRound className="size-2.5 shrink-0" />
        <span>{label}</span>
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      size="sm"
      className={cn(
        "shrink-0 border-[#4B5D3A]/35 bg-[#4B5D3A]/10 text-[#3B4B2D] dark:border-[#7fa646]/35 dark:bg-[#7fa646]/15 dark:text-[#b4d67c]",
        className,
      )}
    >
      <UserCheck className="size-2.5 shrink-0" />
      <span>
        {translateResponsable(
          t,
          "tasks:responsable.systemUser",
          "Usuario del sistema",
        )}
      </span>
    </Badge>
  );
}
