import { useNavigate } from "@tanstack/react-router";
import { FileText, Plus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExecutiveUsuario } from "@/fetchers/executive";
import { componentLogo } from "@/lib/military-assets";
import {
  abbreviateMilitaryRank,
  formatCaracasLongDate,
  getCaracasGreeting,
  stripRankPrefix,
} from "./rank-format";

type CommandHeaderProps = {
  workspaceId: string;
  usuario?: ExecutiveUsuario;
  isLoading: boolean;
  canCreateTasks: boolean;
  needsProjectFirst: boolean;
  onCreateTask: () => void;
};

import { abbreviateGrado } from "@/lib/persona-nombre";

function buildGreetingName(usuario: ExecutiveUsuario): string {
  const cleanName = stripRankPrefix(usuario.name);
  const tokens = cleanName.split(/\s+/).filter(Boolean);
  const shortPerson =
    tokens.length <= 2
      ? cleanName
      : `${tokens[0]} ${tokens[tokens.length - 2]}`;
  const rank =
    abbreviateGrado(usuario.grado) ??
    usuario.gradoCorto ??
    abbreviateMilitaryRank(usuario.grado) ??
    null;

  if (rank && shortPerson) return `${rank} ${shortPerson}`;
  if (shortPerson) return shortPerson;
  return usuario.name;
}

export function CommandHeader({
  workspaceId,
  usuario,
  isLoading,
  canCreateTasks,
  needsProjectFirst,
  onCreateTask,
}: CommandHeaderProps) {
  const navigate = useNavigate();
  const greeting = getCaracasGreeting();
  const rawDateLabel = formatCaracasLongDate();
  const dateLabel =
    rawDateLabel.charAt(0).toLocaleUpperCase("es-VE") + rawDateLabel.slice(1);
  const compLogo = usuario?.componente
    ? componentLogo(usuario.componente)
    : null;
  const discursoUrl = `/dashboard/workspace/${workspaceId}/discurso`;
  const despachoUrl = `/despacho?workspaceId=${encodeURIComponent(workspaceId)}`;

  const titleText = usuario
    ? `${greeting}, ${buildGreetingName(usuario)}`
    : greeting;

  return (
    <div className="@container border-border/80 border-b pb-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
        <div className="flex min-w-[min(100%,23rem)] flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-xs">
            <span className="whitespace-nowrap">{dateLabel}</span>
            {usuario?.unidad || compLogo ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <span aria-hidden="true" className="hidden @md:inline">
                  ·
                </span>
                {compLogo ? (
                  <img
                    src={compLogo.src}
                    alt={compLogo.name}
                    className="size-3.5 shrink-0 object-contain"
                  />
                ) : null}
                <span
                  title={usuario?.unidad ?? compLogo?.name}
                  className="truncate"
                >
                  {usuario?.unidad ?? compLogo?.name}
                </span>
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2.5">
            {usuario?.insignia ? (
              <img
                src={usuario.insignia}
                alt={usuario.grado ?? "Insignia"}
                className="h-5 w-auto shrink-0 object-contain sm:h-6"
              />
            ) : null}
            {isLoading && !usuario ? (
              <Skeleton className="h-8 w-64 sm:w-80" />
            ) : (
              <h1 className="min-w-0 flex-1 text-balance font-semibold text-xl leading-snug text-foreground tracking-tight @md:text-2xl @4xl:text-[28px]">
                {titleText}
              </h1>
            )}
          </div>
        </div>

        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="min-h-11 border-border/80 xl:min-h-9"
            onClick={() => navigate({ to: despachoUrl })}
          >
            <ShieldCheck />
            <span>Modo Despacho</span>
          </Button>
          {canCreateTasks ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="min-h-11 border-border/80 xl:min-h-9"
                onClick={() => navigate({ to: discursoUrl })}
              >
                <FileText />
                <span>Desde discurso</span>
              </Button>
              <Button
                size="sm"
                className="min-h-11 xl:min-h-9"
                onClick={onCreateTask}
              >
                <Plus />
                <span>
                  {needsProjectFirst ? "Nuevo proyecto" : "Nueva tarea"}
                </span>
              </Button>
            </>
          ) : null}
        </div>
      </header>
    </div>
  );
}
