import { Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCreateObjetivoMinisterial,
  useObjetivosMinisteriales,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";

export type EjeObjetivoValue = {
  ejeId: string | null;
  ejeAccion: string | null;
  objetivoId: string | null;
  objetivoEstrategico: string | null;
};

type EjeObjetivoSelectorProps = {
  workspaceId: string;
  projectId?: string;
  value: EjeObjetivoValue;
  onChange: (next: EjeObjetivoValue) => void;
  disabled?: boolean;
  className?: string;
};

const NONE_VALUE = "__none__";

export function EjeObjetivoSelector({
  workspaceId,
  projectId,
  value,
  onChange,
  disabled = false,
  className,
}: EjeObjetivoSelectorProps) {
  const { data: objetivosData } = useObjetivosMinisteriales(
    workspaceId,
    projectId,
  );
  const createObjetivo = useCreateObjetivoMinisterial();
  const [isCreating, setIsCreating] = useState(false);
  const [newObjetivoName, setNewObjetivoName] = useState("");

  const ejes = useMemo(
    () => (objetivosData?.ejes ?? []).filter((e) => !e.archivadoEn),
    [objetivosData?.ejes],
  );

  const selectedEje = useMemo(() => {
    if (value.ejeId) {
      return ejes.find((e) => e.id === value.ejeId) ?? null;
    }
    if (value.ejeAccion) {
      return (
        ejes.find(
          (e) =>
            e.nombre.trim().toLowerCase() ===
            value.ejeAccion?.trim().toLowerCase(),
        ) ?? null
      );
    }
    return null;
  }, [ejes, value.ejeId, value.ejeAccion]);

  const activeEjeId = selectedEje?.id ?? value.ejeId ?? null;

  const filteredObjetivos = useMemo(() => {
    const list = (objetivosData?.objetivos ?? []).filter(
      (obj) => !obj.archivadoEn,
    );
    if (!activeEjeId && !value.ejeAccion) return [];
    return list.filter((obj) => {
      if (activeEjeId && obj.ejeId) return obj.ejeId === activeEjeId;
      if (value.ejeAccion) return obj.ejeAccion === value.ejeAccion;
      return false;
    });
  }, [objetivosData?.objetivos, activeEjeId, value.ejeAccion]);

  const selectedObjetivo = useMemo(
    () => filteredObjetivos.find((obj) => obj.id === value.objetivoId) ?? null,
    [filteredObjetivos, value.objetivoId],
  );

  const handleEjeChange = (nextRaw: string | null) => {
    if (!nextRaw || nextRaw === NONE_VALUE) {
      setIsCreating(false);
      setNewObjetivoName("");
      onChange({
        ejeId: null,
        ejeAccion: null,
        objetivoId: null,
        objetivoEstrategico: null,
      });
      return;
    }

    const eje = ejes.find((item) => item.id === nextRaw);
    const matchingObjetivo = (objetivosData?.objetivos ?? []).find(
      (obj) => obj.id === value.objetivoId && obj.ejeId === nextRaw,
    );
    onChange({
      ejeId: eje?.id ?? nextRaw,
      ejeAccion: eje?.nombre ?? null,
      objetivoId: matchingObjetivo?.id ?? null,
      objetivoEstrategico: matchingObjetivo?.objetivo ?? null,
    });
  };

  const handleObjetivoChange = (nextRaw: string | null) => {
    if (!nextRaw || nextRaw === NONE_VALUE) {
      onChange({
        ejeId: activeEjeId,
        ejeAccion: selectedEje?.nombre ?? value.ejeAccion,
        objetivoId: null,
        objetivoEstrategico: null,
      });
      return;
    }

    const found = filteredObjetivos.find((obj) => obj.id === nextRaw);
    onChange({
      ejeId: found?.ejeId ?? activeEjeId,
      ejeAccion: found?.ejeAccion ?? selectedEje?.nombre ?? value.ejeAccion,
      objetivoId: found?.id ?? nextRaw,
      objetivoEstrategico: found?.objetivo ?? value.objetivoEstrategico,
    });
  };

  const handleCreateObjetivo = async () => {
    const trimmed = newObjetivoName.trim();
    if (!trimmed || !activeEjeId || !workspaceId) return;
    try {
      const created = await createObjetivo.mutateAsync({
        workspaceId,
        projectId: projectId || null,
        ejeId: activeEjeId,
        objetivo: trimmed,
      });
      onChange({
        ejeId: created.ejeId ?? activeEjeId,
        ejeAccion: created.ejeAccion,
        objetivoId: created.id,
        objetivoEstrategico: created.objetivo,
      });
      setNewObjetivoName("");
      setIsCreating(false);
      toast.success("Objetivo estratégico creado");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo crear el objetivo estratégico",
      );
    }
  };

  const hasClassification = Boolean(
    activeEjeId ||
    value.ejeAccion ||
    value.objetivoId ||
    value.objetivoEstrategico,
  );

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <span className="block text-[11px] font-medium text-muted-foreground">
            Eje de acción
          </span>
          <Select
            value={activeEjeId ?? NONE_VALUE}
            onValueChange={handleEjeChange}
            disabled={disabled}
          >
            <SelectTrigger
              aria-label="Eje de acción"
              data-testid="eje-accion-select"
              className="min-h-11 xl:min-h-9 w-full"
            >
              <SelectValue>
                {selectedEje?.nombre ??
                  value.ejeAccion ??
                  (ejes.length === 0
                    ? "Sin ejes en Ajustes..."
                    : "Seleccionar eje de acción...")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_VALUE}>Sin eje asignado</SelectItem>
              {ejes.map((eje) => (
                <SelectItem key={eje.id} value={eje.id}>
                  {eje.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-[11px] font-medium text-muted-foreground">
              Objetivo estratégico
            </span>
            {hasClassification && !disabled ? (
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setNewObjetivoName("");
                  onChange({
                    ejeId: null,
                    ejeAccion: null,
                    objetivoId: null,
                    objetivoEstrategico: null,
                  });
                }}
                className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
                Limpiar
              </button>
            ) : null}
          </div>
          <Select
            value={value.objetivoId ?? NONE_VALUE}
            onValueChange={handleObjetivoChange}
            disabled={disabled || !activeEjeId}
          >
            <SelectTrigger
              aria-label="Objetivo estratégico"
              data-testid="objetivo-estrategico-select"
              className="min-h-11 xl:min-h-9 w-full"
            >
              <SelectValue>
                {selectedObjetivo?.objetivo ??
                  value.objetivoEstrategico ??
                  (activeEjeId
                    ? "Seleccionar objetivo..."
                    : "Elige un eje primero")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_VALUE}>
                Sin objetivo específico
              </SelectItem>
              {filteredObjetivos.map((obj) => (
                <SelectItem key={obj.id} value={obj.id}>
                  {obj.objetivo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {activeEjeId && !disabled ? (
        isCreating ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border/80 bg-muted/25 p-2.5 sm:flex-row sm:items-center">
            <Input
              value={newObjetivoName}
              onChange={(e) => setNewObjetivoName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleCreateObjetivo();
                }
              }}
              placeholder="Nombre del nuevo objetivo estratégico..."
              aria-label="Nombre del nuevo objetivo"
              data-testid="nuevo-objetivo-input"
              className="min-h-11 flex-1 xl:min-h-8"
            />
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                data-testid="guardar-objetivo-btn"
                disabled={!newObjetivoName.trim() || createObjetivo.isPending}
                onClick={() => void handleCreateObjetivo()}
                className="min-h-11 xl:min-h-8"
              >
                Guardar objetivo
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsCreating(false);
                  setNewObjetivoName("");
                }}
                className="min-h-11 xl:min-h-8"
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="xs"
            data-testid="nuevo-objetivo-btn"
            onClick={() => setIsCreating(true)}
            className="min-h-11 xl:min-h-7"
          >
            <Plus className="size-3.5" />+ Nuevo objetivo
          </Button>
        )
      ) : null}
    </div>
  );
}
