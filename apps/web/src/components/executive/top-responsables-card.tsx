import { Users } from "lucide-react";
import { ResponsableContactActions } from "@/components/responsables/responsable-contact-actions";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import { toResponsableDisplay } from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExecutiveTopResponsable } from "@/fetchers/executive";

type TopResponsablesCardProps = {
  items?: ExecutiveTopResponsable[];
  isLoading: boolean;
  isError: boolean;
};

export function TopResponsablesCard({
  items,
  isLoading,
  isError,
}: TopResponsablesCardProps) {
  const maxOpen =
    items?.reduce(
      (max, item) => (item.abiertas > max ? item.abiertas : max),
      1,
    ) ?? 1;

  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border/80 bg-card">
      <div className="flex items-center justify-between gap-3 border-border/70 border-b px-4 py-3 sm:px-5">
        <h2 className="font-semibold text-sm leading-snug text-foreground xl:text-[15px]">
          Responsables con más pendientes
        </h2>
        <span className="shrink-0 text-muted-foreground text-xs">Top 5</span>
      </div>

      {isLoading && !items ? (
        <div className="flex flex-col gap-3.5 p-4 sm:p-5">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-6 rounded-md" />
                <Skeleton className="h-3.5 flex-1" />
                <Skeleton className="h-3.5 w-10" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : isError && !items ? (
        <p
          role="alert"
          className="px-4 py-6 text-muted-foreground text-sm sm:px-5"
        >
          No se pudo cargar la carga por responsable.
        </p>
      ) : !items?.length ? (
        <div className="flex items-center gap-3 px-4 py-6 text-muted-foreground sm:px-5">
          <Users
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground/70"
          />
          <p className="text-sm">Sin tareas abiertas asignadas.</p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border/50">
          {items.map((person) => {
            const totalPct = Math.max(
              6,
              Math.round((person.abiertas / maxOpen) * 100),
            );
            const overduePct =
              person.abiertas > 0
                ? Math.round((person.vencidas / person.abiertas) * totalPct)
                : 0;
            const itemKey =
              person.userId ?? person.personaId ?? person.cedula ?? person.name;
            const esExterno =
              typeof person.esExterno === "boolean"
                ? person.esExterno
                : Boolean(person.personaId && !person.userId);
            const responsable = toResponsableDisplay({
              ...person,
              esExterno,
            });

            return (
              <li
                key={itemKey}
                className="flex min-w-0 flex-col gap-2 px-4 py-3 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <ResponsableTarjeta
                    responsable={responsable}
                    triggerClassName="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1 py-0.5 hover:bg-muted/60"
                  >
                    <PersonaFoto
                      userId={person.userId}
                      personaId={person.personaId}
                      esExterno={esExterno}
                      name={person.name}
                      fotoUrl={person.fotoUrl}
                      image={person.fotoUrl}
                      cedula={person.cedula}
                      size="sm"
                    />

                    <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <PersonaNombre
                          grado={person.grado}
                          apellidos={person.apellidos}
                          nombres={person.nombres}
                          nombreCompleto={person.name}
                          cedula={person.cedula}
                          tieneCedula={Boolean(
                            person.cedula ||
                            person.grado ||
                            person.apellidos ||
                            person.nombres ||
                            person.personaId,
                          )}
                          className="font-medium text-foreground text-sm"
                        />
                        <ResponsableTypeBadge
                          esExterno={esExterno}
                          compact
                          className="text-[10px]"
                        />
                      </div>
                      {person.unidad || person.componente ? (
                        <span className="truncate text-[11px] text-muted-foreground">
                          {person.unidad ?? person.componente}
                        </span>
                      ) : null}
                    </div>
                  </ResponsableTarjeta>

                  <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                    {person.vencidas > 0 ? (
                      <span className="rounded bg-red-500/10 px-1.5 py-0.5 font-medium text-[11px] text-red-600 dark:text-red-400">
                        {person.vencidas} venc.
                      </span>
                    ) : null}
                    <span className="font-semibold text-foreground text-sm">
                      {person.abiertas}
                    </span>
                  </div>
                </div>

                {person.telefono || person.correo ? (
                  <ResponsableContactActions
                    personaId={person.personaId}
                    esExterno={esExterno}
                    name={person.name}
                    telefono={person.telefono}
                    correo={person.correo}
                    compact
                    canEditContact={false}
                    canInvite={false}
                  />
                ) : null}

                <div
                  aria-hidden="true"
                  className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full rounded-full bg-[#213368]/80 dark:bg-[#4f72c4]"
                    style={{ width: `${totalPct}%` }}
                  />
                  {overduePct > 0 ? (
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-red-500"
                      style={{ width: `${overduePct}%` }}
                    />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
