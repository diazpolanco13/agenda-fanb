import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Pencil,
  PlusIcon,
  Upload,
} from "lucide-react";
import { useId, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsEmpty } from "@/components/settings/settings-empty";
import { SettingsPage } from "@/components/settings/settings-page";
import { SettingsRowsSkeleton } from "@/components/settings/settings-rows-skeleton";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { EstadoAvanceUnidad } from "@/fetchers/grandes-unidades";
import {
  useCreateEstadoAvanceUnidad,
  useEstadosAvanceUnidad,
  useImportEstadosAvanceCsv,
  useReorderEstadosAvanceUnidad,
  useUpdateEstadoAvanceUnidad,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import { CsvImportDialog } from "./csv-import-dialog";

const CSV_EXAMPLE = [
  "nombre,color,cuenta_como_cumplido,excluir_de_promedio,porcentaje_por_defecto,orden",
  "Pendiente,#64748B,no,no,0,1",
  "En ejecución,#D97706,no,no,50,2",
  "Cumplida,#16A34A,si,no,100,3",
  "No aplica,#94A3B8,no,si,0,4",
].join("\n");

export function EstadosAvanceSettings() {
  const { workspace, canManageWorkspace } = useWorkspacePermission();
  const workspaceId = workspace?.id ?? "";
  const canEdit = canManageWorkspace();
  const [showArchived, setShowArchived] = useState(false);
  const showArchivedId = useId();

  const query = useEstadosAvanceUnidad(workspaceId, showArchived);
  const createMutation = useCreateEstadoAvanceUnidad();
  const updateMutation = useUpdateEstadoAvanceUnidad();
  const reorderMutation = useReorderEstadosAvanceUnidad();
  const importMutation = useImportEstadosAvanceCsv();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<EstadoAvanceUnidad | null>(null);
  const [nombre, setNombre] = useState("");
  const [color, setColor] = useState("#64748B");
  const [cuentaComoCumplido, setCuentaComoCumplido] = useState(false);
  const [excluirDePromedio, setExcluirDePromedio] = useState(false);
  const [porcentajePorDefecto, setPorcentajePorDefecto] = useState("");
  const [orden, setOrden] = useState("");

  const estados = query.data?.estados ?? [];
  const activos = estados.filter((e) => !e.archivadoEn);

  const openDialog = (estado: EstadoAvanceUnidad | null) => {
    setEditing(estado);
    setNombre(estado?.nombre ?? "");
    setColor(estado?.color ?? "#64748B");
    setCuentaComoCumplido(Boolean(estado?.cuentaComoCumplido));
    setExcluirDePromedio(Boolean(estado?.excluirDePromedio));
    setPorcentajePorDefecto(
      estado?.porcentajePorDefecto != null
        ? String(estado.porcentajePorDefecto)
        : "",
    );
    setOrden(estado ? String(estado.orden) : "");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!workspaceId) return;
    const cleanNombre = nombre.trim();
    if (!cleanNombre) {
      toast.error("El nombre del estado es obligatorio.");
      return;
    }
    const parsedOrden = orden.trim() ? Number(orden.trim()) : undefined;
    const parsedPct = porcentajePorDefecto.trim()
      ? Math.max(0, Math.min(100, Math.round(Number(porcentajePorDefecto))))
      : null;

    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          nombre: cleanNombre,
          color: color.trim() || "#64748B",
          cuentaComoCumplido,
          excluirDePromedio,
          porcentajePorDefecto:
            parsedPct !== null && Number.isFinite(parsedPct) ? parsedPct : null,
          ...(parsedOrden !== undefined && Number.isFinite(parsedOrden)
            ? { orden: Math.max(0, Math.trunc(parsedOrden)) }
            : {}),
        });
        toast.success("Estado de avance actualizado.");
      } else {
        await createMutation.mutateAsync({
          workspaceId,
          nombre: cleanNombre,
          color: color.trim() || "#64748B",
          cuentaComoCumplido,
          excluirDePromedio,
          porcentajePorDefecto:
            parsedPct !== null && Number.isFinite(parsedPct) ? parsedPct : null,
          ...(parsedOrden !== undefined && Number.isFinite(parsedOrden)
            ? { orden: Math.max(0, Math.trunc(parsedOrden)) }
            : {}),
        });
        toast.success("Estado de avance creado.");
      }
      setDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el estado de avance.",
      );
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    if (!workspaceId) return;
    const target = index + delta;
    if (target < 0 || target >= activos.length) return;
    const next = [...activos];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    try {
      await reorderMutation.mutateAsync({
        workspaceId,
        orderedIds: next.map((item) => item.id),
      });
    } catch {
      toast.error("No se pudo actualizar el orden.");
    }
  };

  const handleToggleArchive = async (estado: EstadoAvanceUnidad) => {
    try {
      await updateMutation.mutateAsync({
        id: estado.id,
        archivado: !estado.archivadoEn,
      });
      toast.success(
        estado.archivadoEn
          ? "Estado de avance reactivado."
          : "Estado de avance desactivado.",
      );
    } catch {
      toast.error("No se pudo cambiar el estado.");
    }
  };

  const actions = canEdit ? (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 xl:min-h-8"
        onClick={() => setImportOpen(true)}
      >
        <Upload className="size-3.5" />
        Importar CSV
      </Button>
      <Button
        type="button"
        size="sm"
        className="min-h-11 xl:min-h-8"
        onClick={() => openDialog(null)}
      >
        <PlusIcon className="size-3.5" />
        Crear estado de avance
      </Button>
    </div>
  ) : null;

  return (
    <>
      <SettingsPage
        title="Estados de avance"
        description={
          workspace?.name
            ? `Estados de cumplimiento por unidad configurados en ${workspace.name}.`
            : "Estados de cumplimiento por unidad configurados en este espacio."
        }
        actions={actions}
      >
        <SettingsSection
          title="Catálogo de estados de avance"
          description="Define nombre, color, si cuenta como cumplido (100%) o si se excluye del promedio."
          action={
            <div className="inline-flex min-h-11 xl:min-h-8 items-center gap-2 text-xs text-muted-foreground">
              <Switch
                id={showArchivedId}
                checked={showArchived}
                onCheckedChange={setShowArchived}
              />
              <label htmlFor={showArchivedId} className="cursor-pointer">
                Mostrar inactivos
              </label>
            </div>
          }
        >
          <SettingsCard>
            {query.isPending ? (
              <SettingsRowsSkeleton />
            ) : query.isError ? (
              <p role="alert" className="px-4 py-3.5 text-destructive text-sm">
                No se pudieron cargar los estados de avance.
              </p>
            ) : estados.length === 0 ? (
              <SettingsEmpty
                icon={<CheckCircle2 />}
                title="Todavía no hay estados de avance"
                description="Crea los estados que usarán las unidades en la matriz o impórtalos desde CSV."
                action={actions}
              />
            ) : (
              <div className="divide-y divide-border/70">
                {estados.map((estado) => {
                  const activeIndex = activos.findIndex(
                    (a) => a.id === estado.id,
                  );
                  const isArchived = Boolean(estado.archivadoEn);
                  return (
                    <div
                      key={estado.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="size-3.5 shrink-0 rounded-full"
                          style={{ backgroundColor: estado.color || "#64748B" }}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-sm text-foreground">
                              {estado.nombre}
                            </p>
                            {estado.cuentaComoCumplido ? (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-[11px] text-emerald-700 dark:text-emerald-300">
                                Cuenta como cumplido
                              </span>
                            ) : null}
                            {estado.excluirDePromedio ? (
                              <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-[11px] text-muted-foreground">
                                Excluido del promedio
                              </span>
                            ) : null}
                            {isArchived ? (
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                Inactivo
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Orden #{estado.orden}
                            {estado.porcentajePorDefecto != null
                              ? ` · Porcentaje sugerido: ${estado.porcentajePorDefecto}%`
                              : ""}
                          </p>
                        </div>
                      </div>

                      {canEdit ? (
                        <div className="flex shrink-0 items-center gap-1">
                          {!isArchived ? (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="min-h-11 min-w-11 xl:min-h-8 xl:min-w-8"
                                aria-label={`Subir ${estado.nombre}`}
                                disabled={activeIndex <= 0}
                                onClick={() => void handleMove(activeIndex, -1)}
                              >
                                <ArrowUp className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="min-h-11 min-w-11 xl:min-h-8 xl:min-w-8"
                                aria-label={`Bajar ${estado.nombre}`}
                                disabled={
                                  activeIndex < 0 ||
                                  activeIndex >= activos.length - 1
                                }
                                onClick={() => void handleMove(activeIndex, 1)}
                              >
                                <ArrowDown className="size-3.5" />
                              </Button>
                            </>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="min-h-11 min-w-11 xl:min-h-8 xl:min-w-8"
                            aria-label={`Editar ${estado.nombre}`}
                            onClick={() => openDialog(estado)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="min-h-11 min-w-11 xl:min-h-8 xl:min-w-8"
                            aria-label={
                              isArchived
                                ? `Reactivar ${estado.nombre}`
                                : `Desactivar ${estado.nombre}`
                            }
                            onClick={() => void handleToggleArchive(estado)}
                          >
                            {isArchived ? (
                              <ArchiveRestore className="size-3.5" />
                            ) : (
                              <Archive className="size-3.5" />
                            )}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </SettingsCard>
        </SettingsSection>
      </SettingsPage>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Editar estado de avance" : "Crear estado de avance"}
            </DialogTitle>
            <DialogDescription>
              Configura cómo impacta este estado en el cálculo del porcentaje de
              cumplimiento.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="est-nombre"
                className="block font-medium text-xs text-foreground"
              >
                Nombre
              </label>
              <Input
                id="est-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. En ejecución"
                className="min-h-11 xl:min-h-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="est-color"
                  className="block font-medium text-xs text-foreground"
                >
                  Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Color del estado"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-11 w-11 cursor-pointer rounded border border-border bg-background p-1 xl:h-9"
                  />
                  <Input
                    id="est-color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="min-h-11 flex-1 font-mono xl:min-h-9"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="est-pct"
                  className="block font-medium text-xs text-foreground"
                >
                  % sugerido (opcional)
                </label>
                <Input
                  id="est-pct"
                  type="number"
                  min={0}
                  max={100}
                  value={porcentajePorDefecto}
                  onChange={(e) => setPorcentajePorDefecto(e.target.value)}
                  placeholder="0-100"
                  className="min-h-11 xl:min-h-9"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="est-orden"
                className="block font-medium text-xs text-foreground"
              >
                Orden
              </label>
              <Input
                id="est-orden"
                type="number"
                min={0}
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
                placeholder="Auto"
                className="min-h-11 xl:min-h-9"
              />
            </div>

            <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
              <div className="flex min-h-11 xl:min-h-8 items-center justify-between gap-2">
                <label
                  htmlFor="est-cumplido"
                  className="cursor-pointer text-xs font-medium text-foreground"
                >
                  Cuenta como cumplido (100%)
                </label>
                <Switch
                  id="est-cumplido"
                  checked={cuentaComoCumplido}
                  onCheckedChange={(checked) => {
                    setCuentaComoCumplido(checked);
                    if (checked) setExcluirDePromedio(false);
                  }}
                />
              </div>
              <div className="flex min-h-11 xl:min-h-8 items-center justify-between gap-2">
                <label
                  htmlFor="est-excluir"
                  className="cursor-pointer text-xs font-medium text-foreground"
                >
                  Excluir del promedio (no aplica)
                </label>
                <Switch
                  id="est-excluir"
                  checked={excluirDePromedio}
                  onCheckedChange={(checked) => {
                    setExcluirDePromedio(checked);
                    if (checked) setCuentaComoCumplido(false);
                  }}
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 xl:min-h-9"
              onClick={() => setDialogOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="min-h-11 xl:min-h-9"
              disabled={createMutation.isPending || updateMutation.isPending}
              onClick={() => void handleSave()}
            >
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Importar estados de avance desde CSV"
        description="Carga o actualiza estados de avance y sus reglas de cálculo."
        columns={[
          {
            name: "nombre",
            required: true,
            description: "Nombre del estado.",
          },
          {
            name: "color",
            description: "Color hexadecimal (ej. #16A34A).",
          },
          {
            name: "cuenta_como_cumplido",
            description: "si / no — marca el estado como 100% cumplido.",
          },
          {
            name: "excluir_de_promedio",
            description: "si / no — excluye la celda del promedio de la orden.",
          },
          {
            name: "porcentaje_por_defecto",
            description: "Entero 0-100 asignado por defecto.",
          },
          {
            name: "orden",
            description: "Número entero de orden.",
          },
        ]}
        exampleCsv={CSV_EXAMPLE}
        onImport={(csv) => importMutation.mutateAsync({ workspaceId, csv })}
      />
    </>
  );
}
