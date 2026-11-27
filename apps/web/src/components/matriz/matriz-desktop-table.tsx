import { Check, Plus } from "lucide-react";
import { Fragment, useMemo } from "react";
import type {
  EjeAccion,
  EstadoAvanceUnidad,
  GranUnidad,
  MatrizFila,
  MatrizUnidadTotal,
  ObjetivoMinisterial,
  TaskUnidadSummary,
} from "@/fetchers/grandes-unidades";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import { toResponsableDisplay } from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { cn } from "@/lib/cn";
import { MatrizCellPopover } from "./matriz-cell-popover";
import { formatMatrizFolio, groupMatrizFilas } from "./matriz-grouping";

type MatrizDesktopTableProps = {
  projectSlug?: string;
  unidades: GranUnidad[];
  ejes: EjeAccion[];
  objetivos: ObjetivoMinisterial[];
  estados: EstadoAvanceUnidad[];
  filas: MatrizFila[];
  totalesPorUnidad: MatrizUnidadTotal[];
  completadoPromedioPct: number | null;
  onOpenTask: (taskId: string) => void;
};

function renderAssignedCellContent(cell: TaskUnidadSummary) {
  if (cell.cuentaComoCumplido) {
    return (
      <span className="inline-flex items-center justify-center gap-0.5 font-semibold text-[11px] tabular-nums">
        <Check className="size-3 shrink-0" aria-hidden="true" />
        <span>100%</span>
      </span>
    );
  }
  if (cell.excluirDePromedio) {
    return (
      <span className="font-medium text-[11px]">
        {cell.estadoNombre || "Excl."}
      </span>
    );
  }
  return (
    <span className="font-semibold text-[11px] tabular-nums">
      {cell.porcentaje}%
    </span>
  );
}

export function MatrizDesktopTable({
  projectSlug,
  unidades,
  ejes,
  objetivos,
  estados,
  filas,
  totalesPorUnidad,
  completadoPromedioPct,
  onOpenTask,
}: MatrizDesktopTableProps) {
  const groups = useMemo(
    () => groupMatrizFilas(filas, objetivos, ejes),
    [filas, objetivos, ejes],
  );

  const totalesByUnidadId = useMemo(() => {
    const map = new Map<string, MatrizUnidadTotal>();
    for (const item of totalesPorUnidad) {
      map.set(item.granUnidadId, item);
    }
    return map;
  }, [totalesPorUnidad]);

  const trailingSpan = unidades.length + 2;

  return (
    <div className="min-w-0 max-w-full">
      <div className="overflow-x-auto rounded-xl border border-border/80 bg-card shadow-xs">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-border/80 border-b bg-card">
              <th
                scope="col"
                className="sticky left-0 top-0 z-30 w-[260px] max-w-[36vw] bg-card px-3.5 py-3 text-left align-bottom shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)] lg:w-[290px] xl:w-[340px]"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                    Órdenes emanadas
                  </span>
                  <span className="font-semibold text-xs text-foreground">
                    Orden / Tarea
                  </span>
                </div>
              </th>

              {unidades.map((unit) => (
                <th
                  key={unit.id}
                  scope="col"
                  title={unit.nombre}
                  className="sticky top-0 z-10 min-w-[54px] border-border/60 border-l bg-card px-1 pt-2.5 pb-2 text-center align-bottom"
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[3px]"
                    style={{ backgroundColor: unit.color }}
                  />
                  <div className="mx-auto flex max-h-24 items-center justify-center">
                    <span className="[writing-mode:vertical-rl] rotate-180 max-h-24 truncate font-semibold text-[11px] tracking-wide text-foreground">
                      {unit.sigla}
                    </span>
                  </div>
                </th>
              ))}

              <th
                scope="col"
                className="sticky top-0 z-10 min-w-[82px] border-border/80 border-l bg-card px-2.5 py-3 text-right align-bottom font-semibold text-xs text-foreground"
              >
                % Comp.
              </th>
              <th
                scope="col"
                className="sticky top-0 z-10 min-w-[64px] border-border/60 border-l bg-card px-2.5 py-3 text-right align-bottom font-semibold text-xs text-muted-foreground"
              >
                % Falt.
              </th>
            </tr>
          </thead>

          <tbody>
            {groups.map((ejeGroup) => (
              <Fragment key={ejeGroup.key}>
                <tr className="border-border/70 border-y bg-muted/60">
                  <td className="sticky left-0 z-20 bg-muted/95 px-3.5 py-2 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-semibold text-xs uppercase tracking-wide text-foreground">
                        {ejeGroup.color ? (
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: ejeGroup.color }}
                          />
                        ) : null}
                        <span>{ejeGroup.label}</span>
                      </span>
                      <span className="shrink-0 rounded bg-background/80 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                        {ejeGroup.totalFilas}
                      </span>
                    </div>
                  </td>
                  <td colSpan={trailingSpan} className="bg-muted/60" />
                </tr>

                {ejeGroup.objetivos.map((objGroup) => (
                  <Fragment key={objGroup.key}>
                    <tr className="border-border/50 border-b bg-muted/25">
                      <td className="sticky left-0 z-20 bg-card px-3.5 py-1.5 pl-5 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                        <span className="font-medium text-xs text-muted-foreground">
                          {objGroup.label}
                        </span>
                      </td>
                      <td colSpan={trailingSpan} className="bg-muted/25" />
                    </tr>

                    {objGroup.filas.map((fila) => {
                      const folio = formatMatrizFolio(fila, projectSlug);
                      const unitCellById = new Map<string, TaskUnidadSummary>();
                      for (const u of fila.unidades) {
                        unitCellById.set(u.granUnidadId, u);
                      }

                      return (
                        <tr
                          key={fila.id}
                          className="group border-border/50 border-b transition-colors hover:bg-muted/20"
                        >
                          <td className="sticky left-0 z-20 bg-card px-3.5 py-2 align-middle shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)] group-hover:bg-muted/30">
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                {folio ? (
                                  <span className="shrink-0 rounded border border-border/70 bg-muted/50 px-1.5 py-px font-mono text-[10px] text-muted-foreground">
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
                                className="line-clamp-2 text-left font-medium text-xs leading-snug text-foreground outline-none transition-colors hover:text-primary focus-visible:underline"
                              >
                                {fila.title}
                              </button>
                            </div>
                          </td>

                          {unidades.map((unit) => {
                            const cell = unitCellById.get(unit.id);
                            const cellColor = cell?.estadoColor || "#64748B";

                            return (
                              <td
                                key={unit.id}
                                className="border-border/50 border-l p-1 text-center align-middle"
                              >
                                <MatrizCellPopover
                                  taskId={fila.id}
                                  taskTitle={fila.title}
                                  taskFolio={folio}
                                  granUnidad={unit}
                                  estados={estados}
                                  asignacionActual={cell ?? null}
                                  trigger={
                                    <button
                                      type="button"
                                      data-testid={`matriz-cell-${fila.id}-${unit.sigla}`}
                                      aria-label={`${fila.title} — ${unit.nombre}`}
                                      title={
                                        cell
                                          ? `${unit.nombre}: ${cell.estadoNombre || "Sin estado"} (${cell.porcentaje}%)${cell.nota ? ` — ${cell.nota}` : ""}`
                                          : `Asignar ${unit.nombre}`
                                      }
                                      style={
                                        cell
                                          ? {
                                              borderColor: `${cellColor}66`,
                                              backgroundColor: `${cellColor}22`,
                                              borderStyle:
                                                cell.excluirDePromedio
                                                  ? "dashed"
                                                  : "solid",
                                            }
                                          : undefined
                                      }
                                      className={cn(
                                        "inline-flex min-h-11 min-w-11 w-full items-center justify-center rounded-md border px-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring xl:min-h-9 xl:min-w-10",
                                        cell
                                          ? "text-foreground hover:opacity-90"
                                          : "border-transparent text-muted-foreground/25 hover:border-border/70 hover:bg-muted/50 hover:text-foreground focus-visible:border-border focus-visible:text-foreground",
                                      )}
                                    >
                                      {cell ? (
                                        renderAssignedCellContent(cell)
                                      ) : (
                                        <Plus
                                          className="size-3.5"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </button>
                                  }
                                />
                              </td>
                            );
                          })}

                          <td className="border-border/70 border-l px-2.5 py-2 text-right align-middle">
                            {fila.completadoPct !== null ? (
                              <div className="flex flex-col items-end gap-1">
                                <span className="font-semibold font-mono text-xs tabular-nums text-foreground">
                                  {fila.completadoPct}%
                                </span>
                                <div
                                  aria-hidden="true"
                                  className="h-1.5 w-14 overflow-hidden rounded-full bg-muted"
                                >
                                  <div
                                    className="h-full rounded-full bg-emerald-600 transition-[width]"
                                    style={{ width: `${fila.completadoPct}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="font-mono text-xs text-muted-foreground">
                                —
                              </span>
                            )}
                          </td>

                          <td className="border-border/50 border-l px-2.5 py-2 text-right align-middle font-mono text-xs tabular-nums text-muted-foreground">
                            {fila.faltantePct !== null
                              ? `${fila.faltantePct}%`
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </Fragment>
            ))}
          </tbody>

          <tfoot className="border-border/80 border-t-2 bg-muted/35 text-xs">
            <tr className="border-border/50 border-b">
              <th
                scope="row"
                className="sticky left-0 z-20 bg-card px-3.5 py-2 text-left font-semibold text-emerald-700 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)] dark:text-emerald-400"
              >
                Completadas
              </th>
              {unidades.map((unit) => {
                const total = totalesByUnidadId.get(unit.id);
                return (
                  <td
                    key={unit.id}
                    className="border-border/50 border-l px-1.5 py-2 text-center font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400"
                  >
                    {total?.completadas ?? 0}
                  </td>
                );
              })}
              <td className="border-border/70 border-l px-2.5 py-2 text-right text-muted-foreground">
                —
              </td>
              <td className="border-border/50 border-l px-2.5 py-2 text-right text-muted-foreground">
                —
              </td>
            </tr>

            <tr className="border-border/50 border-b">
              <th
                scope="row"
                className="sticky left-0 z-20 bg-card px-3.5 py-2 text-left font-semibold text-amber-700 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)] dark:text-amber-400"
              >
                No completadas
              </th>
              {unidades.map((unit) => {
                const total = totalesByUnidadId.get(unit.id);
                return (
                  <td
                    key={unit.id}
                    className="border-border/50 border-l px-1.5 py-2 text-center font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400"
                  >
                    {total?.noCompletadas ?? 0}
                  </td>
                );
              })}
              <td className="border-border/70 border-l px-2.5 py-2 text-right text-muted-foreground">
                —
              </td>
              <td className="border-border/50 border-l px-2.5 py-2 text-right text-muted-foreground">
                —
              </td>
            </tr>

            <tr>
              <th
                scope="row"
                className="sticky left-0 z-20 bg-card px-3.5 py-2.5 text-left font-semibold text-foreground shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]"
              >
                % Cumplimiento
              </th>
              {unidades.map((unit) => {
                const total = totalesByUnidadId.get(unit.id);
                return (
                  <td
                    key={unit.id}
                    className="border-border/50 border-l px-1.5 py-2.5 text-center font-mono font-semibold tabular-nums text-foreground"
                  >
                    {total?.porcentajePromedio != null
                      ? `${total.porcentajePromedio}%`
                      : "—"}
                  </td>
                );
              })}
              <td className="border-border/70 border-l px-2.5 py-2.5 text-right font-mono font-bold tabular-nums text-foreground">
                {completadoPromedioPct != null
                  ? `${completadoPromedioPct}%`
                  : "—"}
              </td>
              <td className="border-border/50 border-l px-2.5 py-2.5 text-right font-mono tabular-nums text-muted-foreground">
                {completadoPromedioPct != null
                  ? `${100 - completadoPromedioPct}%`
                  : "—"}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
