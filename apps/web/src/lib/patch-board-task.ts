import type { ProjectWithTasks } from "@/types/project";
import type Task from "@/types/task";

/** Preserve board-only metadata while applying a bounded task refresh. */
export function patchBoardTask(
  board: ProjectWithTasks,
  taskId: string,
  update?: Partial<Task>,
) {
  let patch = update;
  if (patch && "description" in patch) {
    const deferred =
      new TextEncoder().encode(patch.description ?? "").byteLength > 64 * 1024;
    patch = {
      ...patch,
      description: deferred ? null : patch.description,
      descriptionDeferred: patch.descriptionDeferred ?? deferred,
    };
  }
  const existing = [
    ...board.columns.flatMap((column) => column.tasks),
    ...board.plannedTasks,
    ...board.archivedTasks,
  ].find((task) => task.id === taskId);
  const belongs = patch != null && patch.projectId === board.id;
  const assigneeChanged =
    patch != null &&
    (("userId" in patch &&
      (patch.userId ?? null) !== (existing?.userId ?? null)) ||
      ("responsablePersonaId" in patch &&
        (patch.responsablePersonaId ?? null) !==
          (existing?.responsablePersonaId ?? null)));
  const clearedAssigneeMeta = assigneeChanged
    ? {
        userId: null,
        responsablePersonaId: null,
        assigneeId: null,
        assigneeName: null,
        assigneeImage: null,
        assigneeCedula: null,
        assigneeGrado: null,
        assigneeComponente: null,
        assigneeUnidad: null,
        assigneeEsExterno: false,
        assigneeTelefono: null,
        assigneeCorreo: null,
        assigneeCargo: null,
        assigneeCategoria: null,
        assigneeNacionalidad: null,
      }
    : undefined;
  const task =
    belongs && patch
      ? ({
          ...existing,
          ...clearedAssigneeMeta,
          ...patch,
          assigneeId:
            "userId" in patch
              ? (patch.userId ?? null)
              : assigneeChanged
                ? null
                : (existing?.assigneeId ?? null),
        } as Task)
      : undefined;
  const columns = board.columns.map((column) => ({
    ...column,
    tasks: column.tasks.filter((task) => task.id !== taskId),
  }));
  const plannedTasks = board.plannedTasks.filter((task) => task.id !== taskId);
  const archivedTasks = board.archivedTasks.filter(
    (task) => task.id !== taskId,
  );
  if (task) {
    const target =
      task.status === "planned"
        ? plannedTasks
        : task.status === "archived"
          ? archivedTasks
          : columns.find((column) => column.slug === task.status)?.tasks;
    if (!target) return null;
    target.push(task);
    target.sort((left, right) => (left.position ?? 0) - (right.position ?? 0));
  }
  return { ...board, columns, plannedTasks, archivedTasks };
}
