import { Link } from "@tanstack/react-router";
import { ClipboardList, FileText } from "lucide-react";
import { ResponsableContactActions } from "@/components/responsables/responsable-contact-actions";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import { toResponsableDisplay } from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExecutiveOrdenReciente } from "@/fetchers/executive";
import { cn } from "@/lib/cn";
import { componentLogo, rankInsignia } from "@/lib/military-assets";
import { getPriorityIcon } from "@/lib/priority";
import { formatCaracasDueStatus } from "./rank-format";

type RecentOrdersCardProps = {
  workspaceId: string;
  items?: ExecutiveOrdenReciente[];
  isLoading: boolean;
  isError: boolean;
};

type ExecutiveOrdenRecienteWithFolio = ExecutiveOrdenReciente & {
  orderFolio?: string | null;
  orderClosureStatus?: string | null;
};

const DUE_TONE_CLASSES: Record<
  ReturnType<typeof formatCaracasDueStatus>["tone"],
  { text: string; dot: string }
> = {
  overdue: {
    text: "font-medium text-red-600 dark:text-red-400",
    dot: "bg-red-500",
  },
  today: {
    text: "font-medium text-amber-700 dark:text-amber-400",
    dot: "bg-amber-500",
  },
  upcoming: {
    text: "text-muted-foreground",
    dot: "bg-[#213368]/60 dark:bg-[#4f72c4]/80",
  },
  completed: {
    text: "text-emerald-700 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  none: {
    text: "text-muted-foreground/80",
    dot: "bg-muted-foreground/35",
  },
};

export function RecentOrdersCard({
  workspaceId,
  items,
  isLoading,
  isError,
}: RecentOrdersCardProps) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border/80 bg-card">
      <div className="flex items-center justify-between gap-3 border-border/70 border-b px-4 py-3 sm:px-5">
        <h2 className="font-semibold text-[15px] leading-snug text-foreground">
          Órdenes recientes del Ministro
        </h2>
        <Link
          to="/dashboard/workspace/$workspaceId/ordenes"
          params={{ workspaceId }}
          className="inline-flex min-h-11 shrink-0 items-center font-medium text-xs text-muted-foreground transition-colors hover:text-foreground xl:min-h-8"
        >
          Ver todas
        </Link>
      </div>

      {isLoading && !items ? (
        <div className="flex flex-col divide-y divide-border/50 px-4 py-1 sm:px-5">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center gap-3 py-3.5">
              <Skeleton className="size-8 rounded-md" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      ) : isError && !items ? (
        <p
          role="alert"
          className="px-4 py-6 text-muted-foreground text-sm sm:px-5"
        >
          No se pudieron cargar las órdenes recientes.
        </p>
      ) : !items?.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-7 text-muted-foreground sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <ClipboardList
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground/70"
            />
            <p className="text-sm">
              Aún no hay órdenes del Ministro registradas en este despacho.
            </p>
          </div>
          <Link
            to="/dashboard/workspace/$workspaceId/discurso"
            params={{ workspaceId }}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "min-h-11 shrink-0 xl:min-h-9",
            )}
          >
            <FileText />
            <span>Desde discurso</span>
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border/50">
          {items.map((item) => {
            const orderItem = item as ExecutiveOrdenRecienteWithFolio;
            const isClosed =
              item.completada || orderItem.orderClosureStatus === "cerrada";
            const due = formatCaracasDueStatus(item.dueDate, isClosed);
            const tone = DUE_TONE_CLASSES[due.tone];
            const resp = item.responsable;
            const insigniaSrc =
              resp?.insignia ??
              (resp?.grado
                ? rankInsignia(resp.grado, resp.componente, resp.unidad)?.src
                : null) ??
              null;
            const compLogo = resp?.componente
              ? componentLogo(resp.componente)
              : null;
            const ticketCode =
              item.number == null
                ? item.projectSlug
                : `${item.projectSlug}-${item.number}`;

            const respEsExterno = resp
              ? typeof resp.esExterno === "boolean"
                ? resp.esExterno
                : Boolean(resp.personaId && !resp.userId)
              : false;
            const responsableDisplay = resp
              ? toResponsableDisplay({
                  ...resp,
                  esExterno: respEsExterno,
                })
              : null;

            return (
              <li
                key={item.id}
                className="transition-colors hover:bg-accent/40"
              >
                <div className="flex min-h-11 min-w-0 items-start gap-3 px-4 py-3 sm:items-center sm:px-5">
                  <div className="pt-0.5 sm:pt-0">
                    {responsableDisplay ? (
                      <ResponsableTarjeta
                        responsable={responsableDisplay}
                        workspaceId={workspaceId}
                        triggerClassName="rounded-md"
                      >
                        <PersonaFoto
                          userId={resp?.userId}
                          personaId={resp?.personaId}
                          esExterno={respEsExterno}
                          name={resp?.name}
                          fotoUrl={resp?.fotoUrl}
                          image={resp?.fotoUrl}
                          cedula={resp?.cedula}
                          size="md"
                        />
                      </ResponsableTarjeta>
                    ) : (
                      <PersonaFoto name={null} size="md" />
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Link
                      to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
                      params={{
                        workspaceId,
                        projectId: item.projectId,
                        taskId: item.id,
                      }}
                      className="flex min-w-0 items-center gap-2 outline-none focus-visible:underline"
                    >
                      <span className="flex shrink-0 items-center [&_svg]:size-3.5">
                        {getPriorityIcon(item.priority)}
                      </span>
                      {orderItem.orderFolio ? (
                        <span className="shrink-0 rounded border border-border/80 bg-muted/60 px-1.5 py-0.5 font-mono font-medium text-[10px] text-foreground/85">
                          {orderItem.orderFolio}
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate text-sm",
                          isClosed
                            ? "text-muted-foreground line-through"
                            : "font-medium text-foreground",
                        )}
                      >
                        {item.title}
                      </span>
                      {item.esOrden ? (
                        <span className="hidden shrink-0 rounded border border-[#556b2f]/30 bg-[#556b2f]/10 px-1.5 py-0.5 font-semibold text-[10px] text-[#3f5122] tracking-wide sm:inline-flex dark:border-[#7fa646]/35 dark:bg-[#7fa646]/15 dark:text-[#b4d67c]">
                          ORDEN
                        </span>
                      ) : null}
                    </Link>

                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground text-xs">
                      {responsableDisplay ? (
                        <ResponsableTarjeta
                          responsable={responsableDisplay}
                          workspaceId={workspaceId}
                          triggerClassName="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded px-1 py-0.5 hover:bg-muted/70"
                        >
                          {insigniaSrc ? (
                            <img
                              src={insigniaSrc}
                              alt={resp?.grado ?? "Grado"}
                              className="h-3 w-auto shrink-0 object-contain"
                            />
                          ) : null}
                          {compLogo ? (
                            <img
                              src={compLogo.src}
                              alt={compLogo.code}
                              className="size-3.5 shrink-0 object-contain"
                            />
                          ) : null}
                          <PersonaNombre
                            grado={resp?.grado}
                            apellidos={resp?.apellidos}
                            nombres={resp?.nombres}
                            nombreCompleto={resp?.name}
                            cedula={resp?.cedula}
                            tieneCedula={Boolean(
                              resp?.cedula ||
                              resp?.grado ||
                              resp?.apellidos ||
                              resp?.nombres ||
                              resp?.personaId,
                            )}
                            className="text-foreground/85"
                          />
                          <ResponsableTypeBadge
                            esExterno={respEsExterno}
                            compact
                            className="text-[10px]"
                          />
                        </ResponsableTarjeta>
                      ) : (
                        <span>Sin responsable asignado</span>
                      )}

                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.projectName}</span>
                      <span className="hidden text-muted-foreground/70 md:inline">
                        ({ticketCode})
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 pt-0.5 sm:pt-0">
                    <span
                      aria-hidden="true"
                      className={cn("size-1.5 shrink-0 rounded-full", tone.dot)}
                    />
                    <span
                      className={cn(
                        "whitespace-nowrap text-xs tabular-nums",
                        tone.text,
                      )}
                    >
                      {due.label}
                    </span>
                  </div>
                </div>
                {resp && (resp.telefono || resp.correo) ? (
                  <div className="px-4 pb-3 pl-15 sm:px-5 sm:pl-16">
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
