import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import { OptionMenu } from "@/components/common/option-menu/option-menu";
import { UnidadChips } from "@/components/grandes-unidades/unidad-chips";
import { DueDateText } from "@/components/my-work/due-date-text";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import { ResponsableTarjeta } from "@/components/responsables/responsable-tarjeta";
import {
  getTaskResponsableDisplay,
  isResponsableAssigned,
  isResponsableExterno,
} from "@/components/responsables/responsable-utils";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { SigefanbPersonSearch } from "@/components/sigefanb/sigefanb-person-search";
import TaskDueDatePicker from "@/components/task/task-due-date-picker";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { upsertPersonaSigefanb } from "@/fetchers/personas";
import type { SigefanbPersonalItem } from "@/fetchers/sigefanb";
import type {
  AssignedTask,
  ProjectColumnSummary,
} from "@/fetchers/task/get-assigned-tasks";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import { cn } from "@/lib/cn";
import { getColumnIcon } from "@/lib/column";
import { getPriorityLabel, getStatusDisplayLabel } from "@/lib/i18n/domain";
import { isOwnDomEvent } from "@/lib/is-own-dom-event";
import { resolveLabelColor } from "@/lib/label-color";
import { getPriorityIcon } from "@/lib/priority";
import { toast } from "@/lib/toast";
import { useMyTasksMutations } from "./use-my-tasks-mutations";

const PRIORITIES = ["urgent", "high", "medium", "low", "no-priority"] as const;

export type WorkspaceMemberOption = {
  userId: string;
  name: string;
  fotoUrl?: string | null;
  image?: string | null;
  grado?: string | null;
  cedula?: string | null;
  componente?: string | null;
  unidad?: string | null;
};

type MyTasksInlineRowProps = {
  task: AssignedTask;
  projectColumns?: ProjectColumnSummary[];
  workspaceMembers?: WorkspaceMemberOption[];
  canEdit?: boolean;
  canAssign?: boolean;
  selected: boolean;
  focused: boolean;
  onToggleSelect: (taskId: string) => void;
  onOpenDetail: (taskId: string) => void;
};

function StatusInlineTrigger({
  task,
  projectColumns,
  canEdit,
  onSelectStatus,
}: {
  task: AssignedTask;
  projectColumns?: ProjectColumnSummary[];
  canEdit: boolean;
  onSelectStatus: (col: {
    slug: string;
    name: string;
    icon: string | null;
    isFinal: boolean;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const { data: fetchedColumns = [] } = useGetColumns(
    open && !projectColumns?.length ? task.projectId : "",
  );
  const columns = projectColumns?.length ? projectColumns : fetchedColumns;

  const icon = getColumnIcon(
    task.status,
    Boolean(task.isFinal),
    task.statusIcon,
  );

  if (!canEdit) {
    return (
      <span
        className="flex size-6 shrink-0 items-center justify-center"
        title={getStatusDisplayLabel(task.status, task.statusName ?? undefined)}
      >
        {icon}
      </span>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          title={getStatusDisplayLabel(
            task.status,
            task.statusName ?? undefined,
          )}
          aria-label={`Cambiar estado (${getStatusDisplayLabel(task.status, task.statusName ?? undefined)})`}
          className="flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:size-6"
        >
          {icon}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-0" align="start">
        <OptionMenu
          label="Estado"
          placeholder="Buscar estado..."
          options={columns.map((col) => ({
            value: col.slug,
            label: getStatusDisplayLabel(col.slug, col.name),
            icon: getColumnIcon(col.slug, col.isFinal, col.icon),
            selected: col.slug === task.status,
          }))}
          onSelect={(slug) => {
            const col = columns.find((c) => c.slug === slug);
            setOpen(false);
            if (col) {
              onSelectStatus({
                slug: col.slug,
                name: col.name,
                icon: col.icon ?? null,
                isFinal: Boolean(col.isFinal),
              });
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function MyTasksInlineRow({
  task,
  projectColumns,
  workspaceMembers = [],
  canEdit = false,
  canAssign = false,
  selected,
  focused,
  onToggleSelect,
  onOpenDetail,
}: MyTasksInlineRowProps) {
  const queryClient = useQueryClient();
  const { updateStatus, updatePriority, updateDueDate, updateAssignee } =
    useMyTasksMutations();

  const [priorityOpen, setPriorityOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [assigneeTab, setAssigneeTab] = useState<"members" | "sigefanb">(
    "members",
  );
  const [provisioning, setProvisioning] = useState(false);

  const dueDateObj = useMemo(
    () => (task.dueDate ? new Date(task.dueDate) : null),
    [task.dueDate],
  );
  const startDateObj = useMemo(
    () => (task.startDate ? new Date(task.startDate) : undefined),
    [task.startDate],
  );

  const code =
    task.number == null
      ? task.projectSlug
      : `${task.projectSlug}-${task.number}`;

  const handleSigefanbSelect = async (item: SigefanbPersonalItem) => {
    if (provisioning) return;
    setProvisioning(true);
    try {
      const wsId = task.workspaceId ?? "";
      const result = await upsertPersonaSigefanb({
        ...(item.personaToken
          ? { personaToken: item.personaToken }
          : { cedula: item.cedula }),
        workspaceId: wsId,
        ...(item.telefono ? { telefono: item.telefono } : {}),
        ...(item.correo ? { correo: item.correo } : {}),
      });
      if (result.tipo === "usuario" && result.userId) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ["workspace-users", wsId],
          }),
          queryClient.invalidateQueries({
            queryKey: ["active-workspace-users", wsId],
          }),
        ]);
      }
      await updateAssignee({
        taskId: task.id,
        projectId: task.projectId,
        userId: result.userId ?? null,
        responsablePersonaId: result.persona.id,
        assigneeMeta: {
          name: result.persona.nombreCompleto,
          fotoUrl: result.persona.fotoUrl ?? null,
          cedula: result.persona.cedula,
          grado: result.persona.grado ?? item.grado,
          componente: result.persona.componente ?? item.componente,
          unidad: result.persona.unidad ?? item.unidad,
          esExterno: result.tipo === "externo" || !result.userId,
        },
      });
      setAssigneeOpen(false);
      toast.success(
        `Responsable asignado: ${result.persona.grado ? `${result.persona.grado} ` : ""}${result.persona.nombreCompleto}`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo asignar el responsable",
      );
    } finally {
      setProvisioning(false);
    }
  };

  const handleRowClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isOwnDomEvent(e)) return;
    if (e.target instanceof Element && e.target.closest("[data-row-action]")) {
      return;
    }
    onOpenDetail(task.id);
  };

  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onOpenDetail(task.id);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      data-task-id={task.id}
      data-focused={focused ? "true" : undefined}
      onClick={handleRowClick}
      onKeyDown={handleRowKeyDown}
      className={cn(
        "group flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1.5 border-border/50 border-b px-2 py-2 transition-colors sm:flex-nowrap sm:px-3",
        "cursor-pointer hover:bg-accent/45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
        selected && "bg-primary/5",
        focused && "ring-1 ring-inset ring-primary/60 bg-accent/35",
      )}
    >
      <div className="flex shrink-0 items-center" data-row-action>
        <Checkbox
          checked={selected}
          onCheckedChange={() => onToggleSelect(task.id)}
          aria-label={`Seleccionar ${task.title}`}
        />
      </div>

      {/* Inline priority */}
      {canEdit ? (
        <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              title={getPriorityLabel(task.priority)}
              aria-label={`Prioridad: ${getPriorityLabel(task.priority)}`}
              className="flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:size-6 [&_svg]:size-3.5"
            >
              {getPriorityIcon(task.priority)}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-52 p-0" align="start">
            <OptionMenu
              label="Prioridad"
              placeholder="Cambiar prioridad..."
              options={PRIORITIES.map((p) => ({
                value: p,
                label: getPriorityLabel(p),
                icon: getPriorityIcon(p),
                selected: (task.priority || "no-priority") === p,
              }))}
              onSelect={(priority) => {
                setPriorityOpen(false);
                void updatePriority({
                  taskId: task.id,
                  projectId: task.projectId,
                  priority,
                });
              }}
            />
          </PopoverContent>
        </Popover>
      ) : (
        <span className="flex size-6 shrink-0 items-center justify-center [&_svg]:size-3.5">
          {getPriorityIcon(task.priority)}
        </span>
      )}

      {/* Inline status */}
      <StatusInlineTrigger
        task={task}
        projectColumns={projectColumns}
        canEdit={canEdit}
        onSelectStatus={(col) => {
          void updateStatus({
            taskId: task.id,
            projectId: task.projectId,
            status: col.slug,
            statusName: col.name,
            statusIcon: col.icon,
            isFinal: col.isFinal,
          });
        }}
      />

      <span className="hidden w-16 shrink-0 truncate font-mono text-xs font-medium text-muted-foreground lg:inline-block">
        {code}
      </span>

      <div className="min-w-[10rem] flex-1 sm:min-w-0">
        <span
          className={cn(
            "block truncate text-sm font-medium text-foreground",
            task.isFinal && "line-through text-muted-foreground",
          )}
        >
          {task.title}
        </span>
        <span className="block truncate text-[11px] text-muted-foreground lg:hidden">
          {code} · {task.projectName}
        </span>
        {task.unidades && task.unidades.length > 0 ? (
          <UnidadChips
            unidades={task.unidades}
            max={3}
            className="mt-1 xl:hidden"
          />
        ) : null}
      </div>

      {task.unidades && task.unidades.length > 0 && (
        <UnidadChips
          unidades={task.unidades}
          max={3}
          className="hidden shrink-0 xl:flex"
        />
      )}

      {task.labels.length > 0 && (
        <div className="hidden shrink-0 items-center gap-2 xl:flex">
          {task.labels.slice(0, 2).map((label) => (
            <span
              key={label.id}
              className="inline-flex max-w-28 items-center gap-1 rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground"
            >
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: resolveLabelColor(label.color) }}
              />
              <span className="truncate">{label.name}</span>
            </span>
          ))}
        </div>
      )}

      <span className="hidden max-w-32 shrink-0 truncate text-xs text-muted-foreground xl:inline-block">
        {task.projectName}
      </span>

      {/* Inline due date */}
      <div className="flex shrink-0 items-center" data-row-action>
        {canEdit ? (
          <Popover open={dateOpen} onOpenChange={setDateOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Cambiar fecha límite"
                className="inline-flex min-h-11 min-w-11 items-center justify-end gap-1 whitespace-nowrap rounded-md px-1.5 py-1.5 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:min-h-0 xl:min-w-18 xl:py-1"
              >
                {task.dueDate ? (
                  <DueDateText dueDate={task.dueDate} />
                ) : (
                  <span className="inline-flex items-center gap-1 text-muted-foreground/70">
                    <CalendarDays className="size-3.5" />
                    <span className="hidden sm:inline">Fecha</span>
                  </span>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-65 p-0" align="end">
              <TaskDueDatePicker
                label="Fecha límite"
                clearLabel="Quitar fecha"
                dueDate={dueDateObj}
                startDate={startDateObj}
                recurrence={null}
                onRecurrenceChange={() => {}}
                onDateChange={(nextDate) => {
                  setDateOpen(false);
                  void updateDueDate({
                    taskId: task.id,
                    projectId: task.projectId,
                    dueDate: nextDate ? nextDate.toISOString() : null,
                  });
                }}
                canSetRecurrence={false}
              />
            </PopoverContent>
          </Popover>
        ) : (
          <DueDateText dueDate={task.dueDate} className="w-20 text-right" />
        )}
      </div>

      {/* Inline assignee with SIGEFANB smart search */}
      <div className="flex shrink-0 items-center" data-row-action>
        {canAssign ? (
          <Popover
            open={assigneeOpen}
            onOpenChange={(next) => {
              setAssigneeOpen(next);
              if (!next) setAssigneeTab("members");
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                title={
                  task.assigneeName
                    ? `${task.assigneeGrado ? `${task.assigneeGrado} ` : ""}${task.assigneeName}`
                    : "Asignar responsable"
                }
                aria-label="Cambiar responsable"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md p-0.5 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:min-h-0 xl:min-w-0"
              >
                <ResponsableAvatar
                  size="sm"
                  userId={task.userId}
                  personaId={task.responsablePersonaId}
                  esExterno={isResponsableExterno(task)}
                  name={task.assigneeName}
                  nombres={task.assigneeNombres}
                  apellidos={task.assigneeApellidos}
                  fotoUrl={task.assigneeFotoUrl}
                  image={task.assigneeImage}
                  cedula={task.assigneeCedula}
                  nacionalidad={task.assigneeNacionalidad}
                  grado={task.assigneeGrado}
                  categoria={task.assigneeCategoria}
                  componente={task.assigneeComponente}
                  unidad={task.assigneeUnidad}
                  cargo={task.assigneeCargo}
                  telefono={task.assigneeTelefono}
                  correo={task.assigneeCorreo}
                  assigned={isResponsableAssigned(task)}
                />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="end">
              <Tabs
                value={assigneeTab}
                onValueChange={(v) =>
                  setAssigneeTab(v as "members" | "sigefanb")
                }
                className="gap-0"
              >
                <div className="border-border/80 border-b px-2 pt-2 pb-1.5">
                  <TabsList className="w-full">
                    <TabsTrigger
                      value="members"
                      className="min-h-11 whitespace-nowrap text-xs xl:h-7 xl:min-h-0"
                    >
                      Miembros
                    </TabsTrigger>
                    <TabsTrigger
                      value="sigefanb"
                      className="min-h-11 whitespace-nowrap text-xs xl:h-7 xl:min-h-0"
                    >
                      Buscar en SIGEFANB
                    </TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent value="members">
                  <OptionMenu
                    label="Responsable"
                    placeholder="Buscar miembro..."
                    options={[
                      {
                        value: "",
                        label: "Sin asignar",
                        icon: (
                          <UserRound className="size-3.5 text-muted-foreground" />
                        ),
                        selected: !task.userId,
                      },
                      ...workspaceMembers.map((m) => ({
                        value: m.userId,
                        label: m.grado ? `${m.grado} ${m.name}` : m.name,
                        icon: (
                          <ResponsableAvatar
                            size="xs"
                            userId={m.userId}
                            name={m.name}
                            fotoUrl={m.fotoUrl}
                            image={m.image}
                            cedula={m.cedula}
                            grado={m.grado}
                            componente={m.componente}
                            unidad={m.unidad}
                          />
                        ),
                        selected: m.userId === task.userId,
                      })),
                    ]}
                    onSelect={(nextUserId) => {
                      setAssigneeOpen(false);
                      const member = workspaceMembers.find(
                        (m) => m.userId === nextUserId,
                      );
                      void updateAssignee({
                        taskId: task.id,
                        projectId: task.projectId,
                        userId: nextUserId || null,
                        assigneeMeta: member
                          ? {
                              name: member.name,
                              fotoUrl: member.fotoUrl ?? null,
                              image: member.image ?? null,
                              cedula: member.cedula ?? null,
                              grado: member.grado ?? null,
                              componente: member.componente ?? null,
                              unidad: member.unidad ?? null,
                            }
                          : {
                              name: null,
                              fotoUrl: null,
                              image: null,
                              cedula: null,
                              grado: null,
                              componente: null,
                              unidad: null,
                            },
                      });
                    }}
                  />
                </TabsContent>
                <TabsContent value="sigefanb">
                  <SigefanbPersonSearch
                    onSelect={handleSigefanbSelect}
                    disabled={provisioning}
                  />
                </TabsContent>
              </Tabs>
            </PopoverContent>
          </Popover>
        ) : isResponsableAssigned(task) ? (
          <ResponsableTarjeta
            responsable={getTaskResponsableDisplay(task)}
            triggerClassName="flex max-w-[13rem] items-center gap-1.5 rounded-md px-1 py-0.5 hover:bg-muted/60"
          >
            <PersonaFoto
              size="sm"
              userId={task.userId}
              personaId={task.responsablePersonaId}
              esExterno={isResponsableExterno(task)}
              name={task.assigneeName}
              fotoUrl={task.assigneeFotoUrl}
              image={task.assigneeImage}
              cedula={task.assigneeCedula}
            />
            <PersonaNombre
              grado={task.assigneeGrado}
              apellidos={task.assigneeApellidos}
              nombres={task.assigneeNombres}
              nombreCompleto={task.assigneeName}
              cedula={task.assigneeCedula}
              tieneCedula={Boolean(
                task.assigneeCedula ||
                task.assigneeGrado ||
                task.assigneeApellidos ||
                task.assigneeNombres ||
                task.responsablePersonaId,
              )}
              className="text-xs text-foreground/85"
            />
          </ResponsableTarjeta>
        ) : (
          <ResponsableAvatar
            size="sm"
            userId={task.userId}
            personaId={task.responsablePersonaId}
            esExterno={isResponsableExterno(task)}
            name={task.assigneeName}
            fotoUrl={task.assigneeFotoUrl}
            image={task.assigneeImage}
            cedula={task.assigneeCedula}
            grado={task.assigneeGrado}
            componente={task.assigneeComponente}
            unidad={task.assigneeUnidad}
            assigned={false}
          />
        )}
      </div>
    </div>
  );
}
