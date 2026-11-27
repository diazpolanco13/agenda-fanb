import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Flag,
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
import type { GranUnidad } from "@/fetchers/grandes-unidades";
import {
  useArchiveGranUnidad,
  useCreateGranUnidad,
  useGrandesUnidades,
  useImportGrandesUnidadesCsv,
  useReorderGrandesUnidades,
  useUpdateGranUnidad,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import { CsvImportDialog } from "./csv-import-dialog";
import { SemaforoUnidadesSettings } from "./semaforo-unidades-settings";

const CSV_EXAMPLE = [
  "nombre,sigla,color,orden",
  "Unidad Alfa,UA,#1E3A5F,1",
  "Unidad Beta,UB,#4B5D3A,2",
].join("\n");

export function GrandesUnidadesSettings() {
  const { workspace, canManageWorkspace } = useWorkspacePermission();
  const workspaceId = workspace?.id ?? "";
  const canEdit = canManageWorkspace();
  const [showArchived, setShowArchived] = useState(false);
  const showArchivedId = useId();

  const query = useGrandesUnidades(workspaceId, showArchived);
  const createMutation = useCreateGranUnidad();
  const updateMutation = useUpdateGranUnidad();
  const reorderMutation = useReorderGrandesUnidades();
  const archiveMutation = useArchiveGranUnidad();
  const importMutation = useImportGrandesUnidadesCsv();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<GranUnidad | null>(null);
  const [nombre, setNombre] = useState("");
  const [sigla, setSigla] = useState("");
  const [color, setColor] = useState("#4B5D3A");
  const [orden, setOrden] = useState("");

  const unidades = query.data?.unidades ?? [];
  const activas = unidades.filter((u) => !u.archivadaEn);

  const openDialog = (unit: GranUnidad | null) => {
    setEditing(unit);
    setNombre(unit?.nombre ?? "");
    setSigla(unit?.sigla ?? "");
    setColor(unit?.color ?? "#4B5D3A");
    setOrden(unit ? String(unit.orden) : "");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!workspaceId) return;
    const cleanNombre = nombre.trim();
    const cleanSigla = sigla.trim();
    if (!cleanNombre || !cleanSigla) {
      toast.error("El nombre y la sigla son obligatorios.");
      return;
    }
    const parsedOrden = orden.trim() ? Number(orden.trim()) : undefined;
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          nombre: cleanNombre,
          sigla: cleanSigla,
          color: color.trim() || "#4B5D3A",
          ...(parsedOrden !== undefined && Number.isFinite(parsedOrden)
            ? { orden: Math.max(0, Math.trunc(parsedOrden)) }
            : {}),
        });
        toast.success("Gran unidad actualizada.");
      } else {
        await createMutation.mutateAsync({
          workspaceId,
          nombre: cleanNombre,
          sigla: cleanSigla,
          color: color.trim() || "#4B5D3A",
          ...(parsedOrden !== undefined && Number.isFinite(parsedOrden)
            ? { orden: Math.max(0, Math.trunc(parsedOrden)) }
            : {}),
        });
        toast.success("Gran unidad creada.");
      }
      setDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar la gran unidad.",
      );
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    if (!workspaceId) return;
    const target = index + delta;
    if (target < 0 || target >= activas.length) return;
    const next = [...activas];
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

  const handleToggleArchive = async (unit: GranUnidad) => {
    try {
      await archiveMutation.mutateAsync({
        id: unit.id,
        archivada: !unit.archivadaEn,
      });
      toast.success(
        unit.archivadaEn
          ? "Gran unidad reactivada."
          : "Gran unidad desactivada.",
      );
    } catch {
      toast.error("No se pudo cambiar el estado de la unidad.");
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
        Crear gran unidad
      </Button>
    </div>
  ) : null;

  return (
    <>
      <SettingsPage
        title="Grandes unidades"
        description={
          workspace?.name
            ? `Unidades responsables configuradas para ${workspace.name}.`
            : "Unidades responsables configuradas para este espacio de trabajo."
        }
        actions={actions}
      >
        <SettingsSection
          title="Catálogo de grandes unidades"
          description="Define nombre, sigla, color y orden de presentación para las matrices y tareas."
          action={
            <div className="inline-flex min-h-11 xl:min-h-8 items-center gap-2 text-xs text-muted-foreground">
              <Switch
                id={showArchivedId}
                checked={showArchived}
                onCheckedChange={setShowArchived}
              />
              <label htmlFor={showArchivedId} className="cursor-pointer">
                Mostrar inactivas
              </label>
            </div>
          }
        >
          <SettingsCard>
            {query.isPending ? (
              <SettingsRowsSkeleton />
            ) : query.isError ? (
              <p role="alert" className="px-4 py-3.5 text-destructive text-sm">
                No se pudieron cargar las grandes unidades.
              </p>
            ) : unidades.length === 0 ? (
              <SettingsEmpty
                icon={<Flag />}
                title="Todavía no hay grandes unidades"
                description="Crea las unidades responsables manualmente o impórtalas desde un archivo CSV."
                action={actions}
              />
            ) : (
              <div className="divide-y divide-border/70">
                {unidades.map((unit) => {
                  const activeIndex = activas.findIndex(
                    (a) => a.id === unit.id,
                  );
                  const isArchived = Boolean(unit.archivadaEn);
                  return (
                    <div
                      key={unit.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="inline-flex min-w-14 shrink-0 items-center justify-center rounded-md px-2 py-1 font-mono font-semibold text-xs text-white"
                          style={{ backgroundColor: unit.color || "#4B5D3A" }}
                        >
                          {unit.sigla}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-sm text-foreground">
                            {unit.nombre}
                            {isArchived ? (
                              <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                Inactiva
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Orden #{unit.orden}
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
                                aria-label={`Subir ${unit.nombre}`}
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
                                aria-label={`Bajar ${unit.nombre}`}
                                disabled={
                                  activeIndex < 0 ||
                                  activeIndex >= activas.length - 1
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
                            aria-label={`Editar ${unit.nombre}`}
                            onClick={() => openDialog(unit)}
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
                                ? `Reactivar ${unit.nombre}`
                                : `Desactivar ${unit.nombre}`
                            }
                            onClick={() => void handleToggleArchive(unit)}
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

        <SemaforoUnidadesSettings workspaceId={workspaceId} canEdit={canEdit} />
      </SettingsPage>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Editar gran unidad" : "Crear gran unidad"}
            </DialogTitle>
            <DialogDescription>
              Configura la denominación, sigla identificadora y color de la
              unidad.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="gu-nombre"
                className="block font-medium text-xs text-foreground"
              >
                Nombre
              </label>
              <Input
                id="gu-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Unidad Operativa Norte"
                className="min-h-11 xl:min-h-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="gu-sigla"
                  className="block font-medium text-xs text-foreground"
                >
                  Sigla
                </label>
                <Input
                  id="gu-sigla"
                  value={sigla}
                  onChange={(e) => setSigla(e.target.value)}
                  placeholder="Ej. UON"
                  className="min-h-11 xl:min-h-9"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="gu-orden"
                  className="block font-medium text-xs text-foreground"
                >
                  Orden
                </label>
                <Input
                  id="gu-orden"
                  type="number"
                  min={0}
                  value={orden}
                  onChange={(e) => setOrden(e.target.value)}
                  placeholder="Auto"
                  className="min-h-11 xl:min-h-9"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="gu-color"
                className="block font-medium text-xs text-foreground"
              >
                Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Selector de color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-11 w-12 cursor-pointer rounded border border-border bg-background p-1 xl:h-9"
                />
                <Input
                  id="gu-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="#4B5D3A"
                  className="min-h-11 flex-1 font-mono xl:min-h-9"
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
        title="Importar grandes unidades desde CSV"
        description="Carga o actualiza unidades por sigla en este espacio de trabajo."
        columns={[
          {
            name: "nombre",
            required: true,
            description: "Nombre completo de la unidad.",
          },
          {
            name: "sigla",
            required: true,
            description: "Código corto único por espacio.",
          },
          {
            name: "color",
            description: "Color hexadecimal (ej. #1E3A5F).",
          },
          {
            name: "orden",
            description: "Número entero de orden en columnas.",
          },
          {
            name: "insignia",
            description: "Identificador o ruta de insignia opcional.",
          },
        ]}
        exampleCsv={CSV_EXAMPLE}
        onImport={(csv) => importMutation.mutateAsync({ workspaceId, csv })}
      />
    </>
  );
}
