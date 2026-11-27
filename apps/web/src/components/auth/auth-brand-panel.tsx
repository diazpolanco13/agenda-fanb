import { Landmark } from "lucide-react";
import { TricolorBar } from "@/components/common/brand-mark";
import { useInstitucionStore } from "@/store/institucion";

export function AuthBrandPanel() {
  const nombreApp = useInstitucionStore((s) => s.nombreApp);
  const nombreInstitucion = useInstitucionStore((s) => s.nombreInstitucion);
  const subtitulo = useInstitucionStore((s) => s.subtitulo);
  const logoUrl = useInstitucionStore((s) => s.logoUrl);

  const displayTitle = nombreApp.trim() || "Agenda";
  const displaySubtitle = subtitulo.trim() || nombreInstitucion.trim();
  const displayAlt = nombreInstitucion.trim() || displayTitle;

  return (
    <aside
      aria-label="Identidad institucional"
      className="auth-brand-panel flex flex-col border-b border-white/12 lg:min-h-dvh lg:justify-center lg:border-r lg:border-b-0"
    >
      <div className="relative z-10 flex items-center gap-4 px-5 py-4 sm:flex-col sm:items-center sm:gap-0 sm:px-8 sm:py-8 sm:text-center lg:px-10 lg:py-12 xl:px-14">
        <div className="auth-crest-wrap shrink-0">
          {logoUrl ? (
            <img
              src={logoUrl}
              width={254}
              height={384}
              alt={displayAlt}
              className="auth-crest-img h-[76px] w-auto object-contain sm:h-[108px] lg:h-[168px] xl:h-[196px]"
            />
          ) : (
            <div className="flex size-[76px] items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-[#f7f6f1] sm:size-[108px] lg:size-[148px]">
              <Landmark
                className="size-10 sm:size-14 lg:size-16"
                aria-hidden="true"
              />
            </div>
          )}
        </div>

        <TricolorBar className="hidden sm:mt-4 sm:flex sm:h-[3px] sm:w-20 lg:mt-6 lg:w-24 xl:w-28" />

        <div className="min-w-0 flex-1 sm:flex-none">
          <p className="font-heading text-[1.15rem] font-semibold tracking-tight leading-tight text-[#f7f6f1] sm:mt-3.5 sm:text-2xl lg:mt-5 lg:text-[1.875rem] xl:text-[2.25rem]">
            {displayTitle}
          </p>
          {displaySubtitle ? (
            <p className="auth-brand-subtitle mt-1 text-xs leading-snug text-[#d6dbcc] sm:mt-1.5 sm:max-w-md sm:text-sm lg:mt-2 lg:max-w-[23rem] lg:text-[0.95rem] lg:leading-relaxed xl:text-base">
              {displaySubtitle}
            </p>
          ) : null}
        </div>
      </div>

      <TricolorBar className="relative z-10 h-[3px] w-full rounded-none opacity-95 sm:hidden" />
    </aside>
  );
}
