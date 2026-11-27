import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Pencil,
  PlusIcon,
  Target,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { ObjetivoMinisterial } from "@/fetchers/grandes-unidades";
import {
  useCreateObjetivoMinisterial,
  useImportObjetivosMinisterialesCsv,
  useObjetivosMinisteriales,
  useReorderObjetivosMinisteriales,
  useUpdateObjetivoMinisterial,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import { CsvImportDialog } from "./csv-import-dialog";

const CSV_EXAMPLE = [
  "eje,objetivo,orden",
  "Eje Operativo,Fortalecer la capacidad de respuesta,1",
  "Eje Institucional,Optimizar procesos administrativos,2",
].join("\n");

export function ObjetivosEstrategicosSettings() {
  const { workspace, canManageWorkspace } = useWorkspacePermission();
  const workspaceId = workspace?.id ?? "";
  const canEdit = canManageWorkspace();
  const [showArchived, setShowArchived] = useState(false);
  const showArchivedId = useId();

  const query = useObjetivosMinisteriales(workspaceId, undefined, showArchived);
  const { data: projects = [] } = useGetProjects({ workspaceId });
  const createMutation = useCreateObjetivoMinisterial();
  const updateMutation = useUpdateObjetivoMinisterial();
  const reorderMutation = useReorderObjetivosMinisteriales();
  const importMutation = useImportObjetivosMinisterialesCsv();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ObjetivoMinisterial | null>(null);
  const [ejeId, setEjeId] = useState("");
  const [projectId, setProjectId] = useState<string>("all");
  const [objetivo, setObjetivo] = useState("");
  const [orden, setOrden] = useState("");

  const ejes = query.data?.ejes ?? [];
  const objetivos = query.data?.objetivos ?? [];
  const activos = objetivos.filter((o) => !o.archivadoEn);
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));

  const openDialog = (item: ObjetivoMinisterial | null) => {
    setEditing(item);
    setEjeId(item?.ejeId ?? ejes[0]?.id ?? "");
    setProjectId(item?.projectId ?? "all");
    setObjetivo(item?.objetivo ?? "");
    setOrden(item ? String(item.orden) : "");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!workspaceId) return;
    if (!ejeId) {
      toast.error("Crea o selecciona primero un eje de acción.");
      return;
    }
    const cleanObjetivo = objetivo.trim();
    if (!cleanObjetivo) {
      toast.error("El texto del objetivo estratégico es obligatorio.");
      return;
    }
    const parsedOrden = orden.trim() ? Number(orden.trim()) : undefined;
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          ejeId,
          projectId: projectId === "all" ? null : projectId,
          objetivo: cleanObjetivo,
          ...(parsedOrden !== undefined && Number.isFinite(parsedOrden)
            ? { orden: Math.max(0, Math.trunc(parsedOrden)) }
            : {}),
        });
        toast.success("Objetivo estratégico actualizado.");
      } else {
        await createMutation.mutateAsync({
          workspaceId,
          ejeId,
          projectId: projectId === "all" ? null : projectId,
          objetivo: cleanObjetivo,
          ...(parsedOrden !== undefined && Number.isFinite(parsedOrden)
            ? { orden: Math.max(0, Math.trunc(parsedOrden)) }
            : {}),
        });
        toast.success("Objetivo estratégico creado.");
      }
      setDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el objetivo estratégico.",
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

  const handleToggleArchive = async (item: ObjetivoMinisterial) => {
    try {
      await updateMutation.mutateAsync({
        id: item.id,
        archivado: !item.archivadoEn,
      });
      toast.success(
        item.archivadoEn
          ? "Objetivo estratégico reactivado."
          : "Objetivo estratégico desactivado.",
      );
    } catch {
      toast.error("No se pudo cambiar el estado del objetivo.");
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
        Crear objetivo estratégico
      </Button>
    </div>
  ) : null;

  return (
    <>
      <SettingsPage
        title="Objetivos estratégicos"
        description={
          workspace?.name
            ? `Objetivos vinculados a cada eje de acción en ${workspace.name}.`
            : "Objetivos vinculados a cada eje de acción del espacio."
        }
        actions={actions}
      >
        <SettingsSection
          title="Catálogo de objetivos estratégicos"
          description="Cada objetivo pertenece a un eje de acción y puede asociarse a órdenes y tareas."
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
                No se pudieron cargar los objetivos estratégicos.
              </p>
            ) : objetivos.length === 0 ? (
              <SettingsEmpty
                icon={<Target />}
                title="Todavía no hay objetivos estratégicos"
                description={
                  ejes.length === 0
                    ? "Crea primero un eje de acción o importa objetivos desde CSV (creará los ejes automáticamente)."
                    : "Crea objetivos vinculados a tus ejes de acción o impórtalos desde CSV."
                }
                action={actions}
              />
            ) : (
              <div className="divide-y divide-border/70">
                {objetivos.map((item) => {
                  const activeIndex = activos.findIndex(
                    (a) => a.id === item.id,
                  );
                  const isArchived = Boolean(item.archivadoEn);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-flex items-center rounded px-1.5 py-0.5 font-medium text-[11px] text-white"
                            style={{
                              backgroundColor: item.ejeColor || "#475569",
                            }}
                          >
                            {item.ejeAccion}
                          </span>
                          {item.projectId ? (
                            <span className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                              {projectMap.get(item.projectId) ?? "Proyecto"}
                            </span>
                          ) : null}
                          {isArchived ? (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                              Inactivo
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm font-medium text-foreground">
                          {item.objetivo}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Orden #{item.orden}
                        </p>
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
                                aria-label={`Subir ${item.objetivo}`}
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
                                aria-label={`Bajar ${item.objetivo}`}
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
                            aria-label={`Editar ${item.objetivo}`}
                            onClick={() => openDialog(item)}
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
                                ? `Reactivar ${item.objetivo}`
                                : `Desactivar ${item.objetivo}`
                            }
                            onClick={() => void handleToggleArchive(item)}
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
              {editing
                ? "Editar objetivo estratégico"
                : "Crear objetivo estratégico"}
            </DialogTitle>
            <DialogDescription>
              Asocia el objetivo a un eje de acción del espacio de trabajo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <span className="block font-medium text-xs text-foreground">
                Eje de acción
              </span>
              <Select
                value={ejeId}
                onValueChange={(value) => setEjeId(value ?? "")}
              >
                <SelectTrigger
                  aria-label="Eje de acción del objetivo"
                  className="min-h-11 xl:min-h-9 w-full"
                >
                  <SelectValue placeholder="Selecciona un eje...">
                    {ejes.find((e) => e.id === ejeId)?.nombre ??
                      "Selecciona un eje..."}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ejes.map((eje) => (
                    <SelectItem key={eje.id} value={eje.id}>
                      {eje.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="obj-texto"
                className="block font-medium text-xs text-foreground"
              >
                Objetivo estratégico
              </label>
              <Input
                id="obj-texto"
                value={objetivo}
                onChange={(e) => setObjetivo(e.target.value)}
                placeholder="Descripción del objetivo"
                className="min-h-11 xl:min-h-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="block font-medium text-xs text-foreground">
                  Alcance de proyecto
                </span>
                <Select
                  value={projectId}
                  onValueChange={(value) => setProjectId(value ?? "all")}
                >
                  <SelectTrigger
                    aria-label="Proyecto del objetivo"
                    className="min-h-11 xl:min-h-9 w-full"
                  >
                    <SelectValue>
                      {projectId === "all"
                        ? "Todo el espacio"
                        : (projectMap.get(projectId) ?? "Proyecto")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todo el espacio</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="obj-orden"
                  className="block font-medium text-xs text-foreground"
                >
                  Orden
                </label>
                <Input
                  id="obj-orden"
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
        title="Importar objetivos estratégicos desde CSV"
        description="Si el eje indicado aún no existe en este espacio, se creará automáticamente."
        columns={[
          {
            name: "eje",
            required: true,
            description: "Nombre del eje de acción.",
          },
          {
            name: "objetivo",
            required: true,
            description: "Texto del objetivo estratégico.",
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
