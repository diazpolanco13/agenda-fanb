import { type FormEvent, useEffect, useId, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { AdminInstitucionPayload } from "@/fetchers/admin/institucion";
import { useUpdateAdminInstitucion } from "@/hooks/mutations/admin/use-admin-institucion";
import { TimezoneSelect } from "./timezone-select";

type Props = {
  sigefanbSync: AdminInstitucionPayload["sigefanbSync"];
};

export function SigefanbSyncSection({ sigefanbSync }: Props) {
  const baseId = useId();
  const update = useUpdateAdminInstitucion();

  const [activo, setActivo] = useState(sigefanbSync.activo);
  const [hora, setHora] = useState(sigefanbSync.hora);
  const [zonaHoraria, setZonaHoraria] = useState(sigefanbSync.zonaHoraria);

  useEffect(() => {
    setActivo(sigefanbSync.activo);
    setHora(sigefanbSync.hora);
    setZonaHoraria(sigefanbSync.zonaHoraria);
  }, [sigefanbSync]);

  const dirty =
    activo !== sigefanbSync.activo ||
    hora.trim() !== sigefanbSync.hora ||
    zonaHoraria.trim() !== sigefanbSync.zonaHoraria;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({
      sigefanbSync: {
        activo,
        hora: hora.trim(),
        zonaHoraria: zonaHoraria.trim(),
      },
    });
  };

  return (
    <SettingsSection
      title="Sincronización nocturna de personal"
      description="Programación diaria de la sincronización automática con el directorio maestro."
    >
      <form onSubmit={handleSubmit}>
        <SettingsCard>
          <SettingsRow
            title="Sincronización automática activa"
            description="Si se desactiva, no se ejecutará la sincronización nocturna programada."
          >
            <Switch
              checked={activo}
              aria-label="Sincronización nocturna automática activa"
              onCheckedChange={setActivo}
            />
          </SettingsRow>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-hora`}>Hora de ejecución (24h)</Label>
            }
          >
            <Input
              id={`${baseId}-hora`}
              type="time"
              value={hora}
              className="w-40 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setHora(e.target.value)}
            />
          </SettingsRow>
          <SettingsRow
            stack
            title={<Label htmlFor={`${baseId}-tz`}>Zona horaria (IANA)</Label>}
            description="Zona horaria utilizada para evaluar la hora programada de sincronización."
          >
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <TimezoneSelect
                id={`${baseId}-tz`}
                value={zonaHoraria}
                ariaLabel="Zona horaria de sincronización nocturna"
                className="min-h-11 w-full sm:w-72 xl:min-h-8"
                onChange={setZonaHoraria}
              />
              <Button
                type="submit"
                size="sm"
                className="min-h-11 xl:min-h-8"
                disabled={!dirty || update.isPending}
              >
                {update.isPending ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </SettingsRow>
        </SettingsCard>
      </form>
    </SettingsSection>
  );
}
