import { FolderInput } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import icons from "@/constants/project-icons";
import { useMoveTask } from "@/hooks/mutations/task/use-move-task";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import { getColumnIcon } from "@/lib/column";
import { getStatusDisplayLabel } from "@/lib/i18n/domain";
import type Task from "@/types/task";

type MoveTaskDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: Pick<Task, "id" | "title" | "status" | "projectId">;
  workspaceId: string;
  onMoved?: (result: { destinationProjectId: string; taskId: string }) => void;
};

function normalizeName(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

export function MoveTaskDialog({
  open,
  onOpenChange,
  task,
  workspaceId,
  onMoved,
}: MoveTaskDialogProps) {
  const { t } = useTranslation();
  const { data: projects = [] } = useGetProjects({ workspaceId });
  const { data: sourceColumns = [] } = useGetColumns(
    open ? task.projectId : "",
  );
  const destinations = useMemo(
    () =>
      projects.filter(
        (project) => project.id !== task.projectId && !project.archivedAt,
      ),
    [projects, task.projectId],
  );

  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const { mutateAsync: moveTask, isPending } = useMoveTask();

  const resolvedProjectId = useMemo(() => {
    if (destinations.some((p) => p.id === selectedProjectId)) {
      return selectedProjectId;
    }
    return destinations[0]?.id ?? "";
  }, [destinations, selectedProjectId]);

  const {
    data: destinationColumns = [],
    isLoading: isLoadingColumns,
    isError: isColumnsError,
  } = useGetColumns(open ? resolvedProjectId : "");

  const sourceColumnName = useMemo(
    () =>
      sourceColumns.find((col) => col.slug === task.status)?.name ?? undefined,
    [sourceColumns, task.status],
  );

  const defaultDestinationColumn = useMemo(() => {
    if (destinationColumns.length === 0) return undefined;
    const bySlug = destinationColumns.find((col) => col.slug === task.status);
    if (bySlug) return bySlug;
    if (sourceColumnName) {
      const normalized = normalizeName(sourceColumnName);
      const byName = destinationColumns.find(
        (col) => normalizeName(col.name) === normalized,
      );
      if (byName) return byName;
    }
    return destinationColumns[0];
  }, [destinationColumns, task.status, sourceColumnName]);

  useEffect(() => {
    if (!open) {
      setSelectedProjectId("");
      setSelectedStatus("");
    }
  }, [open]);

  const resolvedStatus = useMemo(() => {
    if (destinationColumns.some((col) => col.slug === selectedStatus)) {
      return selectedStatus;
    }
    return defaultDestinationColumn?.slug ?? "";
  }, [destinationColumns, selectedStatus, defaultDestinationColumn]);

  const selectedProject = destinations.find((p) => p.id === resolvedProjectId);
  const selectedColumn = destinationColumns.find(
    (col) => col.slug === resolvedStatus,
  );

  const handleConfirm = async () => {
    if (!resolvedProjectId || !resolvedStatus || isPending) return;
    try {
      const result = await moveTask({
        taskId: task.id,
        destinationProjectId: resolvedProjectId,
        destinationStatus: resolvedStatus,
      });
      onOpenChange(false);
      onMoved?.({
        destinationProjectId: result.destinationProjectId,
        taskId: task.id,
      });
    } catch {
      // El toast de error ya lo muestra useMoveTask
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderInput className="size-4 text-primary" aria-hidden="true" />
            {t("tasks:move.menuAction")}
          </DialogTitle>
          <DialogDescription>
            {t("tasks:move.dialogDescription")}
          </DialogDescription>
        </DialogHeader>

        {destinations.length === 0 ? (
          <p className="rounded-lg border border-border bg-muted/30 px-3 py-4 text-sm text-muted-foreground">
            {t("tasks:move.noDestinations")}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{task.title}</span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="move-task-destination-project">
                {t("tasks:move.projectLabel")}
              </Label>
              <Select
                value={resolvedProjectId}
                onValueChange={(value) => {
                  if (value) {
                    setSelectedProjectId(value);
                    setSelectedStatus("");
                  }
                }}
              >
                <SelectTrigger
                  id="move-task-destination-project"
                  aria-label={t("tasks:move.projectLabel")}
                  className="min-h-10 w-full"
                >
                  <SelectValue placeholder={t("tasks:move.projectPlaceholder")}>
                    {selectedProject ? (
                      <span className="flex items-center gap-2 truncate">
                        <span className="truncate">{selectedProject.name}</span>
                        <Badge
                          variant="secondary"
                          size="sm"
                          className="shrink-0 font-mono text-[10px] uppercase"
                        >
                          {selectedProject.slug}
                        </Badge>
                      </span>
                    ) : (
                      t("tasks:move.projectPlaceholder")
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {destinations.map((project) => {
                    const ProjectIcon =
                      icons[project.icon as keyof typeof icons] || icons.Layout;
                    return (
                      <SelectItem key={project.id} value={project.id}>
                        <span className="flex items-center gap-2">
                          <ProjectIcon className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{project.name}</span>
                          <span className="ml-auto font-mono text-[10px] text-muted-foreground uppercase">
                            {project.slug}
                          </span>
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="move-task-destination-status">
                {t("tasks:move.statusLabel")}
              </Label>
              {isLoadingColumns ? (
                <p className="text-xs text-muted-foreground">
                  {t("common:empty.loading")}
                </p>
              ) : isColumnsError ? (
                <p className="text-xs text-destructive-foreground">
                  {t("tasks:move.error")}
                </p>
              ) : (
                <Select
                  value={resolvedStatus}
                  onValueChange={(value) => {
                    if (value) setSelectedStatus(value);
                  }}
                >
                  <SelectTrigger
                    id="move-task-destination-status"
                    aria-label={t("tasks:move.statusLabel")}
                    className="min-h-10 w-full"
                  >
                    <SelectValue>
                      {selectedColumn ? (
                        <span className="flex items-center gap-2 truncate">
                          {getColumnIcon(
                            selectedColumn.slug,
                            selectedColumn.isFinal,
                            selectedColumn.icon,
                          )}
                          <span className="truncate">
                            {getStatusDisplayLabel(
                              selectedColumn.slug,
                              selectedColumn.name,
                            )}
                          </span>
                        </span>
                      ) : (
                        t("tasks:move.statusLabel")
                      )}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {destinationColumns.map((column) => (
                      <SelectItem key={column.id} value={column.slug}>
                        <span className="flex items-center gap-2">
                          {getColumnIcon(
                            column.slug,
                            column.isFinal,
                            column.icon,
                          )}
                          <span>
                            {getStatusDisplayLabel(column.slug, column.name)}
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {defaultDestinationColumn ? (
                <p className="text-xs text-muted-foreground">
                  {defaultDestinationColumn.slug === task.status
                    ? t("tasks:move.statusHintKeep")
                    : t("tasks:move.statusHintAdjust")}
                </p>
              ) : null}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={
              destinations.length === 0 ||
              !resolvedProjectId ||
              !resolvedStatus ||
              isPending ||
              isLoadingColumns
            }
            loading={isPending}
            onClick={() => void handleConfirm()}
          >
            {t("tasks:move.action")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default MoveTaskDialog;
