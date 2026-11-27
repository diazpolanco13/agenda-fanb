import { useInstitucionStore } from "@/store/institucion";

export function VersionDisplay() {
  const version = __APP_VERSION__;
  const nombreApp = useInstitucionStore((state) => state.nombreApp || "Agenda");

  return (
    <div className="flex items-center justify-center px-2 py-1.5">
      <span className="text-xs text-muted-foreground">
        {nombreApp} v{version}
      </span>
    </div>
  );
}
