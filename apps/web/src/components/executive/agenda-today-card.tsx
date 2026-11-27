import { Link } from "@tanstack/react-router";
import { CalendarCheck2, CheckCircle2 } from "lucide-react";
import { ResponsableContactActions } from "@/components/responsables/responsable-contact-actions";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import { toResponsableDisplay } from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExecutiveAgendaHoyItem } from "@/fetchers/executive";
import { cn } from "@/lib/cn";
import { getColumnIcon } from "@/lib/column";
import { getPriorityIcon } from "@/lib/priority";
import { formatCaracasTime } from "./rank-format";

type AgendaTodayCardProps = {
  workspaceId: string;
  items?: ExecutiveAgendaHoyItem[];
  isLoading: boolean;
  isError: boolean;
};

export function AgendaTodayCard({
  workspaceId,
  items,
  isLoading,
  isError,
}: AgendaTodayCardProps) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border/80 bg-card">
      <div className="flex items-center justify-between gap-3 border-border/70 border-b px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="font-semibold text-[15px] leading-snug text-foreground">
            Agenda de hoy
          </h2>
          {items && items.length > 0 ? (
            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-[11px] text-muted-foreground tabular-nums">
              {items.length}
            </span>
          ) : null}
        </div>
        <Link
          to="/dashboard/workspace/$workspaceId/my-tasks"
          params={{ workspaceId }}
          className="inline-flex min-h-11 shrink-0 items-center font-medium text-xs text-muted-foreground transition-colors hover:text-foreground xl:min-h-8"
        >
          Mis tareas
        </Link>
      </div>

      {isLoading && !items ? (
        <div className="flex flex-col divide-y divide-border/50 px-4 py-1 sm:px-5">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-3 py-3">
              <Skeleton className="size-4 rounded-full" />
              <Skeleton className="h-3.5 flex-1" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
          ))}
        </div>
      ) : isError && !items ? (
        <p
          role="alert"
          className="px-4 py-6 text-muted-foreground text-sm sm:px-5"
        >
          No se pudo cargar la agenda de hoy.
        </p>
      ) : !items?.length ? (
        <div className="flex items-center gap-3 px-4 py-6 text-muted-foreground sm:px-5">
          <CalendarCheck2
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground/70"
          />
          <p className="text-sm">Sin actividades programadas para hoy.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border/50">
          {items.map((item) => {
            const ticketCode =
              item.number == null
                ? item.projectSlug
                : `${item.projectSlug}-${item.number}`;
            const timeLabel =
              formatCaracasTime(item.dueDate) ??
              formatCaracasTime(item.startDate);

            const resp = item.responsable;
            const respEsExterno = resp
              ? typeof resp.esExterno === "boolean"
                ? resp.esExterno
                : Boolean(resp.personaId && !resp.userId)
              : false;

            return (
              <li
                key={item.id}
                className="transition-colors hover:bg-accent/40"
              >
                <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 px-4 py-2.5 sm:flex-nowrap sm:px-5 xl:min-h-10">
                  <Link
                    to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
                    params={{
                      workspaceId,
                      projectId: item.projectId,
                      taskId: item.id,
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 outline-none focus-visible:underline"
                  >
                    <span className="flex w-4 shrink-0 justify-center [&_svg]:size-3.5">
                      {getPriorityIcon(item.priority)}
                    </span>

                    <span
                      className="shrink-0"
                      title={item.statusName ?? item.status}
                    >
                      {item.completada ? (
                        <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        getColumnIcon(item.status, false)
                      )}
                    </span>

                    <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                      <span className="hidden shrink-0 font-medium text-muted-foreground text-xs sm:inline">
                        {ticketCode}
                      </span>
                      <span
                        className={cn(
                          "min-w-0 truncate text-sm",
                          item.completada
                            ? "text-muted-foreground line-through"
                            : "font-medium text-foreground",
                        )}
                      >
                        {item.title}
                      </span>
                    </div>
                  </Link>

                  <div className="flex shrink-0 items-center gap-2">
                    {item.esOrden ? (
                      <span className="hidden rounded border border-[#556b2f]/30 bg-[#556b2f]/10 px-1.5 py-0.5 font-semibold text-[10px] text-[#3f5122] tracking-wide sm:inline-flex dark:border-[#7fa646]/35 dark:bg-[#7fa646]/15 dark:text-[#b4d67c]">
                        ORDEN
                      </span>
                    ) : null}

                    <span className="hidden max-w-28 truncate text-muted-foreground text-xs md:inline">
                      {item.projectName}
                    </span>

                    {resp ? (
                      <ResponsableTarjeta
                        responsable={toResponsableDisplay({
                          ...resp,
                          esExterno: respEsExterno,
                        })}
                        workspaceId={workspaceId}
                        triggerClassName="flex max-w-[12rem] min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 hover:bg-muted/70"
                      >
                        <PersonaFoto
                          userId={resp.userId}
                          personaId={resp.personaId}
                          esExterno={respEsExterno}
                          name={resp.name}
                          fotoUrl={resp.fotoUrl}
                          image={resp.fotoUrl}
                          cedula={resp.cedula}
                          size="xs"
                        />
                        <PersonaNombre
                          grado={resp.grado}
                          apellidos={resp.apellidos}
                          nombres={resp.nombres}
                          nombreCompleto={resp.name}
                          cedula={resp.cedula}
                          tieneCedula={Boolean(
                            resp.cedula ||
                            resp.grado ||
                            resp.apellidos ||
                            resp.nombres ||
                            resp.personaId,
                          )}
                          className="hidden text-xs text-foreground/85 sm:inline-flex"
                        />
                        {respEsExterno ? (
                          <ResponsableTypeBadge
                            esExterno
                            compact
                            className="hidden text-[10px] md:inline-flex"
                          />
                        ) : null}
                      </ResponsableTarjeta>
                    ) : null}

                    <span className="w-14 shrink-0 text-right text-muted-foreground text-xs tabular-nums">
                      {timeLabel ?? "Hoy"}
                    </span>
                  </div>
                </div>
                {resp && (resp.telefono || resp.correo) ? (
                  <div className="px-4 pb-2.5 pl-10 sm:px-5 sm:pl-12">
                    <ResponsableContactActions
                      personaId={resp.personaId}
                      workspaceId={workspaceId}
                      esExterno={respEsExterno}
                      name={resp.name}
                      telefono={resp.telefono}
                      correo={resp.correo}
                      compact
                      canEditContact={false}
                      canInvite={false}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
