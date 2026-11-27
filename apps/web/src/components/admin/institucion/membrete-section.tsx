import { type FormEvent, useEffect, useId, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminInstitucionPayload } from "@/fetchers/admin/institucion";
import { useUpdateAdminInstitucion } from "@/hooks/mutations/admin/use-admin-institucion";

type Props = {
  membrete: AdminInstitucionPayload["membrete"];
};

export function MembreteSection({ membrete }: Props) {
  const baseId = useId();
  const update = useUpdateAdminInstitucion();

  const [linea1, setLinea1] = useState(membrete.linea1);
  const [linea2, setLinea2] = useState(membrete.linea2);
  const [linea3, setLinea3] = useState(membrete.linea3);
  const [pie, setPie] = useState(membrete.pie);

  useEffect(() => {
    setLinea1(membrete.linea1);
    setLinea2(membrete.linea2);
    setLinea3(membrete.linea3);
    setPie(membrete.pie);
  }, [membrete]);

  const dirty =
    linea1.trim() !== membrete.linea1 ||
    linea2.trim() !== membrete.linea2 ||
    linea3.trim() !== membrete.linea3 ||
    pie.trim() !== membrete.pie;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({
      membrete: {
        linea1: linea1.trim(),
        linea2: linea2.trim(),
        linea3: linea3.trim(),
        pie: pie.trim(),
      },
    });
  };

  return (
    <SettingsSection
      title="Membrete del acta PDF"
      description="Encabezado y pie de página utilizados al generar actas oficiales en PDF."
    >
      <form onSubmit={handleSubmit}>
        <SettingsCard>
          <SettingsRow
            stack
            title={<Label htmlFor={`${baseId}-l1`}>Línea 1 (superior)</Label>}
          >
            <Input
              id={`${baseId}-l1`}
              value={linea1}
              maxLength={200}
              className="w-full sm:w-96 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setLinea1(e.target.value)}
            />
          </SettingsRow>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-l2`}>Línea 2 (institución)</Label>
            }
          >
            <Input
              id={`${baseId}-l2`}
              value={linea2}
              maxLength={200}
              className="w-full sm:w-96 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setLinea2(e.target.value)}
            />
          </SettingsRow>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-l3`}>
                Línea 3 (despacho/documento)
              </Label>
            }
          >
            <Input
              id={`${baseId}-l3`}
              value={linea3}
              maxLength={200}
              className="w-full sm:w-96 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setLinea3(e.target.value)}
            />
          </SettingsRow>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-pie`}>Pie de página del PDF</Label>
            }
          >
            <div className="flex w-full items-center gap-2 sm:w-96">
              <Input
                id={`${baseId}-pie`}
                value={pie}
                maxLength={200}
                className="flex-1 [&_input]:min-h-11 xl:[&_input]:min-h-8"
                onChange={(e) => setPie(e.target.value)}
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
