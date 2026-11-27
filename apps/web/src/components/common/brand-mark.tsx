import { Landmark } from "lucide-react";
import { cn } from "@/lib/cn";
import { useInstitucionStore } from "@/store/institucion";

type BrandMarkProps = {
  size?: "sm" | "md";
  collapsibleIcon?: boolean;
  className?: string;
};

export function BrandMark({
  size = "sm",
  collapsibleIcon = false,
  className,
}: BrandMarkProps) {
  const isMd = size === "md";
  const marcaCorta = useInstitucionStore((s) => s.marcaCorta);
  const nombreApp = useInstitucionStore((s) => s.nombreApp);
  const logoUrl = useInstitucionStore((s) => s.logoUrl);

  const primaryLabel = marcaCorta.trim() || "Agenda";
  const secondaryLabel = nombreApp.trim() || "Agenda";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          aria-hidden="true"
          className={cn("shrink-0 object-contain", isMd ? "size-8" : "size-7")}
        />
      ) : (
        <Landmark
          aria-hidden="true"
          className={cn("shrink-0 text-primary", isMd ? "size-6" : "size-5")}
        />
      )}
      <span
        className={cn(
          "flex flex-col leading-none",
          collapsibleIcon && "group-data-[collapsible=icon]:hidden",
        )}
      >
        <span
          className={cn(
            "font-sans font-semibold tracking-tight text-foreground",
            isMd ? "text-sm" : "text-[13px]",
          )}
        >
          {primaryLabel}
        </span>
        {secondaryLabel !== primaryLabel ? (
          <span
            className={cn(
              "mt-0.5 font-sans font-normal text-muted-foreground",
              isMd ? "text-xs" : "text-[11px]",
            )}
          >
            {secondaryLabel}
          </span>
        ) : null}
      </span>
    </span>
  );
}

type TricolorBarProps = {
  className?: string;
};

export function TricolorBar({ className }: TricolorBarProps) {
  return (
    <div
      className={cn(
        "flex h-[2px] overflow-hidden rounded-full opacity-90",
        className,
      )}
      aria-hidden="true"
    >
      <span className="flex-1 bg-[#ffe600]" />
      <span className="flex-1 bg-[#0056a2]" />
      <span className="flex-1 bg-[#ec1651]" />
    </div>
  );
}
