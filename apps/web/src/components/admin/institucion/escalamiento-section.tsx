import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  AdminInstitucionPayload,
  EscalationLevelConfig,
} from "@/fetchers/admin/institucion";
import { useUpdateAdminInstitucion } from "@/hooks/mutations/admin/use-admin-institucion";

type Props = {
  escalamiento: AdminInstitucionPayload["escalamiento"];
  rolesDisponibles: AdminInstitucionPayload["rolesDisponibles"];
};

export function EscalamientoSection({ escalamiento, rolesDisponibles }: Props) {
  const baseId = useId();
  const update = useUpdateAdminInstitucion();

  const [umbralAmarillo, setUmbralAmarillo] = useState(
    String(escalamiento.umbralAmarilloHoras),
  );
  const [niveles, setNiveles] = useState<EscalationLevelConfig[]>(
    escalamiento.niveles,
  );

  useEffect(() => {
    setUmbralAmarillo(String(escalamiento.umbralAmarilloHoras));
    setNiveles(escalamiento.niveles);
  }, [escalamiento]);

  const handleAddLevel = () => {
    const idx = niveles.length + 1;
    const clave = `nivel_${Date.now().toString(36)}`;
    setNiveles((prev) => [
      ...prev,
      {
        id: clave,
        clave,
        nombre: `Nivel ${idx}`,
        horasTrasVencimiento: 24 * idx,
        rolesDestinatarios: [],
        orden: idx,
        activo: true,
      },
    ]);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= niveles.length) return;
    setNiveles((prev) => {
      const next = [...prev];
      const currentItem = next[index];
      const targetItem = next[target];
      if (!currentItem || !targetItem) return prev;
      next[index] = targetItem;
      next[target] = currentItem;
      return next.map((item, i) => ({ ...item, orden: i + 1 }));
    });
  };

  const handleUpdateLevel = (
    index: number,
    patch: Partial<EscalationLevelConfig>,
  ) => {
    setNiveles((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  };

  const handleToggleRole = (
    index: number,
    roleName: string,
    checked: boolean,
  ) => {
    setNiveles((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const set = new Set(item.rolesDestinatarios);
        if (checked) set.add(roleName);
        else set.delete(roleName);
        return { ...item, rolesDestinatarios: [...set] };
      }),
    );
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const horasNum = Math.max(1, Number.parseInt(umbralAmarillo, 10) || 48);
    const ordered = niveles.map((lvl, i) => ({
      ...lvl,
      id: lvl.clave.trim() || lvl.id,
      clave: lvl.clave.trim() || lvl.id,
      nombre: lvl.nombre.trim() || lvl.clave,
      orden: i + 1,
    }));
    update.mutate({
      escalamiento: {
        umbralAmarilloHoras: horasNum,
        niveles: ordered,
      },
    });
  };

  return (
    <SettingsSection
      title="Escalamiento de órdenes y semáforo"
      description="Configura las horas del semáforo amarillo y los niveles ordenados de notificación tras el vencimiento. Si un nivel no especifica roles, se envía a los roles con capacidad de escalamiento."
    >
      <form onSubmit={handleSubmit}>
        <SettingsCard>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-amarillo`}>
                Umbral semáforo amarillo (horas antes del vencimiento)
              </Label>
            }
          >
            <Input
              id={`${baseId}-amarillo`}
              type="number"
              min={1}
              max={720}
              value={umbralAmarillo}
              className="w-32 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setUmbralAmarillo(e.target.value)}
            />
          </SettingsRow>

          <div className="divide-y divide-border/70 border-t border-border/70">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <span className="text-xs font-medium text-muted-foreground">
                Niveles de escalamiento ({niveles.length})
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 xl:min-h-8"
                onClick={handleAddLevel}
              >
                <PlusIcon className="size-3.5" aria-hidden="true" />
                Agregar nivel
              </Button>
            </div>

            {niveles.length === 0 ? (
              <p className="px-4 py-4 text-xs text-muted-foreground">
                No hay niveles de escalamiento configurados.
              </p>
            ) : null}

            {niveles.map((nivel, index) => (
              <div key={nivel.id} className="space-y-3 px-4 py-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label
                      htmlFor={`${baseId}-clave-${index}`}
                      className="mb-1 block text-xs text-muted-foreground"
                    >
                      Clave
                    </Label>
                    <Input
                      id={`${baseId}-clave-${index}`}
                      value={nivel.clave}
                      maxLength={80}
                      className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
                      onChange={(e) =>
                        handleUpdateLevel(index, {
                          clave: e.target.value.trim(),
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label
                      htmlFor={`${baseId}-nombre-${index}`}
                      className="mb-1 block text-xs text-muted-foreground"
                    >
                      Nombre
                    </Label>
                    <Input
                      id={`${baseId}-nombre-${index}`}
                      value={nivel.nombre}
                      maxLength={160}
                      className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
                      onChange={(e) =>
                        handleUpdateLevel(index, { nombre: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label
                      htmlFor={`${baseId}-horas-${index}`}
                      className="mb-1 block text-xs text-muted-foreground"
                    >
                      Horas tras vencimiento
                    </Label>
                    <Input
                      id={`${baseId}-horas-${index}`}
                      type="number"
                      min={0}
                      max={8760}
                      value={nivel.horasTrasVencimiento}
                      className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
                      onChange={(e) =>
                        handleUpdateLevel(index, {
                          horasTrasVencimiento: Math.max(
                            0,
                            Number.parseInt(e.target.value, 10) || 0,
                          ),
                        })
                      }
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs text-muted-foreground">
                    Roles destinatarios (vacío = usar roles con capacidad
                    «Recibe escalamiento»)
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {rolesDisponibles.map((role) => {
                      const checked = nivel.rolesDestinatarios.includes(
                        role.name,
                      );
                      return (
                        <label
                          key={role.name}
                          className="inline-flex min-h-9 items-center gap-1.5 text-xs"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(next) =>
                              handleToggleRole(index, role.name, next)
                            }
                          />
                          <span>{role.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs">
                    <Switch
                      checked={nivel.activo}
                      onCheckedChange={(activo) =>
                        handleUpdateLevel(index, { activo })
                      }
                    />
                    <span>{nivel.activo ? "Activo" : "Inactivo"}</span>
                  </label>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="size-10 xl:size-7"
                      aria-label="Subir nivel"
                      disabled={index === 0}
                      onClick={() => handleMove(index, -1)}
                    >
                      <ArrowUpIcon className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="size-10 xl:size-7"
                      aria-label="Bajar nivel"
                      disabled={index === niveles.length - 1}
                      onClick={() => handleMove(index, 1)}
                    >
                      <ArrowDownIcon className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="size-10 text-destructive xl:size-7"
                      aria-label="Eliminar nivel"
                      onClick={() =>
                        setNiveles((prev) => prev.filter((_, i) => i !== index))
                      }
                    >
                      <Trash2Icon className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end border-t border-border/70 px-4 py-3">
            <Button
              type="submit"
              size="sm"
              className="min-h-11 xl:min-h-8"
              disabled={update.isPending}
            >
              {update.isPending ? "Guardando..." : "Guardar escalamiento"}
            </Button>
          </div>
        </SettingsCard>
      </form>
    </SettingsSection>
  );
}
