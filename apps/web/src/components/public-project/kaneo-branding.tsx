import { useInstitucionStore } from "@/store/institucion";

export function KaneoBranding() {
  const marcaCorta = useInstitucionStore((s) => s.marcaCorta);
  const nombreApp = useInstitucionStore((s) => s.nombreApp);

  const prefix = marcaCorta.trim();
  const title = nombreApp.trim() || "Agenda";

  return (
    <span className="text-muted-foreground">
      {prefix && prefix !== title ? `${prefix} · ` : null}
      <span className="font-medium text-foreground">{title}</span>
    </span>
  );
}
