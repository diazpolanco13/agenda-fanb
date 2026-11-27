import { Check, ChevronDown, Search, Shield, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { GranUnidad } from "@/fetchers/grandes-unidades";
import { cn } from "@/lib/cn";

type UnidadesMultiSelectProps = {
  unidades: GranUnidad[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
  triggerTestId?: string;
  className?: string;
};

export function UnidadesMultiSelect({
  unidades,
  selectedIds,
  onChange,
  disabled = false,
  placeholder = "Seleccionar unidades responsables...",
  triggerTestId = "unidades-responsables-trigger",
  className,
}: UnidadesMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedUnidades = useMemo(
    () => unidades.filter((u) => selectedSet.has(u.id)),
    [unidades, selectedSet],
  );

  const filteredUnidades = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return unidades;
    return unidades.filter(
      (u) =>
        u.sigla.toLowerCase().includes(needle) ||
        u.nombre.toLowerCase().includes(needle),
    );
  }, [unidades, search]);

  const toggleUnidad = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Unidades responsables"
          data-testid={triggerTestId}
          disabled={disabled}
          className={cn(
            "flex min-h-11 xl:min-h-9 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-left text-xs font-medium transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60",
            selectedUnidades.length > 0
              ? "bg-accent/20 text-foreground"
              : "text-muted-foreground",
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
            {selectedUnidades.length > 0 ? (
              selectedUnidades.map((u) => (
                <span
                  key={u.id}
                  className="inline-flex h-5 max-w-full shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium leading-none text-foreground"
                  style={{
                    borderColor: `${u.color}55`,
                    backgroundColor: `${u.color}14`,
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: u.color }}
                  />
                  <span className="truncate font-mono">{u.sigla}</span>
                </span>
              ))
            ) : (
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <Shield className="size-3.5 shrink-0 opacity-70" />
                <span className="truncate">{placeholder}</span>
              </span>
            )}
          </span>
          <ChevronDown className="size-3.5 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-[min(24rem,calc(100vw-2rem))] p-0"
      >
        <div className="flex min-h-10 items-center gap-2 border-border border-b px-2.5 py-1.5">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar unidad por nombre o sigla..."
            aria-label="Buscar unidad por nombre o sigla"
            className="w-full min-w-0 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="flex items-center justify-between gap-2 border-border/70 border-b bg-muted/25 px-2.5 py-1.5">
          <span className="text-[11px] text-muted-foreground">
            {selectedIds.length} seleccionada
            {selectedIds.length === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="min-h-9 xl:min-h-6 px-2 text-xs"
              disabled={unidades.length === 0 || selectedIds.length === 0}
              onClick={() => onChange([])}
            >
              Limpiar
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="min-h-9 xl:min-h-6 px-2 text-xs"
              disabled={unidades.length === 0}
              onClick={() => onChange(unidades.map((u) => u.id))}
            >
              Todas
            </Button>
          </div>
        </div>

        {selectedUnidades.length > 0 && (
          <div className="flex flex-wrap gap-1 border-border/70 border-b px-2.5 py-2">
            {selectedUnidades.map((u) => (
              <button
                key={u.id}
                type="button"
                aria-label={`Quitar ${u.sigla}`}
                onClick={() => toggleUnidad(u.id)}
                className="inline-flex min-h-7 xl:min-h-5 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium text-foreground transition-opacity hover:opacity-80"
                style={{
                  borderColor: `${u.color}55`,
                  backgroundColor: `${u.color}18`,
                }}
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: u.color }}
                />
                <span className="font-mono">{u.sigla}</span>
                <X className="size-3 shrink-0 opacity-70" />
              </button>
            ))}
          </div>
        )}

        <div
          role="listbox"
          aria-multiselectable="true"
          className="max-h-64 space-y-0.5 overflow-y-auto p-1.5"
        >
          {filteredUnidades.length === 0 ? (
            <p className="px-2.5 py-4 text-center text-xs text-muted-foreground">
              {unidades.length === 0
                ? "No hay Grandes Unidades registradas en este espacio."
                : "No se encontraron unidades."}
            </p>
          ) : (
            filteredUnidades.map((u) => {
              const selected = selectedSet.has(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-testid={`unidad-option-${u.sigla}`}
                  onClick={() => toggleUnidad(u.id)}
                  className={cn(
                    "flex min-h-11 xl:min-h-8 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent/60",
                    selected && "bg-accent/35",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: u.color }}
                  />
                  <span className="shrink-0 font-mono font-semibold text-foreground">
                    {u.sigla}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {u.nombre}
                  </span>
                  {selected && (
                    <Check className="ml-auto size-3.5 shrink-0 text-foreground" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
