import { PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { GradoCatalogoItem } from "@/fetchers/admin/institucion";
import {
  useCreateAdminGrado,
  useDeleteAdminGrado,
  useUpdateAdminGrado,
} from "@/hooks/mutations/admin/use-admin-institucion";

type Props = {
  grados: GradoCatalogoItem[];
};

export function GradosCatalogoSection({ grados }: Props) {
  const baseId = useId();
  const createGrado = useCreateAdminGrado();
  const updateGrado = useUpdateAdminGrado();
  const deleteGrado = useDeleteAdminGrado();

  const [nombre, setNombre] = useState("");
  const [abreviatura, setAbreviatura] = useState("");
  const [categoria, setCategoria] = useState("");
  const [orden, setOrden] = useState("300");

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!nombre.trim() || !abreviatura.trim()) return;
    createGrado.mutate(
      {
        nombre: nombre.trim(),
        abreviatura: abreviatura.trim(),
        categoria: categoria.trim() || null,
        orden: Number.parseInt(orden, 10) || 100,
        activo: true,
      },
      {
        onSuccess: () => {
          setNombre("");
          setAbreviatura("");
          setCategoria("");
        },
      },
    );
  };

  return (
    <SettingsSection
      title="Catálogo de grados y abreviaturas"
      description="Administra los grados y abreviaturas institucionales leídos por los tableros, órdenes y actas."
    >
      <SettingsCard>
        <form
          onSubmit={handleCreate}
          className="grid gap-2 border-b border-border/70 p-4 sm:grid-cols-[1fr_120px_140px_90px_auto] sm:items-end"
        >
          <div>
            <Label
              htmlFor={`${baseId}-nuevo-nombre`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Nombre
            </Label>
            <Input
              id={`${baseId}-nuevo-nombre`}
              value={nombre}
              placeholder="Ej. Coronel"
              className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>
          <div>
            <Label
              htmlFor={`${baseId}-nuevo-abrev`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Abreviatura
            </Label>
            <Input
              id={`${baseId}-nuevo-abrev`}
              value={abreviatura}
              placeholder="Ej. Cnel."
              className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setAbreviatura(e.target.value)}
            />
          </div>
          <div>
            <Label
              htmlFor={`${baseId}-nuevo-cat`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Categoría
            </Label>
            <Input
              id={`${baseId}-nuevo-cat`}
              value={categoria}
              placeholder="Opcional"
              className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setCategoria(e.target.value)}
            />
          </div>
          <div>
            <Label
              htmlFor={`${baseId}-nuevo-orden`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Orden
            </Label>
            <Input
              id={`${baseId}-nuevo-orden`}
              type="number"
              value={orden}
              className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setOrden(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            size="sm"
            className="min-h-11 xl:min-h-8"
            disabled={
              createGrado.isPending || !nombre.trim() || !abreviatura.trim()
            }
          >
            <PlusIcon className="size-3.5" aria-hidden="true" />
            Agregar
          </Button>
        </form>

        <div className="max-h-96 divide-y divide-border/70 overflow-y-auto">
          {grados.map((grado) => (
            <div
              key={grado.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
            >
              <div className="min-w-0 flex-1">
                <span className="font-medium text-foreground">
                  {grado.nombre}
                </span>{" "}
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                  {grado.abreviatura}
                </span>
                {grado.categoria ? (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {grado.categoria}
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  #{grado.orden}
                </span>
                <Switch
                  checked={grado.activo}
                  aria-label={`Activar ${grado.nombre}`}
                  disabled={updateGrado.isPending}
                  onCheckedChange={(activo) =>
                    updateGrado.mutate({ id: grado.id, activo })
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-10 text-destructive xl:size-7"
                  aria-label={`Eliminar ${grado.nombre}`}
                  disabled={deleteGrado.isPending}
                  onClick={() => deleteGrado.mutate(grado.id)}
                >
                  <Trash2Icon className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>
    </SettingsSection>
  );
}
