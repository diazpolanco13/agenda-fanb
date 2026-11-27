export type ParsedCsvTable = {
  headers: string[];
  rows: Array<{ lineNumber: number; record: Record<string, string> }>;
};

export function normalizeCsvHeader(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function detectDelimiter(firstLine: string): "," | ";" {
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

/**
 * Parsea texto CSV (RFC 4180 básico, `,` o `;`) con encabezados normalizados.
 */
export function parseCsvText(csvText: string): ParsedCsvTable {
  const cleaned = csvText
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  const firstNewline = cleaned.indexOf("\n");
  const firstLine =
    firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
  const delimiter = detectDelimiter(firstLine);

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
    .map((cells, idx) => ({ cells, lineNumber: idx + 1 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""));

  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const headerRow = nonEmptyRows[0];
  if (!headerRow) {
    return { headers: [], rows: [] };
  }
  const headers = headerRow.cells.map(normalizeCsvHeader);

  const rows = nonEmptyRows.slice(1).map(({ cells, lineNumber }) => {
    const record: Record<string, string> = {};
    for (let col = 0; col < headers.length; col += 1) {
      const key = headers[col];
      if (!key) continue;
      record[key] = (cells[col] ?? "").trim();
    }
    return { lineNumber, record };
  });

  return { headers, rows };
}

export function parseCsvBoolean(
  raw: string | undefined,
  defaultValue = false,
): boolean {
  const normalized = (raw ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase();
  if (!normalized) return defaultValue;
  if (["si", "s", "true", "1", "yes", "y", "verdadero"].includes(normalized)) {
    return true;
  }
  if (["no", "n", "false", "0", "falso"].includes(normalized)) {
    return false;
  }
  return defaultValue;
}

export function parseCsvOptionalInt(raw: string | undefined): number | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return Math.trunc(parsed);
}

export function pickCsvField(
  record: Record<string, string>,
  aliases: ReadonlyArray<string>,
): string {
  for (const key of aliases) {
    const val = record[key];
    if (val !== undefined && val.trim() !== "") {
      return val.trim();
    }
  }
  return "";
}
