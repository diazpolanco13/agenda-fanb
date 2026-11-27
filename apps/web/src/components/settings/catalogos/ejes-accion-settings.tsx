import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Compass,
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
import type { EjeAccion } from "@/fetchers/grandes-unidades";
import {
  useCreateEjeAccion,
  useEjesAccion,
  useImportEjesAccionCsv,
  useReorderEjesAccion,
  useUpdateEjeAccion,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import { CsvImportDialog } from "./csv-import-dialog";

const CSV_EXAMPLE = [
  "nombre,descripcion,color,orden",
  "Eje Operativo,Línea prioritaria de ejecución,#1E3A5F,1",
  "Eje Institucional,Fortalecimiento interno,#4B5D3A,2",
].join("\n");

export function EjesAccionSettings() {
  const { workspace, canManageWorkspace } = useWorkspacePermission();
  const workspaceId = workspace?.id ?? "";
  const canEdit = canManageWorkspace();
  const [showArchived, setShowArchived] = useState(false);
  const showArchivedId = useId();

  const query = useEjesAccion(workspaceId, showArchived);
  const createMutation = useCreateEjeAccion();
  const updateMutation = useUpdateEjeAccion();
  const reorderMutation = useReorderEjesAccion();
  const importMutation = useImportEjesAccionCsv();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<EjeAccion | null>(null);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [color, setColor] = useState("#475569");
  const [orden, setOrden] = useState("");

  const ejes = query.data?.ejes ?? [];
  const activos = ejes.filter((e) => !e.archivadoEn);

  const openDialog = (eje: EjeAccion | null) => {
    setEditing(eje);
    setNombre(eje?.nombre ?? "");
    setDescripcion(eje?.descripcion ?? "");
    setColor(eje?.color ?? "#475569");
    setOrden(eje ? String(eje.orden) : "");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!workspaceId) return;
    const cleanNombre = nombre.trim();
    if (!cleanNombre) {
      toast.error("El nombre del eje es obligatorio.");
      return;
    }
    const parsedOrden = orden.trim() ? Number(orden.trim()) : undefined;
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          nombre: cleanNombre,
          descripcion: descripcion.trim() || null,
          color: color.trim() || "#475569",
          ...(parsedOrden !== undefined && Number.isFinite(parsedOrden)
            ? { orden: Math.max(0, Math.trunc(parsedOrden)) }
            : {}),
        });
        toast.success("Eje de acción actualizado.");
      } else {
        await createMutation.mutateAsync({
          workspaceId,
          nombre: cleanNombre,
          descripcion: descripcion.trim() || null,
          color: color.trim() || "#475569",
          ...(parsedOrden !== undefined && Number.isFinite(parsedOrden)
            ? { orden: Math.max(0, Math.trunc(parsedOrden)) }
            : {}),
        });
        toast.success("Eje de acción creado.");
      }
      setDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el eje de acción.",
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

  const handleToggleArchive = async (eje: EjeAccion) => {
    try {
      await updateMutation.mutateAsync({
        id: eje.id,
        archivado: !eje.archivadoEn,
      });
      toast.success(
        eje.archivadoEn
          ? "Eje de acción reactivado."
          : "Eje de acción desactivado.",
      );
    } catch {
      toast.error("No se pudo cambiar el estado del eje.");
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
        Crear eje de acción
      </Button>
    </div>
  ) : null;

  return (
    <>
      <SettingsPage
        title="Ejes de acción"
        description={
          workspace?.name
            ? `Ejes estratégicos configurados para ${workspace.name}.`
            : "Ejes estratégicos configurados para este espacio de trabajo."
        }
        actions={actions}
      >
        <SettingsSection
          title="Catálogo de ejes de acción"
          description="Agrupan objetivos estratégicos, órdenes y filas en la matriz."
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
                No se pudieron cargar los ejes de acción.
              </p>
            ) : ejes.length === 0 ? (
              <SettingsEmpty
                icon={<Compass />}
                title="Todavía no hay ejes de acción"
                description="Crea los ejes estratégicos desde aquí o impórtalos desde un archivo CSV."
                action={actions}
              />
            ) : (
              <div className="divide-y divide-border/70">
                {ejes.map((eje) => {
                  const activeIndex = activos.findIndex((a) => a.id === eje.id);
                  const isArchived = Boolean(eje.archivadoEn);
                  return (
                    <div
                      key={eje.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="size-3.5 shrink-0 rounded-full"
                          style={{ backgroundColor: eje.color || "#475569" }}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-sm text-foreground">
                            {eje.nombre}
                            {isArchived ? (
                              <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                Inactivo
                              </span>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            Orden #{eje.orden}
                            {eje.descripcion ? ` · ${eje.descripcion}` : ""}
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
                                aria-label={`Subir ${eje.nombre}`}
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
                                aria-label={`Bajar ${eje.nombre}`}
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
                            aria-label={`Editar ${eje.nombre}`}
                            onClick={() => openDialog(eje)}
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
                                ? `Reactivar ${eje.nombre}`
                                : `Desactivar ${eje.nombre}`
                            }
                            onClick={() => void handleToggleArchive(eje)}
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
              {editing ? "Editar eje de acción" : "Crear eje de acción"}
            </DialogTitle>
            <DialogDescription>
              Define el nombre, color y descripción del eje estratégico.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="eje-nombre"
                className="block font-medium text-xs text-foreground"
              >
                Nombre
              </label>
              <Input
                id="eje-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Eje Estratégico 1"
                className="min-h-11 xl:min-h-9"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="eje-descripcion"
                className="block font-medium text-xs text-foreground"
              >
                Descripción (opcional)
              </label>
              <Input
                id="eje-descripcion"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Alcance del eje de acción"
                className="min-h-11 xl:min-h-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="eje-color"
                  className="block font-medium text-xs text-foreground"
                >
                  Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Color del eje"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-11 w-11 cursor-pointer rounded border border-border bg-background p-1 xl:h-9"
                  />
                  <Input
                    id="eje-color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="min-h-11 flex-1 font-mono xl:min-h-9"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="eje-orden"
                  className="block font-medium text-xs text-foreground"
                >
                  Orden
                </label>
                <Input
                  id="eje-orden"
                  type="number"
                  min={0}
                  value={orden}
                  onChange={(e) => setOrden(e.target.value)}
                  placeholder="Auto"
                  className="min-h-11 xl:min-h-9"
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
        title="Importar ejes de acción desde CSV"
        description="Carga o actualiza ejes de acción en este espacio de trabajo."
        columns={[
          {
            name: "nombre",
            required: true,
            description: "Nombre único del eje de acción.",
          },
          {
            name: "descripcion",
            description: "Detalle opcional del eje.",
          },
          {
            name: "color",
            description: "Color hexadecimal (ej. #475569).",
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
