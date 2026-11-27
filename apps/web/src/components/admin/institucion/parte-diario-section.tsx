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
  parteDiario: AdminInstitucionPayload["parteDiario"];
};

export function ParteDiarioSection({ parteDiario }: Props) {
  const baseId = useId();
  const update = useUpdateAdminInstitucion();

  const [activo, setActivo] = useState(parteDiario.activo);
  const [hora, setHora] = useState(parteDiario.hora);
  const [zonaHoraria, setZonaHoraria] = useState(parteDiario.zonaHoraria);

  useEffect(() => {
    setActivo(parteDiario.activo);
    setHora(parteDiario.hora);
    setZonaHoraria(parteDiario.zonaHoraria);
  }, [parteDiario]);

  const dirty =
    activo !== parteDiario.activo ||
    hora.trim() !== parteDiario.hora ||
    zonaHoraria.trim() !== parteDiario.zonaHoraria;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({
      parteDiario: {
        activo,
        hora: hora.trim(),
        zonaHoraria: zonaHoraria.trim(),
      },
    });
  };

  return (
    <SettingsSection
      title="Parte diario automático"
      description="Hora y zona horaria IANA para el envío automático del parte diario y cortes del día."
    >
      <form onSubmit={handleSubmit}>
        <SettingsCard>
          <SettingsRow
            title="Envío automático activo"
            description="Si se desactiva, no se enviará el parte diario programado."
          >
            <Switch
              checked={activo}
              aria-label="Envío automático del parte diario"
              onCheckedChange={setActivo}
            />
          </SettingsRow>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-hora`}>Hora de envío (24h)</Label>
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
            description="Selecciona una zona horaria IANA válida para el envío del parte diario."
          >
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <TimezoneSelect
                id={`${baseId}-tz`}
                value={zonaHoraria}
                ariaLabel="Zona horaria del parte diario"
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
