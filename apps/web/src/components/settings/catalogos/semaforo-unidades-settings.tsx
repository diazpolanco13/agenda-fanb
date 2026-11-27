import { type FormEvent, useEffect, useState } from "react";
import { formatUmbralesResumen } from "@/components/grandes-unidades/semaforo-badge";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRowsSkeleton } from "@/components/settings/settings-rows-skeleton";
import { SettingsSection } from "@/components/settings/settings-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useSemaforoUnidadesConfig,
  useUpdateSemaforoUnidadesConfig,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { toast } from "@/lib/toast";

type SemaforoUnidadesSettingsProps = {
  workspaceId: string;
  canEdit: boolean;
};

export function SemaforoUnidadesSettings({
  workspaceId,
  canEdit,
}: SemaforoUnidadesSettingsProps) {
  const query = useSemaforoUnidadesConfig(workspaceId);
  const updateMutation = useUpdateSemaforoUnidadesConfig();

  const [verdeMinPct, setVerdeMinPct] = useState("80");
  const [ambarMinPct, setAmbarMinPct] = useState("50");
  const [ambarDiasAtraso, setAmbarDiasAtraso] = useState("1");
  const [rojoDiasAtraso, setRojoDiasAtraso] = useState("5");
  const [rojoMinVencidas, setRojoMinVencidas] = useState("2");

  useEffect(() => {
    const u = query.data?.umbrales;
    if (!u) return;
    setVerdeMinPct(String(u.verdeMinPct));
    setAmbarMinPct(String(u.ambarMinPct));
    setAmbarDiasAtraso(String(u.ambarDiasAtraso));
    setRojoDiasAtraso(String(u.rojoDiasAtraso));
    setRojoMinVencidas(String(u.rojoMinVencidas));
  }, [query.data?.umbrales]);

  const parsedUmbrales = {
    verdeMinPct: Math.max(
      0,
      Math.min(100, Math.round(Number(verdeMinPct) || 0)),
    ),
    ambarMinPct: Math.max(
      0,
      Math.min(100, Math.round(Number(ambarMinPct) || 0)),
    ),
    ambarDiasAtraso: Math.max(
      0,
      Math.min(365, Math.round(Number(ambarDiasAtraso) || 0)),
    ),
    rojoDiasAtraso: Math.max(
      0,
      Math.min(365, Math.round(Number(rojoDiasAtraso) || 0)),
    ),
    rojoMinVencidas: Math.max(
      0,
      Math.min(999, Math.round(Number(rojoMinVencidas) || 0)),
    ),
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!workspaceId) return;
    if (parsedUmbrales.ambarMinPct > parsedUmbrales.verdeMinPct) {
      toast.error(
        "El mínimo % de Ámbar no puede superar al mínimo % de Verde.",
      );
      return;
    }
    if (
      parsedUmbrales.rojoDiasAtraso > 0 &&
      parsedUmbrales.ambarDiasAtraso > parsedUmbrales.rojoDiasAtraso
    ) {
      toast.error(
        "Los días de atraso para Ámbar no pueden superar los días para Rojo.",
      );
      return;
    }

    try {
      await updateMutation.mutateAsync({
        workspaceId,
        ...parsedUmbrales,
      });
      toast.success("Umbrales del semáforo guardados.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudieron guardar los umbrales del semáforo.",
      );
    }
  };

  return (
    <SettingsSection
      title="Semáforo de cumplimiento por unidad"
      description="Define los umbrales de porcentaje y días de atraso almacenados en ajuste_institucional para clasificar cada gran unidad en Verde, Ámbar o Rojo."
      action={
        query.data ? (
          <Badge variant="outline" size="sm">
            {query.data.origen === "espacio"
              ? "Personalizado en este espacio"
              : "Heredado de Institución"}
          </Badge>
        ) : null
      }
    >
      <SettingsCard>
        {query.isPending ? (
          <SettingsRowsSkeleton rows={3} />
        ) : query.isError ? (
          <p role="alert" className="px-4 py-3.5 text-destructive text-sm">
            No se pudieron cargar los umbrales del semáforo.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <Label
                  htmlFor="sem-verde-pct"
                  className="text-xs font-medium text-foreground"
                >
                  Mínimo % para Verde
                </Label>
                <Input
                  id="sem-verde-pct"
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canEdit || updateMutation.isPending}
                  value={verdeMinPct}
                  onChange={(e) => setVerdeMinPct(e.target.value)}
                  className="[&_input]:min-h-11 xl:[&_input]:min-h-9"
                />
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="sem-ambar-pct"
                  className="text-xs font-medium text-foreground"
                >
                  Mínimo % para Ámbar (menor es Rojo)
                </Label>
                <Input
                  id="sem-ambar-pct"
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canEdit || updateMutation.isPending}
                  value={ambarMinPct}
                  onChange={(e) => setAmbarMinPct(e.target.value)}
                  className="[&_input]:min-h-11 xl:[&_input]:min-h-9"
                />
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="sem-ambar-dias"
                  className="text-xs font-medium text-foreground"
                >
                  Días de atraso para Ámbar
                </Label>
                <Input
                  id="sem-ambar-dias"
                  type="number"
                  min={0}
                  max={365}
                  disabled={!canEdit || updateMutation.isPending}
                  value={ambarDiasAtraso}
                  onChange={(e) => setAmbarDiasAtraso(e.target.value)}
                  className="[&_input]:min-h-11 xl:[&_input]:min-h-9"
                />
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="sem-rojo-dias"
                  className="text-xs font-medium text-foreground"
                >
                  Días de atraso para Rojo (0 desactiva)
                </Label>
                <Input
                  id="sem-rojo-dias"
                  type="number"
                  min={0}
                  max={365}
                  disabled={!canEdit || updateMutation.isPending}
                  value={rojoDiasAtraso}
                  onChange={(e) => setRojoDiasAtraso(e.target.value)}
                  className="[&_input]:min-h-11 xl:[&_input]:min-h-9"
                />
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="sem-rojo-vencidas"
                  className="text-xs font-medium text-foreground"
                >
                  Órdenes vencidas para Rojo (0 desactiva)
                </Label>
                <Input
                  id="sem-rojo-vencidas"
                  type="number"
                  min={0}
                  max={999}
                  disabled={!canEdit || updateMutation.isPending}
                  value={rojoMinVencidas}
                  onChange={(e) => setRojoMinVencidas(e.target.value)}
                  className="[&_input]:min-h-11 xl:[&_input]:min-h-9"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-border/70 border-t pt-3">
              <p className="text-xs text-muted-foreground">
                Regla activa: {formatUmbralesResumen(parsedUmbrales)}
              </p>
              {canEdit ? (
                <Button
                  type="submit"
                  size="sm"
                  data-testid="semaforo-config-save"
                  disabled={updateMutation.isPending}
                  className="min-h-11 xl:min-h-9"
                >
                  {updateMutation.isPending
                    ? "Guardando..."
                    : "Guardar umbrales"}
                </Button>
              ) : null}
            </div>
          </form>
        )}
      </SettingsCard>
    </SettingsSection>
  );
}
