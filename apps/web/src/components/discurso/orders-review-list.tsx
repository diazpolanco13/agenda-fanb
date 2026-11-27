import {
  CheckCircle2,
  ChevronDown,
  Cpu,
  FileDown,
  Quote,
  Save,
  Sparkles,
  Users,
} from "lucide-react";
import { useState } from "react";
import { OrderCandidatePicker } from "@/components/discurso/order-candidate-picker";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type {
  DiscursoOrdenBorrador,
  DiscursoPrioridad,
} from "@/fetchers/discurso";
import { cn } from "@/lib/cn";

type ProjectOption = {
  id: string;
  name: string;
};

type OrdersReviewListProps = {
  ordenes: DiscursoOrdenBorrador[];
  projects: ProjectOption[];
  motorUsado: string;
  fallbackMotivo?: string;
  asistentesText: string;
  onChangeAsistentesText: (next: string) => void;
  isSaving: boolean;
  isApproving: boolean;
  isDownloadingPdf: boolean;
  canSaveDraft: boolean;
  canDownloadPdf: boolean;
  onChangeOrdenes: (next: DiscursoOrdenBorrador[]) => void;
  onSaveDraft: () => void;
  onDownloadPdf: () => void;
  onApprove: () => void;
};

const PRIORIDADES: { value: DiscursoPrioridad; label: string }[] = [
  { value: "no-priority", label: "Sin prioridad" },
  { value: "low", label: "Baja" },
  { value: "medium", label: "Media" },
  { value: "high", label: "Alta" },
  { value: "urgent", label: "Urgente" },
];

export function OrdersReviewList({
  ordenes,
  projects,
  motorUsado,
  fallbackMotivo,
  asistentesText,
  onChangeAsistentesText,
  isSaving,
  isApproving,
  isDownloadingPdf,
  canSaveDraft,
  canDownloadPdf,
  onChangeOrdenes,
  onSaveDraft,
  onDownloadPdf,
  onApprove,
}: OrdersReviewListProps) {
  const [bulkProjectId, setBulkProjectId] = useState<string>("");
  const selectedPendingCount = ordenes.filter(
    (o) => o.seleccionada && !o.createdTaskId,
  ).length;

  const updateOrder = (id: string, patch: Partial<DiscursoOrdenBorrador>) => {
    onChangeOrdenes(
      ordenes.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const applyBulkProject = (projectId: string | null) => {
    if (!projectId) return;
    setBulkProjectId(projectId);
    onChangeOrdenes(
      ordenes.map((item) =>
        item.createdTaskId ? item : { ...item, proyectoId: projectId },
      ),
    );
  };

  return (
    <section className="@container/orders space-y-4 rounded-xl border border-border/80 bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 border-border/70 border-b pb-3.5 @[40rem]/orders:flex-row @[40rem]/orders:items-center @[40rem]/orders:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-sm text-foreground tracking-tight">
              Acta borrador · Órdenes detectadas ({ordenes.length})
            </h2>
            {motorUsado === "ollama" ? (
              <Badge
                variant="outline"
                size="sm"
                className="border-[#1E3A5F]/40 bg-[#1E3A5F]/10 text-[#1E3A5F] dark:text-[#93B8E8]"
              >
                <Sparkles className="size-3" />
                IA local
              </Badge>
            ) : (
              <Badge variant="secondary" size="sm">
                <Cpu className="size-3" />
                Reglas
              </Badge>
            )}
          </div>
          {fallbackMotivo ? (
            <p className="text-xs text-muted-foreground">{fallbackMotivo}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {projects.length > 0 && ordenes.length > 0 ? (
            <div className="w-full sm:w-48">
              <Select value={bulkProjectId} onValueChange={applyBulkProject}>
                <SelectTrigger
                  size="sm"
                  aria-label="Proyecto para todas"
                  className="h-11 min-h-11 xl:h-8 xl:min-h-8"
                >
                  <SelectValue placeholder="Proyecto para todas..." />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {canDownloadPdf ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={isDownloadingPdf}
              disabled={isSaving || isApproving}
              onClick={onDownloadPdf}
              className="h-11 min-h-11 xl:h-9 xl:min-h-9"
            >
              <FileDown className="size-3.5" />
              Descargar Acta PDF
            </Button>
          ) : null}

          {canSaveDraft ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={isSaving}
              disabled={isApproving || ordenes.length === 0}
              onClick={onSaveDraft}
              className="h-11 min-h-11 xl:h-9 xl:min-h-9"
            >
              <Save className="size-3.5" />
              Guardar borrador
            </Button>
          ) : null}

          <Button
            type="button"
            size="sm"
            loading={isApproving}
            disabled={isSaving || selectedPendingCount === 0}
            onClick={onApprove}
            className="h-11 min-h-11 bg-[#4B5D3A] border-[#4B5D3A] text-white hover:bg-[#3F4E30] xl:h-9 xl:min-h-9"
          >
            <CheckCircle2 className="size-3.5" />
            Crear {selectedPendingCount}{" "}
            {selectedPendingCount === 1 ? "tarea" : "tareas"}
          </Button>
        </div>
      </div>

      <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-3">
        <label
          htmlFor="discurso-asistentes"
          className="flex items-center gap-1.5 font-medium text-xs text-muted-foreground"
        >
          <Users className="size-3.5" />
          <span>Asistentes (opcional, para el Acta PDF)</span>
        </label>
        <Textarea
          id="discurso-asistentes"
          rows={2}
          value={asistentesText}
          onChange={(event) => onChangeAsistentesText(event.target.value)}
          placeholder="Nombres y grados separados por comas o líneas..."
          className="min-h-14 text-xs"
        />
      </div>

      {ordenes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/80 px-4 py-8 text-center text-xs text-muted-foreground">
          No se detectaron órdenes en el texto analizado. Puedes editar la
          transcripción y volver a extraer.
        </div>
      ) : (
        <div className="space-y-3">
          {ordenes.map((orden, index) => {
            const isCreated = Boolean(orden.createdTaskId);
            const selectedProjectName =
              projects.find((p) => p.id === orden.proyectoId)?.name ??
              "Seleccionar proyecto";

            return (
              <article
                key={orden.id}
                className={cn(
                  "space-y-3 rounded-xl border border-border/80 bg-background/70 p-3.5 transition-opacity sm:p-4",
                  !orden.seleccionada && !isCreated && "opacity-65",
                )}
              >
                <div className="flex items-start gap-2 sm:gap-3">
                  <label
                    htmlFor={`orden-select-${orden.id}`}
                    className="-m-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center xl:m-0 xl:mt-1.5 xl:size-5"
                  >
                    <Checkbox
                      id={`orden-select-${orden.id}`}
                      checked={orden.seleccionada}
                      disabled={isCreated}
                      aria-label={`Seleccionar orden ${index + 1}`}
                      onCheckedChange={(checked) =>
                        updateOrder(orden.id, {
                          seleccionada: Boolean(checked),
                        })
                      }
                    />
                  </label>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        #{index + 1}
                      </span>
                      {orden.pistas.componente ? (
                        <Badge variant="outline" size="sm">
                          {orden.pistas.componente}
                        </Badge>
                      ) : null}
                      {orden.responsablePersonaId &&
                      !orden.responsableUserId ? (
                        <ResponsableTypeBadge esExterno compact />
                      ) : null}
                      {isCreated ? (
                        <Badge variant="success" size="sm" className="ml-auto">
                          <CheckCircle2 className="size-3" />
                          {orden.folio
                            ? `${orden.folio} · Tarea creada`
                            : "Tarea creada"}
                        </Badge>
                      ) : null}
                    </div>

                    <Input
                      value={orden.titulo}
                      disabled={isCreated}
                      aria-label={`Título de la orden ${index + 1}`}
                      onChange={(event) =>
                        updateOrder(orden.id, { titulo: event.target.value })
                      }
                      className="min-h-11 font-medium xl:min-h-9 [&_[data-slot=input]]:h-11 xl:[&_[data-slot=input]]:h-9"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 @[34rem]/orders:grid-cols-3">
                  <div className="min-w-0 space-y-1">
                    <span
                      id={`orden-proyecto-label-${orden.id}`}
                      className="block font-medium text-[11px] text-muted-foreground"
                    >
                      Proyecto destino
                    </span>
                    <Select
                      value={orden.proyectoId ?? ""}
                      disabled={isCreated}
                      onValueChange={(value) =>
                        updateOrder(orden.id, { proyectoId: value || null })
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        aria-labelledby={`orden-proyecto-label-${orden.id}`}
                        className="h-11 min-h-11 xl:h-8 xl:min-h-8"
                      >
                        <SelectValue placeholder="Seleccionar proyecto">
                          {selectedProjectName}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {projects.map((project) => (
                          <SelectItem key={project.id} value={project.id}>
                            {project.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <label
                      htmlFor={`orden-plazo-${orden.id}`}
                      className="block font-medium text-[11px] text-muted-foreground"
                    >
                      Fecha límite
                      {orden.plazoTexto ? ` (${orden.plazoTexto})` : ""}
                    </label>
                    <Input
                      id={`orden-plazo-${orden.id}`}
                      type="date"
                      size="sm"
                      disabled={isCreated}
                      value={orden.plazo ?? ""}
                      onChange={(event) =>
                        updateOrder(orden.id, {
                          plazo: event.target.value || null,
                        })
                      }
                      className="min-h-11 xl:min-h-8 [&_[data-slot=input]]:h-11 xl:[&_[data-slot=input]]:h-8"
                    />
                  </div>

                  <div className="min-w-0 space-y-1">
                    <span
                      id={`orden-prioridad-label-${orden.id}`}
                      className="block font-medium text-[11px] text-muted-foreground"
                    >
                      Prioridad
                    </span>
                    <Select
                      value={orden.prioridad}
                      disabled={isCreated}
                      onValueChange={(value) =>
                        updateOrder(orden.id, {
                          prioridad: (value as DiscursoPrioridad) || "medium",
                        })
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        aria-labelledby={`orden-prioridad-label-${orden.id}`}
                        className="h-11 min-h-11 xl:h-8 xl:min-h-8"
                      >
                        <SelectValue>
                          {PRIORIDADES.find((p) => p.value === orden.prioridad)
                            ?.label ?? "Media"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORIDADES.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <OrderCandidatePicker
                  orden={orden}
                  disabled={isCreated}
                  onChange={(patch) => updateOrder(orden.id, patch)}
                />

                <Collapsible>
                  <CollapsibleTrigger className="inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground xl:min-h-7">
                    <Quote className="size-3" />
                    <span>Cita textual</span>
                    <ChevronDown className="size-3" />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <blockquote className="mt-2 rounded-md border-l-2 border-[#4B5D3A]/60 bg-muted/30 px-3 py-2 text-xs italic text-muted-foreground">
                      «{orden.citaTextual}»
                    </blockquote>
                  </CollapsibleContent>
                </Collapsible>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
