import readXlsxFile from "read-excel-file/universal";
import type { TaskToImport } from "@/fetchers/task/import-tasks";

export type ImportFieldKey =
  | "title"
  | "description"
  | "status"
  | "priority"
  | "dueDate"
  | "assignee"
  | "labels"
  | "units"
  | "eje"
  | "objetivo";

export type ColumnMapping = Record<ImportFieldKey, string>;

export type ImportFieldDefinition = {
  key: ImportFieldKey;
  label: string;
  required?: boolean;
  hint: string;
};

export const IMPORT_FIELD_DEFINITIONS: readonly ImportFieldDefinition[] = [
  {
    key: "title",
    label: "Título",
    required: true,
    hint: "Obligatorio. Nombre breve de la tarea.",
  },
  {
    key: "description",
    label: "Descripción",
    hint: "Detalle o notas adicionales.",
  },
  {
    key: "status",
    label: "Estado",
    hint: "Columna existente del proyecto (por defecto la primera abierta).",
  },
  {
    key: "priority",
    label: "Prioridad",
    hint: "Sin prioridad, Baja, Media, Alta o Urgente.",
  },
  {
    key: "dueDate",
    label: "Fecha de vencimiento",
    hint: "YYYY-MM-DD o DD/MM/YYYY.",
  },
  {
    key: "assignee",
    label: "Responsable",
    hint: "Cédula, correo o nombre completo de un miembro.",
  },
  {
    key: "labels",
    label: "Etiquetas",
    hint: "Separadas por coma (,).",
  },
  {
    key: "units",
    label: "Unidades responsables",
    hint: "Siglas del catálogo separadas por coma (,).",
  },
  {
    key: "eje",
    label: "Eje de acción",
    hint: "Nombre exacto del catálogo de ejes.",
  },
  {
    key: "objetivo",
    label: "Objetivo estratégico",
    hint: "Nombre exacto del catálogo de objetivos.",
  },
] as const;

export const EMPTY_COLUMN_MAPPING: ColumnMapping = {
  title: "",
  description: "",
  status: "",
  priority: "",
  dueDate: "",
  assignee: "",
  labels: "",
  units: "",
  eje: "",
  objetivo: "",
};

export type ParsedSpreadsheetRow = {
  rowNumber: number;
  cells: Record<string, string>;
};

export type ParsedSpreadsheet = {
  fileType: "csv" | "xlsx";
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  rows: ParsedSpreadsheetRow[];
};

export type ImportCatalogColumn = {
  id: string;
  slug: string;
  name: string;
  isFinal?: boolean;
};

export type ImportCatalogLabel = {
  id: string;
  name: string;
  color: string;
  taskId?: string | null;
};

export type ImportCatalogMember = {
  id: string;
  name: string;
  email?: string | null;
  cedula?: string | null;
};

export type ImportCatalogUnit = {
  id: string;
  sigla: string;
  nombre: string;
  archivadaEn?: string | null;
};

export type ImportCatalogEje = {
  id: string;
  nombre: string;
  archivadoEn?: string | null;
};

export type ImportCatalogObjetivo = {
  id: string;
  ejeId: string | null;
  ejeAccion: string;
  objetivo: string;
  archivadoEn?: string | null;
};

export type ImportCatalogs = {
  columns: readonly ImportCatalogColumn[];
  labels: readonly ImportCatalogLabel[];
  members: readonly ImportCatalogMember[];
  unidades: readonly ImportCatalogUnit[];
  ejes: readonly ImportCatalogEje[];
  objetivos: readonly ImportCatalogObjetivo[];
};

export type ValidatedImportRow = {
  rowNumber: number;
  rawValues: Record<ImportFieldKey, string>;
  payload: TaskToImport | null;
  errors: string[];
  newLabels: string[];
};

export type ValidationSummary = {
  validatedRows: ValidatedImportRow[];
  validTasks: TaskToImport[];
  validCount: number;
  errorCount: number;
  missingLabelsToCreate: string[];
};

const MAPPING_STORAGE_PREFIX = "agenda:task-import-mapping:v1:";

export function normalizeLookup(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function normalizeCedula(value: string): string {
  const cleaned = value
    .trim()
    .toUpperCase()
    .replace(/^[VEJPG]-?/, "");
  const digits = cleaned.replace(/[^0-9]/g, "");
  return digits.length >= 5 && digits.length <= 12 ? digits : "";
}

function deduplicateHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = raw.replace(/^\uFEFF/, "").trim() || `Columna ${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

function detectCsvDelimiter(firstLine: string): "," | ";" {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      if (inQuotes && firstLine[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ",") commas += 1;
      if (ch === ";") semicolons += 1;
    }
  }
  return semicolons > commas ? ";" : ",";
}

export function parseCsvSpreadsheet(content: string): ParsedSpreadsheet {
  const cleaned = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  const firstNewline = cleaned.indexOf("\n");
  const firstLine =
    firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
  const delimiter = detectCsvDelimiter(firstLine);

  const rawRows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField);
      rawRows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rawRows.push(currentRow);
  }

  const nonEmptyRows = rawRows
    .map((cells, idx) => ({ cells, rowNumber: idx + 1 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""));

  if (nonEmptyRows.length === 0) {
    return {
      fileType: "csv",
      sheetNames: ["CSV"],
      activeSheet: "CSV",
      headers: [],
      rows: [],
    };
  }

  const headerRow = nonEmptyRows[0];
  const headers = deduplicateHeaders(headerRow?.cells ?? []);

  const rows: ParsedSpreadsheetRow[] = nonEmptyRows
    .slice(1)
    .map(({ cells, rowNumber }) => {
      const record: Record<string, string> = {};
      for (let col = 0; col < headers.length; col += 1) {
        const key = headers[col];
        if (!key) continue;
        record[key] = (cells[col] ?? "").trim();
      }
      return { rowNumber, cells: record };
    });

  return {
    fileType: "csv",
    sheetNames: ["CSV"],
    activeSheet: "CSV",
    headers,
    rows,
  };
}

function formatXlsxCell(cell: unknown): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return "";
    const y = cell.getUTCFullYear();
    const m = String(cell.getUTCMonth() + 1).padStart(2, "0");
    const d = String(cell.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof cell === "boolean") return cell ? "true" : "false";
  return String(cell).trim();
}

export async function parseXlsxSpreadsheet(
  input: Blob | ArrayBuffer | ArrayBufferView,
  preferredSheet?: string,
): Promise<ParsedSpreadsheet> {
  const sheets = await readXlsxFile(input);
  const sheetNames = sheets.map((s) => s.sheet);
  const selected =
    (preferredSheet
      ? sheets.find((s) => s.sheet === preferredSheet)
      : undefined) ??
    sheets.find((s) => s.data.length > 0) ??
    sheets[0];

  if (!selected) {
    return {
      fileType: "xlsx",
      sheetNames: [],
      activeSheet: "",
      headers: [],
      rows: [],
    };
  }

  const nonEmptyRows = selected.data
    .map((row, idx) => ({
      cells: row.map(formatXlsxCell),
      rowNumber: idx + 1,
    }))
    .filter(({ cells }) => cells.some((cell) => cell !== ""));

  if (nonEmptyRows.length === 0) {
    return {
      fileType: "xlsx",
      sheetNames,
      activeSheet: selected.sheet,
      headers: [],
      rows: [],
    };
  }

  const headerRow = nonEmptyRows[0];
  const headers = deduplicateHeaders(headerRow?.cells ?? []);

  const rows: ParsedSpreadsheetRow[] = nonEmptyRows
    .slice(1)
    .map(({ cells, rowNumber }) => {
      const record: Record<string, string> = {};
      for (let col = 0; col < headers.length; col += 1) {
        const key = headers[col];
        if (!key) continue;
        record[key] = cells[col] ?? "";
      }
      return { rowNumber, cells: record };
    });

  return {
    fileType: "xlsx",
    sheetNames,
    activeSheet: selected.sheet,
    headers,
    rows,
  };
}

export function loadSavedColumnMapping(
  projectId: string,
  storage: Storage | undefined = typeof window !== "undefined"
    ? window.localStorage
    : undefined,
): Partial<ColumnMapping> {
  if (!projectId || !storage) return {};
  try {
    const raw = storage.getItem(`${MAPPING_STORAGE_PREFIX}${projectId}`);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Partial<ColumnMapping> = {};
    for (const def of IMPORT_FIELD_DEFINITIONS) {
      const value = (parsed as Record<string, unknown>)[def.key];
      if (typeof value === "string") {
        result[def.key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveColumnMapping(
  projectId: string,
  mapping: ColumnMapping,
  storage: Storage | undefined = typeof window !== "undefined"
    ? window.localStorage
    : undefined,
): void {
  if (!projectId || !storage) return;
  try {
    storage.setItem(
      `${MAPPING_STORAGE_PREFIX}${projectId}`,
      JSON.stringify(mapping),
    );
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

// Coincidencia genérica únicamente con los nombres canónicos de los campos
// de AGENDA (es/en), sin nombres propios de hojas externas.
const GENERIC_FIELD_SYNONYMS: Record<ImportFieldKey, readonly string[]> = {
  title: ["titulo", "title"],
  description: ["descripcion", "description"],
  status: ["estado", "status", "columna"],
  priority: ["prioridad", "priority"],
  dueDate: [
    "fecha de vencimiento",
    "vencimiento",
    "fecha limite",
    "due date",
    "duedate",
  ],
  assignee: ["responsable", "asignado", "assignee"],
  labels: ["etiquetas", "labels", "tags"],
  units: ["unidades", "unidades responsables", "grandes unidades", "units"],
  eje: ["eje", "eje de accion"],
  objetivo: ["objetivo", "objetivo estrategico"],
};

export function buildInitialColumnMapping(
  headers: readonly string[],
  saved?: Partial<ColumnMapping>,
): ColumnMapping {
  const headerSet = new Set(headers);
  const normalizedToHeader = new Map<string, string>();
  for (const header of headers) {
    const key = normalizeLookup(header);
    if (key && !normalizedToHeader.has(key)) {
      normalizedToHeader.set(key, header);
    }
  }

  const next: ColumnMapping = { ...EMPTY_COLUMN_MAPPING };
  const usedHeaders = new Set<string>();

  for (const def of IMPORT_FIELD_DEFINITIONS) {
    const candidate = saved?.[def.key];
    if (candidate && headerSet.has(candidate)) {
      next[def.key] = candidate;
      usedHeaders.add(candidate);
    }
  }

  for (const def of IMPORT_FIELD_DEFINITIONS) {
    if (next[def.key]) continue;
    for (const alias of GENERIC_FIELD_SYNONYMS[def.key]) {
      const match = normalizedToHeader.get(alias);
      if (match && !usedHeaders.has(match)) {
        next[def.key] = match;
        usedHeaders.add(match);
        break;
      }
    }
  }

  return next;
}

function buildValidUtcNoonIso(
  year: number,
  month: number,
  day: number,
): string | null {
  if (
    year < 1900 ||
    year > 2200 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString();
}

export function parseFlexibleDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isoDateMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (isoDateMatch) {
    return buildValidUtcNoonIso(
      Number(isoDateMatch[1]),
      Number(isoDateMatch[2]),
      Number(isoDateMatch[3]),
    );
  }

  const latamDateMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (latamDateMatch) {
    return buildValidUtcNoonIso(
      Number(latamDateMatch[3]),
      Number(latamDateMatch[2]),
      Number(latamDateMatch[1]),
    );
  }

  const isoTimestampMatch =
    /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.exec(
      trimmed,
    );
  if (isoTimestampMatch) {
    const validDay = buildValidUtcNoonIso(
      Number(isoTimestampMatch[1]),
      Number(isoTimestampMatch[2]),
      Number(isoTimestampMatch[3]),
    );
    if (!validDay) return null;
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  return null;
}

const PRIORITY_LOOKUP: Record<string, string> = {
  "sin prioridad": "no-priority",
  ninguna: "no-priority",
  "no-priority": "no-priority",
  "no priority": "no-priority",
  none: "no-priority",
  baja: "low",
  low: "low",
  media: "medium",
  normal: "medium",
  medium: "medium",
  alta: "high",
  high: "high",
  urgente: "urgent",
  critica: "urgent",
  urgent: "urgent",
};

export function normalizePriority(
  raw: string,
): { value: string } | { error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: "no-priority" };
  const mapped = PRIORITY_LOOKUP[normalizeLookup(trimmed)];
  if (!mapped) {
    return {
      error: `Prioridad no válida: "${trimmed}" (usa Sin prioridad, Baja, Media, Alta o Urgente).`,
    };
  }
  return { value: mapped };
}

function splitList(raw: string, separators = /[,;]+/): string[] {
  return raw
    .split(separators)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function validateMappedRows({
  rows,
  mapping,
  catalogs,
  createMissingLabels,
}: {
  rows: readonly ParsedSpreadsheetRow[];
  mapping: ColumnMapping;
  catalogs: ImportCatalogs;
  createMissingLabels: boolean;
}): ValidationSummary {
  const defaultColumn =
    catalogs.columns.find((col) => !col.isFinal) ?? catalogs.columns[0];
  const defaultStatusSlug = defaultColumn?.slug ?? "to-do";

  const columnBySlug = new Map(
    catalogs.columns.map((col) => [normalizeLookup(col.slug), col]),
  );
  const columnsByName = new Map<string, ImportCatalogColumn[]>();
  for (const col of catalogs.columns) {
    const key = normalizeLookup(col.name);
    const list = columnsByName.get(key) ?? [];
    list.push(col);
    columnsByName.set(key, list);
  }

  const workspaceLabelByName = new Map<string, ImportCatalogLabel>();
  for (const label of catalogs.labels) {
    const key = normalizeLookup(label.name);
    if (!key) continue;
    const existing = workspaceLabelByName.get(key);
    if (!existing || (label.taskId === null && existing.taskId !== null)) {
      workspaceLabelByName.set(key, label);
    }
  }

  const memberById = new Map(catalogs.members.map((m) => [m.id, m]));
  const memberByEmail = new Map<string, ImportCatalogMember>();
  const memberByCedula = new Map<string, ImportCatalogMember>();
  const membersByName = new Map<string, ImportCatalogMember[]>();
  for (const member of catalogs.members) {
    if (member.email?.trim()) {
      memberByEmail.set(member.email.trim().toLowerCase(), member);
    }
    if (member.cedula) {
      const ced = normalizeCedula(member.cedula);
      if (ced) memberByCedula.set(ced, member);
    }
    const nameKey = normalizeLookup(member.name);
    if (nameKey) {
      const list = membersByName.get(nameKey) ?? [];
      list.push(member);
      membersByName.set(nameKey, list);
    }
  }

  const activeUnits = catalogs.unidades.filter((u) => !u.archivadaEn);
  const unitBySigla = new Map(
    activeUnits.map((u) => [normalizeLookup(u.sigla), u]),
  );

  const activeEjes = catalogs.ejes.filter((e) => !e.archivadoEn);
  const ejeByName = new Map(
    activeEjes.map((e) => [normalizeLookup(e.nombre), e]),
  );

  const activeObjetivos = catalogs.objetivos.filter((o) => !o.archivadoEn);

  const missingLabelsMap = new Map<string, string>();
  const validatedRows: ValidatedImportRow[] = [];
  const validTasks: TaskToImport[] = [];

  for (const row of rows) {
    const rawValues: Record<ImportFieldKey, string> = {
      title: mapping.title ? (row.cells[mapping.title] ?? "").trim() : "",
      description: mapping.description
        ? (row.cells[mapping.description] ?? "").trim()
        : "",
      status: mapping.status ? (row.cells[mapping.status] ?? "").trim() : "",
      priority: mapping.priority
        ? (row.cells[mapping.priority] ?? "").trim()
        : "",
      dueDate: mapping.dueDate ? (row.cells[mapping.dueDate] ?? "").trim() : "",
      assignee: mapping.assignee
        ? (row.cells[mapping.assignee] ?? "").trim()
        : "",
      labels: mapping.labels ? (row.cells[mapping.labels] ?? "").trim() : "",
      units: mapping.units ? (row.cells[mapping.units] ?? "").trim() : "",
      eje: mapping.eje ? (row.cells[mapping.eje] ?? "").trim() : "",
      objetivo: mapping.objetivo
        ? (row.cells[mapping.objetivo] ?? "").trim()
        : "",
    };

    const errors: string[] = [];
    const newLabels: string[] = [];

    // 1. Título
    if (!rawValues.title) {
      errors.push("El título es obligatorio.");
    }

    // 2. Estado
    let resolvedStatus = defaultStatusSlug;
    if (rawValues.status) {
      const norm = normalizeLookup(rawValues.status);
      if (norm === "planned" || norm === "planeado") {
        resolvedStatus = "planned";
      } else if (norm === "archived" || norm === "archivado") {
        resolvedStatus = "archived";
      } else {
        const bySlug = columnBySlug.get(norm);
        const byName = columnsByName.get(norm);
        if (bySlug) {
          resolvedStatus = bySlug.slug;
        } else if (byName && byName.length === 1 && byName[0]) {
          resolvedStatus = byName[0].slug;
        } else if (byName && byName.length > 1) {
          errors.push(`Estado ambiguo: "${rawValues.status}".`);
        } else {
          errors.push(
            `Estado no existe en las columnas del proyecto: "${rawValues.status}".`,
          );
        }
      }
    }

    // 3. Prioridad
    const priorityResult = normalizePriority(rawValues.priority);
    let resolvedPriority = "no-priority";
    if ("error" in priorityResult) {
      errors.push(priorityResult.error);
    } else {
      resolvedPriority = priorityResult.value;
    }

    // 4. Fecha de vencimiento
    let resolvedDueDate: string | null = null;
    if (rawValues.dueDate) {
      const parsed = parseFlexibleDate(rawValues.dueDate);
      if (!parsed) {
        errors.push(
          `Fecha de vencimiento inválida: "${rawValues.dueDate}" (usa YYYY-MM-DD o DD/MM/YYYY).`,
        );
      } else {
        resolvedDueDate = parsed;
      }
    }

    // 5. Responsable (cédula, correo, ID o nombre)
    let resolvedUserId: string | null = null;
    if (rawValues.assignee) {
      const directId = memberById.get(rawValues.assignee);
      const byEmail = memberByEmail.get(rawValues.assignee.toLowerCase());
      const ced = normalizeCedula(rawValues.assignee);
      const byCedula = ced ? memberByCedula.get(ced) : undefined;
      const nameMatches = membersByName.get(
        normalizeLookup(rawValues.assignee),
      );

      if (directId) {
        resolvedUserId = directId.id;
      } else if (byEmail) {
        resolvedUserId = byEmail.id;
      } else if (byCedula) {
        resolvedUserId = byCedula.id;
      } else if (nameMatches && nameMatches.length === 1 && nameMatches[0]) {
        resolvedUserId = nameMatches[0].id;
      } else if (nameMatches && nameMatches.length > 1) {
        errors.push(
          `Responsable ambiguo: "${rawValues.assignee}" (usa cédula o correo).`,
        );
      } else {
        errors.push(
          `Responsable no existe en los miembros del proyecto: "${rawValues.assignee}".`,
        );
      }
    }

    // 6. Etiquetas (separadas por coma)
    const resolvedLabels: string[] = [];
    if (rawValues.labels) {
      const seen = new Set<string>();
      for (const rawLabel of splitList(rawValues.labels, /,+/)) {
        const key = normalizeLookup(rawLabel);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const existing = workspaceLabelByName.get(key);
        if (existing) {
          resolvedLabels.push(existing.name);
        } else if (createMissingLabels) {
          resolvedLabels.push(rawLabel);
          newLabels.push(rawLabel);
          if (!missingLabelsMap.has(key)) {
            missingLabelsMap.set(key, rawLabel);
          }
        } else {
          errors.push(`Etiqueta no existe en el catálogo: "${rawLabel}".`);
        }
      }
    }

    // 7. Unidades responsables (siglas del catálogo gran_unidad)
    const resolvedUnitIds: string[] = [];
    if (rawValues.units) {
      const seen = new Set<string>();
      for (const rawSigla of splitList(rawValues.units)) {
        const key = normalizeLookup(rawSigla);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const unit = unitBySigla.get(key);
        if (!unit) {
          errors.push(`Unidad no existe en el catálogo: "${rawSigla}".`);
        } else {
          resolvedUnitIds.push(unit.id);
        }
      }
    }

    // 8. Eje y Objetivo por nombre
    let resolvedEje: ImportCatalogEje | null = null;
    if (rawValues.eje) {
      const match = ejeByName.get(normalizeLookup(rawValues.eje));
      if (!match) {
        errors.push(`Eje no existe en el catálogo: "${rawValues.eje}".`);
      } else {
        resolvedEje = match;
      }
    }

    let resolvedObjetivo: ImportCatalogObjetivo | null = null;
    if (rawValues.objetivo) {
      const needle = normalizeLookup(rawValues.objetivo);
      const matchingAll = activeObjetivos.filter(
        (obj) => normalizeLookup(obj.objetivo) === needle,
      );
      const matchingInEje = resolvedEje
        ? matchingAll.filter((obj) => obj.ejeId === resolvedEje.id)
        : matchingAll;

      if (matchingInEje.length === 1 && matchingInEje[0]) {
        resolvedObjetivo = matchingInEje[0];
      } else if (matchingInEje.length > 1) {
        errors.push(
          `Objetivo ambiguo: "${rawValues.objetivo}" (especifica también su eje).`,
        );
      } else if (resolvedEje && matchingAll.length > 0) {
        errors.push(
          `El objetivo "${rawValues.objetivo}" no pertenece al eje "${resolvedEje.nombre}".`,
        );
      } else {
        errors.push(
          `Objetivo no existe en el catálogo: "${rawValues.objetivo}".`,
        );
      }
    }

    if (errors.length === 0) {
      const payload: TaskToImport = {
        title: rawValues.title,
        ...(rawValues.description
          ? { description: rawValues.description }
          : {}),
        status: resolvedStatus,
        priority: resolvedPriority,
        ...(resolvedDueDate ? { dueDate: resolvedDueDate } : {}),
        ...(resolvedUserId ? { userId: resolvedUserId } : {}),
        ...(resolvedLabels.length > 0 ? { labels: resolvedLabels } : {}),
        ...(resolvedUnitIds.length > 0
          ? { granUnidadIds: resolvedUnitIds }
          : {}),
        ...(resolvedEje ? { ejeId: resolvedEje.id } : {}),
        ...(resolvedObjetivo ? { objetivoId: resolvedObjetivo.id } : {}),
      };
      validTasks.push(payload);
      validatedRows.push({
        rowNumber: row.rowNumber,
        rawValues,
        payload,
        errors: [],
        newLabels,
      });
    } else {
      validatedRows.push({
        rowNumber: row.rowNumber,
        rawValues,
        payload: null,
        errors,
        newLabels,
      });
    }
  }

  return {
    validatedRows,
    validTasks,
    validCount: validTasks.length,
    errorCount: validatedRows.length - validTasks.length,
    missingLabelsToCreate: Array.from(missingLabelsMap.values()),
  };
}
