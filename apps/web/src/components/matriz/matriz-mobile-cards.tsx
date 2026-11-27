import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type {
  EjeAccion,
  EstadoAvanceUnidad,
  GranUnidad,
  MatrizFila,
  MatrizUnidadTotal,
  ObjetivoMinisterial,
} from "@/fetchers/grandes-unidades";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import { toResponsableDisplay } from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { MatrizCellPopover } from "./matriz-cell-popover";
import { formatMatrizFolio, groupMatrizFilas } from "./matriz-grouping";

type MatrizMobileCardsProps = {
  projectSlug?: string;
  unidades: GranUnidad[];
  ejes: EjeAccion[];
  objetivos: ObjetivoMinisterial[];
  estados: EstadoAvanceUnidad[];
  filas: MatrizFila[];
  totalesPorUnidad: MatrizUnidadTotal[];
  onOpenTask: (taskId: string) => void;
};

type AssignDialogTarget = {
  fila: MatrizFila;
  unit: GranUnidad;
  folio: string | null;
};

function AssignUnidadPicker({
  fila,
  folio,
  unassignedUnits,
  onPickUnit,
}: {
  fila: MatrizFila;
  folio: string | null;
  unassignedUnits: GranUnidad[];
  onPickUnit: (target: AssignDialogTarget) => void;
}) {
  const [open, setOpen] = useState(false);

  if (unassignedUnits.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-dashed border-border px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:border-foreground/40 hover:bg-muted/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Asignar unidad
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="w-64 max-w-[calc(100vw-2rem)] p-2"
      >
        <p className="px-2 py-1 font-medium text-[11px] uppercase tracking-wider text-muted-foreground">
          Seleccionar Gran Unidad
        </p>
        <div className="mt-1 flex max-h-60 flex-col gap-0.5 overflow-y-auto">
          {unassignedUnits.map((unit) => (
            <button
              key={unit.id}
              type="button"
              onClick={() => {
                setOpen(false);
                onPickUnit({ fila, unit, folio });
              }}
              className="flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-xs text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: unit.color }}
                aria-hidden="true"
              />
              <span className="font-semibold shrink-0">{unit.sigla}</span>
              <span className="truncate text-muted-foreground">
                {unit.nombre}
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function MatrizMobileCards({
  projectSlug,
  unidades,
  ejes,
  objetivos,
  estados,
  filas,
  totalesPorUnidad,
  onOpenTask,
}: MatrizMobileCardsProps) {
  const groups = useMemo(
    () => groupMatrizFilas(filas, objetivos, ejes),
    [filas, objetivos, ejes],
  );
  const [assignTarget, setAssignTarget] = useState<AssignDialogTarget | null>(
    null,
  );
  const [summaryOpen, setSummaryOpen] = useState(true);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {groups.map((ejeGroup) => (
        <section key={ejeGroup.key} className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/50 px-3 py-2">
            <h3 className="flex items-center gap-2 font-semibold text-xs uppercase tracking-wide text-foreground">
              {ejeGroup.color ? (
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: ejeGroup.color }}
                />
              ) : null}
              <span>{ejeGroup.label}</span>
            </h3>
            <span className="shrink-0 rounded bg-background px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
              {ejeGroup.totalFilas}
            </span>
          </div>

          {ejeGroup.objetivos.map((objGroup) => (
            <div key={objGroup.key} className="flex min-w-0 flex-col gap-2.5">
              <p className="px-1 font-medium text-xs text-muted-foreground">
                {objGroup.label}
              </p>

              <div className="flex min-w-0 flex-col gap-2.5">
                {objGroup.filas.map((fila) => {
                  const folio = formatMatrizFolio(fila, projectSlug);
                  const assignedIds = new Set(
                    fila.unidades.map((item) => item.granUnidadId),
                  );
                  const unassignedUnits = unidades.filter(
                    (unit) => !assignedIds.has(unit.id),
                  );

                  return (
                    <article
                      key={fila.id}
                      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border/80 bg-card p-3.5 shadow-xs"
                    >
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {folio ? (
                            <span className="rounded border border-border/70 bg-muted/50 px-1.5 py-px font-mono text-[10px] text-muted-foreground">
                              {folio}
                            </span>
                          ) : null}
                          {fila.responsable ? (
                            <ResponsableTarjeta
                              responsable={toResponsableDisplay(
                                fila.responsable,
                              )}
                              triggerClassName="inline-flex min-w-0 max-w-full items-center gap-1 rounded px-1 py-0.5 hover:bg-muted/70"
                            >
                              <PersonaFoto
                                size="xs"
                                userId={fila.responsable.userId}
                                personaId={fila.responsable.personaId}
                                esExterno={fila.responsable.esExterno}
                                name={fila.responsable.name}
                                fotoUrl={fila.responsable.fotoUrl}
                                image={fila.responsable.fotoUrl}
                                cedula={fila.responsable.cedula}
                              />
                              <PersonaNombre
                                grado={fila.responsable.grado}
                                apellidos={fila.responsable.apellidos}
                                nombres={fila.responsable.nombres}
                                nombreCompleto={fila.responsable.name}
                                cedula={fila.responsable.cedula}
                                tieneCedula={Boolean(
                                  fila.responsable.cedula ||
                                  fila.responsable.grado ||
                                  fila.responsable.apellidos ||
                                  fila.responsable.nombres ||
                                  fila.responsable.personaId,
                                )}
                                className="text-[11px] text-muted-foreground"
                              />
                            </ResponsableTarjeta>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenTask(fila.id)}
                          className="text-left font-medium text-sm leading-snug text-foreground outline-none transition-colors hover:text-primary focus-visible:underline"
                        >
                          {fila.title}
                        </button>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="text-muted-foreground">
                            Completado:{" "}
                            <strong className="font-mono text-foreground">
                              {fila.completadoPct != null
                                ? `${fila.completadoPct}%`
                                : "—"}
                            </strong>
                          </span>
                          <span className="text-muted-foreground">
                            Faltante:{" "}
                            <span className="font-mono">
                              {fila.faltantePct != null
                                ? `${fila.faltantePct}%`
                                : "—"}
                            </span>
                          </span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="h-2 w-full overflow-hidden rounded-full bg-muted"
                        >
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-[width]"
                            style={{ width: `${fila.completadoPct ?? 0}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {fila.unidades.map((cell) => {
                          const cellColor = cell.estadoColor || "#64748B";
                          return (
                            <MatrizCellPopover
                              key={cell.granUnidadId}
                              taskId={fila.id}
                              taskTitle={fila.title}
                              taskFolio={folio}
                              granUnidad={{
                                id: cell.granUnidadId,
                                nombre: cell.nombre,
                                sigla: cell.sigla,
                                color: cell.color,
                              }}
                              estados={estados}
                              asignacionActual={cell}
                              trigger={
                                <button
                                  type="button"
                                  data-testid={`matriz-cell-${fila.id}-${cell.sigla}`}
                                  aria-label={`${fila.title} — ${cell.nombre}`}
                                  style={{
                                    borderColor: `${cellColor}66`,
                                    backgroundColor: `${cellColor}20`,
                                    borderStyle: cell.excluirDePromedio
                                      ? "dashed"
                                      : "solid",
                                  }}
                                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium text-foreground outline-none transition-colors hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <span
                                    className="size-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: cellColor }}
                                    aria-hidden="true"
                                  />
                                  <span className="font-semibold">
                                    {cell.sigla}
                                  </span>
                                  <span className="font-mono tabular-nums">
                                    {cell.excluirDePromedio
                                      ? cell.estadoNombre || "Excl."
                                      : `${cell.porcentaje}%`}
                                  </span>
                                </button>
                              }
                            />
                          );
                        })}

                        <AssignUnidadPicker
                          fila={fila}
                          folio={folio}
                          unassignedUnits={unassignedUnits}
                          onPickUnit={setAssignTarget}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ))}

      {totalesPorUnidad.length > 0 ? (
        <section className="rounded-xl border border-border/80 bg-card shadow-xs">
          <button
            type="button"
            onClick={() => setSummaryOpen((prev) => !prev)}
            aria-expanded={summaryOpen}
            className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-3 text-left font-semibold text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Resumen por Gran Unidad</span>
            {summaryOpen ? (
              <ChevronDown className="size-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-4 text-muted-foreground" />
            )}
          </button>

          {summaryOpen ? (
            <div className="grid grid-cols-1 gap-2 border-border/70 border-t p-3 sm:grid-cols-2">
              {totalesPorUnidad.map((total) => (
                <div
                  key={total.granUnidadId}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/60 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: total.color }}
                      aria-hidden="true"
                    />
                    <div className="flex min-w-0 flex-col">
                      <span className="font-semibold text-xs text-foreground">
                        {total.sigla}
                      </span>
                      <span className="truncate text-[11px] text-muted-foreground">
                        {total.completadas} compl. · {total.noCompletadas} pend.
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono font-semibold text-sm tabular-nums text-foreground">
                    {total.porcentajePromedio != null
                      ? `${total.porcentajePromedio}%`
                      : "—"}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {assignTarget ? (
        <MatrizCellPopover
          asDialog
          open={true}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setAssignTarget(null);
          }}
          taskId={assignTarget.fila.id}
          taskTitle={assignTarget.fila.title}
          taskFolio={assignTarget.folio}
          granUnidad={assignTarget.unit}
          estados={estados}
          asignacionActual={null}
        />
      ) : null}
    </div>
  );
}
