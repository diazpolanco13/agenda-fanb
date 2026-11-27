import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Upload,
  UploadIcon,
} from "lucide-react";
import {
  type ChangeEvent,
  type DragEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  buildInitialColumnMapping,
  type ColumnMapping,
  EMPTY_COLUMN_MAPPING,
  IMPORT_FIELD_DEFINITIONS,
  type ImportCatalogs,
  type ImportFieldKey,
  loadSavedColumnMapping,
  type ParsedSpreadsheet,
  parseCsvSpreadsheet,
  parseXlsxSpreadsheet,
  saveColumnMapping,
  validateMappedRows,
} from "@/components/project/tasks-import-export/spreadsheet-import";
import {
  isCsvFile,
  isJsonFile,
  isSupportedTasksImportFile,
  isXlsxFile,
  parseTasksImport,
} from "@/components/project/tasks-import-export/tasks-import-file";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import useImportTasks from "@/hooks/mutations/task/use-import-tasks";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import {
  useGrandesUnidades,
  useObjetivosMinisteriales,
} from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import useGetLabelsByWorkspace from "@/hooks/queries/label/use-get-labels-by-workspace";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";

const EXAMPLE_FORMAT = `{
  "tasks": [
    {
      "title": "Título de la tarea",
      "description": "Descripción opcional",
      "status": "to-do",
      "priority": "low",
      "dueDate": "2026-12-31T12:00:00.000Z"
    }
  ]
}`;

type ImportTasksDialogProps = {
  projectId: string;
  workspaceId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type BackendRowError = {
  index: number;
  title: string;
  error: string;
};

export function ImportTasksDialog({
  projectId,
  workspaceId: explicitWorkspaceId,
  open,
  onOpenChange,
}: ImportTasksDialogProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { mutateAsync: importTasks, isPending } = useImportTasks();
  const { data: activeWorkspace } = useActiveWorkspace();
  const workspaceId = explicitWorkspaceId || activeWorkspace?.id || "";

  const { canCreateLabels } = useWorkspacePermission();
  const canCreateNewLabels = canCreateLabels();

  const { data: columns = [] } = useGetColumns(open ? projectId : "");
  const { data: workspaceLabels = [] } = useGetLabelsByWorkspace(
    open ? workspaceId : "",
  );
  const { data: projectMembers = [] } = useGetProjectMembers({
    workspaceId: open ? workspaceId : "",
    projectId: open ? projectId : "",
  });
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(
    open ? workspaceId : "",
  );
  const { data: grandesUnidadesData } = useGrandesUnidades(
    open ? workspaceId : undefined,
  );
  const { data: objetivosData } = useObjetivosMinisteriales(
    open ? workspaceId : undefined,
    open ? projectId : undefined,
  );

  const [fileName, setFileName] = useState("");
  const [rawXlsxBuffer, setRawXlsxBuffer] = useState<ArrayBuffer | null>(null);
  const [spreadsheet, setSpreadsheet] = useState<ParsedSpreadsheet | null>(
    null,
  );
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_COLUMN_MAPPING);
  const [createMissingLabels, setCreateMissingLabels] = useState(false);
  const [onlyErrorsFilter, setOnlyErrorsFilter] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [backendErrors, setBackendErrors] = useState<BackendRowError[]>([]);

  const catalogs = useMemo<ImportCatalogs>(() => {
    const workspaceMemberByUserId = new Map(
      (workspaceUsers?.members ?? []).map((member) => {
        const user = member.user as
          | (typeof member.user & { cedula?: string | null })
          | undefined;
        return [
          member.userId,
          {
            id: member.userId,
            name: user?.name ?? "",
            email: user?.email ?? null,
            cedula: user?.cedula ?? null,
          },
        ] as const;
      }),
    );

    const members =
      projectMembers.length > 0
        ? projectMembers.map((member) => {
            const meta = member as typeof member & { cedula?: string | null };
            const wsInfo = workspaceMemberByUserId.get(member.id);
            return {
              id: member.id,
              name: member.name || wsInfo?.name || "",
              email: member.email || wsInfo?.email || null,
              cedula: meta.cedula ?? wsInfo?.cedula ?? null,
            };
          })
        : Array.from(workspaceMemberByUserId.values());

    return {
      columns: columns.map((col) => ({
        id: col.id,
        slug: col.slug,
        name: col.name,
        isFinal: col.isFinal,
      })),
      labels: workspaceLabels.map((label) => ({
        id: label.id,
        name: label.name,
        color: label.color,
        taskId: label.taskId,
      })),
      members,
      unidades: grandesUnidadesData?.unidades ?? [],
      ejes: objetivosData?.ejes ?? grandesUnidadesData?.ejes ?? [],
      objetivos: objetivosData?.objetivos ?? [],
    };
  }, [
    columns,
    workspaceLabels,
    projectMembers,
    workspaceUsers?.members,
    grandesUnidadesData,
    objetivosData,
  ]);

  const validation = useMemo(() => {
    if (!spreadsheet) return null;
    return validateMappedRows({
      rows: spreadsheet.rows,
      mapping,
      catalogs,
      createMissingLabels: createMissingLabels && canCreateNewLabels,
    });
  }, [spreadsheet, mapping, catalogs, createMissingLabels, canCreateNewLabels]);

  const resetSpreadsheetState = () => {
    setFileName("");
    setRawXlsxBuffer(null);
    setSpreadsheet(null);
    setMapping(EMPTY_COLUMN_MAPPING);
    setCreateMissingLabels(false);
    setOnlyErrorsFilter(false);
    setParseError(null);
    setBackendErrors([]);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      resetSpreadsheetState();
    }
  };

  const importJsonFile = async (file: File) => {
    try {
      const tasks = parseTasksImport(await file.text());

      if (!tasks) {
        toast.error(t("settings:tasksImportExport.invalidFormat"));
        return;
      }

      toast.loading(t("settings:tasksImportExport.importing"));

      const result = await importTasks({ projectId, tasks });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["project", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["tasks", projectId] }),
      ]);

      handleOpenChange(false);
      toast.dismiss();
      toast.success(
        t("settings:tasksImportExport.importSuccess", {
          count: result.results.successful,
        }),
        { icon: UploadIcon },
      );

      if (result.results.failed > 0) {
        toast.error(
          t("settings:tasksImportExport.importPartialError", {
            count: result.results.failed,
          }),
        );
      }
    } catch (error) {
      toast.dismiss();
      toast.error(t("settings:tasksImportExport.importError"));
      console.error(error);
    }
  };

  const loadSpreadsheetFile = async (file: File) => {
    setParseError(null);
    setBackendErrors([]);
    try {
      let parsed: ParsedSpreadsheet;
      if (isXlsxFile(file)) {
        const buffer = await file.arrayBuffer();
        setRawXlsxBuffer(buffer);
        parsed = await parseXlsxSpreadsheet(buffer);
      } else {
        setRawXlsxBuffer(null);
        parsed = parseCsvSpreadsheet(await file.text());
      }

      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setParseError(
          "El archivo no contiene encabezados ni filas con datos para importar.",
        );
        return;
      }

      const saved = loadSavedColumnMapping(projectId);
      const initialMapping = buildInitialColumnMapping(parsed.headers, saved);
      setFileName(file.name);
      setSpreadsheet(parsed);
      setMapping(initialMapping);
      setOnlyErrorsFilter(false);
    } catch (error) {
      setParseError(
        error instanceof Error
          ? error.message
          : "No se pudo leer el archivo seleccionado.",
      );
    }
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!rawXlsxBuffer || !sheetName) return;
    setParseError(null);
    setBackendErrors([]);
    try {
      const parsed = await parseXlsxSpreadsheet(rawXlsxBuffer, sheetName);
      const saved = loadSavedColumnMapping(projectId);
      setSpreadsheet(parsed);
      setMapping(buildInitialColumnMapping(parsed.headers, saved));
      setOnlyErrorsFilter(false);
    } catch (error) {
      setParseError(
        error instanceof Error
          ? error.message
          : "No se pudo leer la hoja seleccionada.",
      );
    }
  };

  const handleFieldMappingChange = (field: ImportFieldKey, header: string) => {
    setMapping((prev) => {
      const next = { ...prev, [field]: header };
      saveColumnMapping(projectId, next);
      return next;
    });
    setBackendErrors([]);
  };

  const handleFile = (file: File) => {
    if (!isSupportedTasksImportFile(file)) {
      toast.error(t("settings:tasksImportExport.notJsonFile"));
      return;
    }
    if (isJsonFile(file)) {
      void importJsonFile(file);
      return;
    }
    if (isCsvFile(file) || isXlsxFile(file)) {
      void loadSpreadsheetFile(file);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) handleFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];

    if (!file) {
      toast.error(t("settings:tasksImportExport.noFileDropped"));
      return;
    }

    handleFile(file);
  };

  const handleConfirmSpreadsheetImport = async () => {
    if (!validation || validation.validTasks.length === 0 || isPending) return;

    saveColumnMapping(projectId, mapping);
    setBackendErrors([]);

    try {
      const result = await importTasks({
        projectId,
        tasks: validation.validTasks,
        createMissingLabels: createMissingLabels && canCreateNewLabels,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["project", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["tasks", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["labels", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["matriz-proyecto"] }),
      ]);

      const failedEntries: BackendRowError[] = result.results.tasks
        .map((rawEntry, index) => {
          const entry =
            rawEntry && typeof rawEntry === "object" && !Array.isArray(rawEntry)
              ? (rawEntry as Record<string, unknown>)
              : {};
          const taskObj =
            entry.task &&
            typeof entry.task === "object" &&
            !Array.isArray(entry.task)
              ? (entry.task as Record<string, unknown>)
              : {};
          return {
            index: index + 1,
            success: Boolean(entry.success),
            title:
              typeof taskObj.title === "string" && taskObj.title.trim()
                ? taskObj.title
                : `Fila ${index + 1}`,
            error:
              typeof entry.error === "string" && entry.error.trim()
                ? entry.error
                : "Error al importar la fila",
          };
        })
        .filter((entry) => !entry.success);

      if (result.results.successful > 0) {
        toast.success(
          t("settings:tasksImportExport.importSuccess", {
            count: result.results.successful,
          }),
          { icon: UploadIcon },
        );
      }

      if (failedEntries.length > 0) {
        setBackendErrors(failedEntries);
        toast.error(
          t("settings:tasksImportExport.importPartialError", {
            count: failedEntries.length,
          }),
        );
        return;
      }

      handleOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:tasksImportExport.importError"),
      );
    }
  };

  const visiblePreviewRows = useMemo(() => {
    if (!validation) return [];
    const list = onlyErrorsFilter
      ? validation.validatedRows.filter((row) => row.errors.length > 0)
      : validation.validatedRows;
    return list.slice(0, 100);
  }, [validation, onlyErrorsFilter]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogPopup
        className={cn(
          "max-h-[90dvh] flex flex-col overflow-hidden",
          spreadsheet ? "max-w-5xl" : "max-w-lg",
        )}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet
              className="size-4 text-primary"
              aria-hidden="true"
            />
            {t("settings:tasksImportExport.dialogTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("settings:tasksImportExport.dialogDescription")}
          </DialogDescription>
        </DialogHeader>

        <DialogPanel className="min-h-0 flex-1 space-y-4 overflow-y-auto">
          {!spreadsheet ? (
            <>
              <div
                className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border bg-muted/30 px-6 py-8 text-center transition-colors hover:border-ring"
                onDrop={handleDrop}
                onDragOver={(event) => event.preventDefault()}
              >
                <Upload
                  aria-hidden="true"
                  className="size-6 text-muted-foreground"
                />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    {t("settings:tasksImportExport.dropHint")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Formatos compatibles: Excel (.xlsx), CSV (.csv) y JSON
                    (.json).
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isPending}
                >
                  {isPending ? <Loader2 className="animate-spin" /> : null}
                  {t("settings:tasksImportExport.selectFile")}
                </Button>
                <input
                  ref={fileInputRef}
                  data-testid="import-tasks-file-input"
                  type="file"
                  accept=".xlsx,.csv,.json,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {parseError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive-foreground"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{parseError}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  {t("settings:tasksImportExport.expectedFormat")}
                </p>
                <pre className="max-h-32 overflow-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs">
                  {EXAMPLE_FORMAT}
                </pre>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              {/* Barra del archivo cargado */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <FileSpreadsheet className="size-4 text-primary" />
                  <span className="font-medium text-foreground">
                    {fileName}
                  </span>
                  <Badge variant="secondary" size="sm">
                    {spreadsheet.rows.length}{" "}
                    {spreadsheet.rows.length === 1 ? "fila" : "filas"}
                  </Badge>
                  <Badge variant="outline" size="sm">
                    {spreadsheet.headers.length} columnas
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {spreadsheet.fileType === "xlsx" &&
                  spreadsheet.sheetNames.length > 1 ? (
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span>Hoja:</span>
                      <select
                        aria-label="Hoja de cálculo"
                        value={spreadsheet.activeSheet}
                        onChange={(e) => void handleSheetChange(e.target.value)}
                        className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                      >
                        {spreadsheet.sheetNames.map((sheet) => (
                          <option key={sheet} value={sheet}>
                            {sheet}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={resetSpreadsheetState}
                  >
                    <RotateCcw className="size-3.5" />
                    Cambiar archivo
                  </Button>
                </div>
              </div>

              {/* Mapeo configurable de columnas */}
              <section
                aria-label="Mapeo de columnas"
                className="space-y-3 rounded-lg border border-border bg-card p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-foreground">
                      Mapeo de columnas
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Asigna las columnas del archivo a los campos de AGENDA. El
                      mapeo se recuerda automáticamente para este proyecto.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-1.5 text-xs text-foreground">
                    <input
                      id="import-create-missing-labels"
                      type="checkbox"
                      checked={createMissingLabels && canCreateNewLabels}
                      disabled={!canCreateNewLabels}
                      onChange={(e) => setCreateMissingLabels(e.target.checked)}
                      className="size-4 rounded border-border"
                    />
                    <span>Crear etiquetas nuevas</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {IMPORT_FIELD_DEFINITIONS.map((field) => (
                    <div key={field.key} className="space-y-1">
                      <label
                        htmlFor={`import-map-${field.key}`}
                        className="flex items-center gap-1 text-xs font-medium text-foreground"
                      >
                        <span>{field.label}</span>
                        {field.required ? (
                          <span className="text-destructive">*</span>
                        ) : null}
                      </label>
                      <select
                        id={`import-map-${field.key}`}
                        aria-label={`Columna para ${field.label}`}
                        value={mapping[field.key]}
                        onChange={(e) =>
                          handleFieldMappingChange(field.key, e.target.value)
                        }
                        className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="">— No importar —</option>
                        {spreadsheet.headers.map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-muted-foreground">
                        {field.hint}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Resumen y vista previa con validación por fila */}
              {validation ? (
                <section
                  aria-label="Vista previa y validación"
                  className="space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-medium text-foreground">
                        Vista previa y validación
                      </h3>
                      <Badge
                        variant="secondary"
                        className="gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="size-3" />
                        {validation.validCount} válidas
                      </Badge>
                      {validation.errorCount > 0 ? (
                        <Badge
                          variant="secondary"
                          className="gap-1 bg-destructive/15 text-destructive-foreground"
                        >
                          <AlertCircle className="size-3" />
                          {validation.errorCount} con errores
                        </Badge>
                      ) : null}
                    </div>

                    {validation.errorCount > 0 ? (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="xs"
                          variant={onlyErrorsFilter ? "outline" : "secondary"}
                          onClick={() => setOnlyErrorsFilter(false)}
                        >
                          Todas ({validation.validatedRows.length})
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant={onlyErrorsFilter ? "secondary" : "outline"}
                          onClick={() => setOnlyErrorsFilter(true)}
                        >
                          Solo errores ({validation.errorCount})
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {!mapping.title ? (
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
                    >
                      <AlertCircle className="size-4 shrink-0" />
                      <span>
                        Selecciona una columna para <strong>Título</strong> para
                        habilitar la importación.
                      </span>
                    </div>
                  ) : null}

                  {validation.missingLabelsToCreate.length > 0 ? (
                    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                      Se crearán{" "}
                      <strong className="text-foreground">
                        {validation.missingLabelsToCreate.length}
                      </strong>{" "}
                      etiquetas nuevas en el espacio:{" "}
                      <span className="font-medium text-foreground">
                        {validation.missingLabelsToCreate.join(", ")}
                      </span>
                      .
                    </div>
                  ) : null}

                  {backendErrors.length > 0 ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive-foreground"
                    >
                      <p className="font-medium">
                        El servidor rechazó {backendErrors.length}{" "}
                        {backendErrors.length === 1 ? "fila" : "filas"}:
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                        {backendErrors.map((err) => (
                          <li key={`${err.index}-${err.title}`}>
                            <strong>{err.title}:</strong> {err.error}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="max-h-72 overflow-auto rounded-lg border border-border">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-border bg-muted/90 backdrop-blur">
                        <tr>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Fila
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Validación
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Título
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Estado
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Prioridad
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Vencimiento
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Responsable
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Etiquetas
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Unidades
                          </th>
                          <th className="px-2.5 py-2 font-medium text-muted-foreground">
                            Eje / Objetivo
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {visiblePreviewRows.map((row) => {
                          const hasError = row.errors.length > 0;
                          return (
                            <tr
                              key={row.rowNumber}
                              className={cn(
                                "align-top",
                                hasError && "bg-destructive/5",
                              )}
                            >
                              <td className="px-2.5 py-2 font-mono text-muted-foreground">
                                {row.rowNumber}
                              </td>
                              <td className="min-w-44 px-2.5 py-2">
                                {hasError ? (
                                  <div className="space-y-1">
                                    <Badge
                                      variant="secondary"
                                      size="sm"
                                      className="bg-destructive/15 text-destructive-foreground"
                                    >
                                      Error
                                    </Badge>
                                    <ul className="space-y-0.5 text-[11px] text-destructive-foreground">
                                      {row.errors.map((err) => (
                                        <li key={err}>{err}</li>
                                      ))}
                                    </ul>
                                  </div>
                                ) : (
                                  <Badge
                                    variant="secondary"
                                    size="sm"
                                    className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  >
                                    Válida
                                  </Badge>
                                )}
                              </td>
                              <td className="max-w-52 px-2.5 py-2 font-medium text-foreground">
                                <span className="line-clamp-2">
                                  {row.rawValues.title || "—"}
                                </span>
                                {row.rawValues.description ? (
                                  <span className="mt-0.5 block line-clamp-1 text-[11px] font-normal text-muted-foreground">
                                    {row.rawValues.description}
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-2.5 py-2 text-muted-foreground">
                                {row.rawValues.status || "Por defecto"}
                              </td>
                              <td className="px-2.5 py-2 text-muted-foreground">
                                {row.rawValues.priority || "Sin prioridad"}
                              </td>
                              <td className="px-2.5 py-2 font-mono text-muted-foreground">
                                {row.rawValues.dueDate || "—"}
                              </td>
                              <td className="max-w-36 truncate px-2.5 py-2 text-muted-foreground">
                                {row.rawValues.assignee || "—"}
                              </td>
                              <td className="max-w-36 px-2.5 py-2 text-muted-foreground">
                                <span>{row.rawValues.labels || "—"}</span>
                                {row.newLabels.length > 0 ? (
                                  <span className="mt-0.5 block text-[10px] text-primary">
                                    Nuevas: {row.newLabels.join(", ")}
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-2.5 py-2 font-mono text-muted-foreground">
                                {row.rawValues.units || "—"}
                              </td>
                              <td className="max-w-44 px-2.5 py-2 text-muted-foreground">
                                {row.rawValues.eje || row.rawValues.objetivo ? (
                                  <div className="space-y-0.5">
                                    {row.rawValues.eje ? (
                                      <div className="truncate font-medium text-foreground/85">
                                        {row.rawValues.eje}
                                      </div>
                                    ) : null}
                                    {row.rawValues.objetivo ? (
                                      <div className="line-clamp-2 text-[11px]">
                                        {row.rawValues.objetivo}
                                      </div>
                                    ) : null}
                                  </div>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {validation.validatedRows.length > 100 ? (
                    <p className="text-[11px] text-muted-foreground">
                      Mostrando las primeras 100 filas de{" "}
                      {validation.validatedRows.length}. Todas las filas válidas
                      se incluirán al importar.
                    </p>
                  ) : null}
                </section>
              ) : null}
            </div>
          )}
        </DialogPanel>

        <DialogFooter className="flex items-center justify-between gap-2">
          <DialogClose render={<Button type="button" variant="outline" />}>
            {t("common:actions.cancel")}
          </DialogClose>
          {spreadsheet && validation ? (
            <Button
              type="button"
              disabled={
                isPending || !mapping.title || validation.validCount === 0
              }
              loading={isPending}
              onClick={() => void handleConfirmSpreadsheetImport()}
            >
              <Upload className="size-3.5" />
              {validation.errorCount > 0 && validation.validCount > 0
                ? `Importar ${validation.validCount} tareas válidas`
                : `Importar ${validation.validCount} ${
                    validation.validCount === 1 ? "tarea" : "tareas"
                  }`}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
