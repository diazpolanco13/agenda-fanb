import type { TaskToImport } from "@/fetchers/task/import-tasks";

export function parseTasksImport(content: string): TaskToImport[] | null {
  const data: unknown = JSON.parse(content);
  if (typeof data !== "object" || data === null || !("tasks" in data)) {
    return null;
  }

  return Array.isArray(data.tasks) ? (data.tasks as TaskToImport[]) : null;
}

export function isJsonFile(file: Pick<File, "name" | "type">) {
  return (
    file.type === "application/json" ||
    file.name.toLowerCase().endsWith(".json")
  );
}

export function isCsvFile(file: Pick<File, "name" | "type">) {
  return (
    file.type === "text/csv" ||
    file.type === "application/vnd.ms-excel" ||
    file.name.toLowerCase().endsWith(".csv")
  );
}

export function isXlsxFile(file: Pick<File, "name" | "type">) {
  return (
    file.type ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    file.name.toLowerCase().endsWith(".xlsx")
  );
}

export function isSupportedTasksImportFile(file: Pick<File, "name" | "type">) {
  return isJsonFile(file) || isCsvFile(file) || isXlsxFile(file);
}
