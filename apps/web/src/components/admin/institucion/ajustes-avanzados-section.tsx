import { PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { AjusteInstitucionalItem } from "@/fetchers/admin/institucion";
import {
  useCreateAdminAjuste,
  useDeleteAdminAjuste,
  useUpdateAdminAjuste,
} from "@/hooks/mutations/admin/use-admin-institucion";
import { toast } from "@/lib/toast";

type Props = {
  ajustes: AjusteInstitucionalItem[];
};

export function AjustesAvanzadosSection({ ajustes }: Props) {
  const baseId = useId();
  const createAjuste = useCreateAdminAjuste();
  const updateAjuste = useUpdateAdminAjuste();
  const deleteAjuste = useDeleteAdminAjuste();

  const [clave, setClave] = useState("");
  const [tipo, setTipo] = useState<"texto" | "numero" | "booleano" | "json">(
    "texto",
  );
  const [valorRaw, setValorRaw] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [orden, setOrden] = useState("200");

  const parseValue = (
    t: "texto" | "numero" | "booleano" | "json" | "imagen",
    raw: string,
  ): { ok: true; value: unknown } | { ok: false } => {
    if (t === "texto" || t === "imagen") return { ok: true, value: raw };
    if (t === "numero") {
      const n = Number(raw);
      return Number.isFinite(n) ? { ok: true, value: n } : { ok: false };
    }
    if (t === "booleano") {
      return { ok: true, value: raw.trim().toLowerCase() === "true" };
    }
    try {
      return { ok: true, value: JSON.parse(raw) as unknown };
    } catch {
      return { ok: false };
    }
  };

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!clave.trim()) return;
    const parsed = parseValue(tipo, valorRaw);
    if (!parsed.ok) {
      toast.error("El valor no coincide con el tipo seleccionado.");
      return;
    }
    createAjuste.mutate(
      {
        clave: clave.trim(),
        tipo,
        valor: parsed.value,
        descripcion: descripcion.trim() || null,
        orden: Number.parseInt(orden, 10) || 200,
        activo: true,
      },
      {
        onSuccess: () => {
          setClave("");
          setValorRaw("");
          setDescripcion("");
        },
      },
    );
  };

  return (
    <SettingsSection
      title="Tabla avanzada de parámetros (ajuste_institucional)"
      description="Registro clave/valor tipado en base de datos. Puedes crear claves personalizadas o activar/desactivar claves existentes."
    >
      <SettingsCard>
        <form
          onSubmit={handleCreate}
          className="grid gap-2 border-b border-border/70 p-4 sm:grid-cols-[1fr_110px_1fr_80px_auto] sm:items-end"
        >
          <div>
            <Label
              htmlFor={`${baseId}-clave`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Clave
            </Label>
            <Input
              id={`${baseId}-clave`}
              value={clave}
              placeholder="modulo.parametro"
              className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setClave(e.target.value)}
            />
          </div>
          <div>
            <Label
              htmlFor={`${baseId}-tipo`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Tipo
            </Label>
            <select
              id={`${baseId}-tipo`}
              value={tipo}
              onChange={(e) =>
                setTipo(
                  e.target.value as "texto" | "numero" | "booleano" | "json",
                )
              }
              className="min-h-11 w-full rounded-md border border-input bg-background px-2 text-sm xl:min-h-8"
            >
              <option value="texto">texto</option>
              <option value="numero">numero</option>
              <option value="booleano">booleano</option>
              <option value="json">json</option>
            </select>
          </div>
          <div>
            <Label
              htmlFor={`${baseId}-valor`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Valor
            </Label>
            <Input
              id={`${baseId}-valor`}
              value={valorRaw}
              placeholder="Valor o JSON"
              className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setValorRaw(e.target.value)}
            />
          </div>
          <div>
            <Label
              htmlFor={`${baseId}-orden`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Orden
            </Label>
            <Input
              id={`${baseId}-orden`}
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
            disabled={createAjuste.isPending || !clave.trim()}
          >
            <PlusIcon className="size-3.5" aria-hidden="true" />
            Crear
          </Button>
        </form>

        <div className="max-h-96 divide-y divide-border/70 overflow-y-auto">
          {ajustes.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono font-semibold text-foreground">
                    {item.clave}
                  </code>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    {item.tipo}
                  </span>
                  <span className="text-muted-foreground">#{item.orden}</span>
                </div>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {typeof item.valor === "string"
                    ? item.valor
                    : JSON.stringify(item.valor)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={item.activo}
                  aria-label={`Activar ${item.clave}`}
                  disabled={updateAjuste.isPending}
                  onCheckedChange={(activo) =>
                    updateAjuste.mutate({ id: item.id, activo })
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-10 text-destructive xl:size-7"
                  aria-label={`Eliminar ${item.clave}`}
                  disabled={deleteAjuste.isPending}
                  onClick={() => deleteAjuste.mutate(item.id)}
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
