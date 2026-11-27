import { Link } from "@tanstack/react-router";
import { Activity } from "lucide-react";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import { toResponsableDisplay } from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExecutiveActividadCompactaItem } from "@/fetchers/executive";
import { formatCaracasActivityDay } from "./rank-format";

type CompactActivityCardProps = {
  workspaceId: string;
  items?: ExecutiveActividadCompactaItem[];
  isLoading: boolean;
  isError: boolean;
};

export function CompactActivityCard({
  workspaceId,
  items,
  isLoading,
  isError,
}: CompactActivityCardProps) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border/80 bg-card">
      <div className="flex items-center justify-between gap-3 border-border/70 border-b px-4 py-3 sm:px-5">
        <h2 className="truncate font-semibold text-[15px] text-foreground">
          Actividad
        </h2>
        <span className="shrink-0 text-muted-foreground text-xs">
          Últimos 14 días
        </span>
      </div>

      {isLoading && !items ? (
        <div className="flex flex-col gap-3.5 p-4 sm:p-5">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex items-start gap-2.5">
              <Skeleton className="size-6 rounded-md" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
            </div>
          ))}
        </div>
      ) : isError && !items ? (
        <p
          role="alert"
          className="px-4 py-6 text-muted-foreground text-sm sm:px-5"
        >
          No se pudo cargar la actividad reciente.
        </p>
      ) : !items?.length ? (
        <div className="flex items-center gap-3 px-4 py-6 text-muted-foreground sm:px-5">
          <Activity
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground/70"
          />
          <p className="text-sm">Sin movimientos recientes en el despacho.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border/50">
          {items.map((item) => {
            const ticketCode =
              item.ultimaTarea.number == null
                ? item.ultimaTarea.projectSlug
                : `${item.ultimaTarea.projectSlug}-${item.ultimaTarea.number}`;

            const actorResponsable = toResponsableDisplay({
              userId: item.actorUserId ?? null,
              name: item.actorNombre,
              nombres: item.actorNombres ?? null,
              apellidos: item.actorApellidos ?? null,
              grado: item.actorGrado ?? null,
              categoria: item.actorCategoria ?? null,
              componente: item.actorComponente ?? null,
              unidad: item.actorUnidad ?? null,
              cargo: item.actorCargo ?? null,
              telefono: item.actorTelefono ?? null,
              correo: item.actorCorreo ?? null,
              nacionalidad: item.actorNacionalidad ?? null,
              fotoUrl: item.actorFotoUrl ?? null,
              cedula: item.actorCedula ?? null,
            });

            return (
              <li
                key={item.id}
                className="flex min-w-0 items-start gap-2.5 px-4 py-3 sm:px-5"
              >
                <ResponsableTarjeta
                  responsable={actorResponsable}
                  workspaceId={workspaceId}
                  triggerClassName="shrink-0 rounded-md"
                >
                  <PersonaFoto
                    userId={item.actorUserId}
                    name={item.actorNombre}
                    fotoUrl={item.actorFotoUrl}
                    image={item.actorFotoUrl}
                    cedula={item.actorCedula}
                    size="sm"
                  />
                </ResponsableTarjeta>

                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                    <ResponsableTarjeta
                      responsable={actorResponsable}
                      workspaceId={workspaceId}
                      triggerClassName="max-w-full min-w-0 text-left"
                    >
                      <PersonaNombre
                        grado={item.actorGrado}
                        apellidos={item.actorApellidos}
                        nombres={item.actorNombres}
                        nombreCompleto={item.actorNombre}
                        cedula={item.actorCedula}
                        tieneCedula={Boolean(
                          item.actorCedula ||
                          item.actorGrado ||
                          item.actorApellidos ||
                          item.actorNombres,
                        )}
                        className="font-medium text-[13px] text-foreground"
                      />
                    </ResponsableTarjeta>
                  </div>
                  <p className="text-[13px] text-foreground/85 leading-snug">
                    {item.resumen}
                  </p>
                  <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
                    <Link
                      to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
                      params={{
                        workspaceId,
                        projectId: item.ultimaTarea.projectId,
                        taskId: item.ultimaTarea.id,
                      }}
                      className="min-w-0 truncate transition-colors hover:text-foreground"
                    >
                      <span className="font-medium">{ticketCode}</span>{" "}
                      {item.ultimaTarea.title}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <time
                      dateTime={item.ultimaHora}
                      className="shrink-0 whitespace-nowrap tabular-nums"
                    >
                      {formatCaracasActivityDay(item.dia, item.ultimaHora)}
                    </time>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
