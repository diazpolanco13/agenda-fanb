import { type FormEvent, useEffect, useId, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AdminInstitucionPayload } from "@/fetchers/admin/institucion";
import { useUpdateAdminInstitucion } from "@/hooks/mutations/admin/use-admin-institucion";

type Props = {
  discurso: AdminInstitucionPayload["discurso"];
};

export function DiscursoPromptSection({ discurso }: Props) {
  const baseId = useId();
  const update = useUpdateAdminInstitucion();

  const [promptSistema, setPromptSistema] = useState(discurso.promptSistema);
  const [ejemplos, setEjemplos] = useState(discurso.ejemplos);

  useEffect(() => {
    setPromptSistema(discurso.promptSistema);
    setEjemplos(discurso.ejemplos);
  }, [discurso]);

  const dirty =
    promptSistema.trim() !== discurso.promptSistema.trim() ||
    ejemplos.trim() !== discurso.ejemplos.trim();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({
      discurso: {
        promptSistema: promptSistema.trim(),
        ejemplos: ejemplos.trim(),
      },
    });
  };

  return (
    <SettingsSection
      title="Extracción de órdenes desde discursos (LLM)"
      description="Instrucciones de sistema y ejemplos few-shot enviados al modelo local. Las siglas de grandes unidades, componentes y grados activos se inyectan dinámicamente desde los catálogos de la base de datos."
    >
      <form onSubmit={handleSubmit}>
        <SettingsCard>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-prompt`}>Prompt de sistema</Label>
            }
            description="Reglas generales que guían al modelo al identificar órdenes y compromisos."
          >
            <Textarea
              id={`${baseId}-prompt`}
              value={promptSistema}
              rows={7}
              maxLength={12_000}
              className="w-full font-mono text-xs"
              onChange={(e) => setPromptSistema(e.target.value)}
            />
          </SettingsRow>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-ejemplos`}>
                Ejemplos de extracción (few-shot)
              </Label>
            }
            description="Pares Texto / Salida JSON usados como referencia de formato para el modelo."
          >
            <div className="flex w-full flex-col gap-3">
              <Textarea
                id={`${baseId}-ejemplos`}
                value={ejemplos}
                rows={7}
                maxLength={12_000}
                className="w-full font-mono text-xs"
                onChange={(e) => setEjemplos(e.target.value)}
              />
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  className="min-h-11 xl:min-h-8"
                  disabled={!dirty || update.isPending}
                >
                  {update.isPending ? "Guardando..." : "Guardar"}
                </Button>
              </div>
            </div>
          </SettingsRow>
        </SettingsCard>
      </form>
    </SettingsSection>
  );
}
