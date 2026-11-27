import { Check, Search, Sparkles, UserX } from "lucide-react";
import { useState } from "react";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import { SigefanbPersonSearch } from "@/components/sigefanb/sigefanb-person-search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type {
  DiscursoCandidatoResponsable,
  DiscursoOrdenBorrador,
} from "@/fetchers/discurso";
import type { SigefanbPersonalItem } from "@/fetchers/sigefanb";
import { cn } from "@/lib/cn";

type OrderCandidatePickerProps = {
  orden: DiscursoOrdenBorrador;
  disabled?: boolean;
  onChange: (patch: Partial<DiscursoOrdenBorrador>) => void;
};

type CandidateWithAgenda = DiscursoCandidatoResponsable & {
  agendaUserId?: string | null;
  agendaPersonaId?: string | null;
  tieneCuentaAgenda?: boolean;
  cuentaInactiva?: boolean;
  telefono?: string | null;
  correo?: string | null;
};

function toCandidate(item: SigefanbPersonalItem): CandidateWithAgenda {
  return {
    ...item,
    componente:
      item.componente === "EJB" ||
      item.componente === "ARB" ||
      item.componente === "AMB" ||
      item.componente === "GNB" ||
      item.componente === "MIL"
        ? item.componente
        : null,
    score: 1,
    motivo: "Selección manual",
  };
}

export function OrderCandidatePicker({
  orden,
  disabled = false,
  onChange,
}: OrderCandidatePickerProps) {
  const [searchOpen, setSearchOpen] = useState(false);

  const selectedCandidate = (
    orden.responsablePersonaToken != null
      ? (orden.candidatos.find(
          (c) => c.personaToken === orden.responsablePersonaToken,
        ) ??
        (orden.responsableCedula != null
          ? (orden.candidatos.find(
              (c) => c.cedula === orden.responsableCedula,
            ) ?? null)
          : null))
      : orden.responsableCedula != null
        ? (orden.candidatos.find((c) => c.cedula === orden.responsableCedula) ??
          null)
        : null
  ) as CandidateWithAgenda | null;

  const hasAssignedPerson = Boolean(
    selectedCandidate ||
    orden.responsablePersonaId ||
    orden.responsableUserId ||
    orden.responsableNombre,
  );

  const selectedEsExterno = selectedCandidate
    ? selectedCandidate.cuentaInactiva
      ? true
      : typeof selectedCandidate.tieneCuentaAgenda === "boolean"
        ? !selectedCandidate.tieneCuentaAgenda
        : Boolean(orden.responsableEsExterno ?? !orden.responsableUserId)
    : Boolean(
        orden.responsableEsExterno ??
        (orden.responsablePersonaId && !orden.responsableUserId),
      );

  const selectCandidate = (
    candidate: CandidateWithAgenda,
    modo: "auto" | "manual",
  ) => {
    const exists = orden.candidatos.some((c) =>
      candidate.personaToken && c.personaToken
        ? c.personaToken === candidate.personaToken
        : c.cedula === candidate.cedula,
    );
    const nextCandidatos = exists
      ? orden.candidatos
      : [candidate, ...orden.candidatos].slice(0, 4);

    const esExterno = candidate.cuentaInactiva
      ? true
      : typeof candidate.tieneCuentaAgenda === "boolean"
        ? !candidate.tieneCuentaAgenda
        : true;

    onChange({
      asignacionModo: modo,
      responsableCedula: candidate.cedula,
      responsablePersonaToken: candidate.personaToken ?? null,
      responsableUserId: candidate.cuentaInactiva
        ? null
        : (candidate.agendaUserId ?? null),
      responsablePersonaId: candidate.agendaPersonaId ?? null,
      responsableNombre: candidate.nombreCompleto,
      responsableEsExterno: esExterno,
      responsableTelefono: candidate.telefono ?? null,
      responsableCorreo: candidate.correo ?? null,
      candidatos: nextCandidatos,
    });
  };

  const clearResponsible = () => {
    onChange({
      asignacionModo: "sin_responsable",
      responsableCedula: null,
      responsablePersonaToken: null,
      responsableUserId: null,
      responsablePersonaId: null,
      responsableNombre: null,
      responsableEsExterno: undefined,
      responsableTelefono: null,
      responsableCorreo: null,
    });
  };

  return (
    <div className="space-y-2.5 rounded-lg border border-border/70 bg-muted/20 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {selectedCandidate ? (
            <>
              <ResponsableAvatar
                size="sm"
                userId={
                  selectedCandidate.agendaUserId ?? orden.responsableUserId
                }
                personaId={
                  selectedCandidate.agendaPersonaId ??
                  orden.responsablePersonaId
                }
                esExterno={selectedEsExterno}
                name={selectedCandidate.nombreCompleto}
                fotoUrl={selectedCandidate.fotoUrl}
                image={selectedCandidate.fotoUrl}
                cedula={selectedCandidate.cedula}
                nacionalidad={selectedCandidate.nacionalidad}
                grado={selectedCandidate.grado}
                componente={selectedCandidate.componente}
                unidad={selectedCandidate.unidad}
                telefono={
                  selectedCandidate.telefono ?? orden.responsableTelefono
                }
                correo={selectedCandidate.correo ?? orden.responsableCorreo}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate font-medium text-xs text-foreground">
                    {selectedCandidate.grado} {selectedCandidate.nombreCompleto}
                  </span>
                  <ResponsableTypeBadge
                    esExterno={selectedEsExterno}
                    cuentaInactiva={Boolean(selectedCandidate?.cuentaInactiva)}
                    compact
                    className="text-[10px]"
                  />
                  {orden.asignacionModo === "auto" ? (
                    <Badge
                      variant="outline"
                      size="sm"
                      className="border-[#4B5D3A]/40 bg-[#4B5D3A]/10 text-[#3B4B2D] dark:text-[#A9C28E]"
                    >
                      <Sparkles className="size-2.5" />
                      Auto
                    </Badge>
                  ) : (
                    <Badge variant="secondary" size="sm">
                      Manual
                    </Badge>
                  )}
                </div>
                {selectedCandidate.unidad ? (
                  <p className="truncate text-[11px] text-muted-foreground">
                    {selectedCandidate.unidad}
                  </p>
                ) : null}
              </div>
            </>
          ) : hasAssignedPerson ? (
            <>
              <ResponsableAvatar
                size="sm"
                userId={orden.responsableUserId}
                personaId={orden.responsablePersonaId}
                esExterno={selectedEsExterno}
                name={orden.responsableNombre ?? orden.responsableMencionado}
                cedula={orden.responsableCedula}
                telefono={orden.responsableTelefono}
                correo={orden.responsableCorreo}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate font-medium text-xs text-foreground">
                    {orden.responsableNombre ?? orden.responsableMencionado}
                  </span>
                  <ResponsableTypeBadge
                    esExterno={selectedEsExterno}
                    compact
                    className="text-[10px]"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ResponsableAvatar assigned={false} size="sm" />
              <span>Sin responsable asignado</span>
              {orden.responsableMencionado ? (
                <span className="hidden truncate text-[11px] text-muted-foreground/80 sm:inline">
                  · Mención: {orden.responsableMencionado}
                </span>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Popover open={searchOpen} onOpenChange={setSearchOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="h-11 min-h-11 xl:h-7 xl:min-h-7"
                disabled={disabled}
              >
                <Search className="size-3" />
                Buscar en SIGEFANB
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-[min(340px,calc(100vw-2rem))] p-0"
            >
              <SigefanbPersonSearch
                disabled={disabled}
                onSelect={(item) => {
                  selectCandidate(toCandidate(item), "manual");
                  setSearchOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>

          {hasAssignedPerson ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={clearResponsible}
              className="h-11 min-h-11 text-muted-foreground xl:h-7 xl:min-h-7"
            >
              <UserX className="size-3" />
              Sin responsable
            </Button>
          ) : null}
        </div>
      </div>

      {orden.candidatos.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {orden.candidatos.slice(0, 3).map((candidateItem) => {
            const candidate = candidateItem as CandidateWithAgenda;
            const isSelected =
              candidate.personaToken && orden.responsablePersonaToken
                ? orden.responsablePersonaToken === candidate.personaToken
                : orden.responsableCedula === candidate.cedula;
            const candidateIsExternal = candidate.cuentaInactiva
              ? true
              : typeof candidate.tieneCuentaAgenda === "boolean"
                ? !candidate.tieneCuentaAgenda
                : !candidate.agendaUserId;

            return (
              <button
                key={candidate.personaToken ?? candidate.fotoUrl}
                type="button"
                disabled={disabled}
                onClick={() => selectCandidate(candidate, "manual")}
                className={cn(
                  "flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors xl:min-h-9 xl:px-2 xl:py-1",
                  isSelected
                    ? "border-[#4B5D3A]/60 bg-[#4B5D3A]/10 text-foreground"
                    : "border-border/80 bg-background hover:bg-accent/50",
                )}
              >
                <ResponsableAvatar
                  size="xs"
                  userId={
                    candidate.cuentaInactiva ? null : candidate.agendaUserId
                  }
                  personaId={candidate.agendaPersonaId}
                  esExterno={candidateIsExternal}
                  name={candidate.nombreCompleto}
                  fotoUrl={candidate.fotoUrl}
                  image={candidate.fotoUrl}
                  cedula={candidate.cedula}
                  nacionalidad={candidate.nacionalidad}
                  grado={candidate.grado}
                  componente={candidate.componente}
                  unidad={candidate.unidad}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="truncate font-medium text-[11px] text-foreground">
                      {candidate.grado ? `${candidate.grado} ` : ""}
                      {candidate.nombreCompleto}
                    </span>
                    <ResponsableTypeBadge
                      esExterno={candidateIsExternal}
                      cuentaInactiva={Boolean(candidate.cuentaInactiva)}
                      compact
                      className="text-[9px]"
                    />
                    <span className="shrink-0 rounded bg-muted px-1 py-0.2 font-mono text-[10px] text-muted-foreground">
                      {Math.round(candidate.score * 100)}%
                    </span>
                    {isSelected ? (
                      <Check className="size-3 shrink-0 text-[#4B5D3A]" />
                    ) : null}
                  </div>
                  {candidate.unidad ? (
                    <p className="truncate text-[10px] text-muted-foreground">
                      {candidate.unidad}
                    </p>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
