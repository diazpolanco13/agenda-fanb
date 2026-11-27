import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import {
  buildInitialColumnMapping,
  type ColumnMapping,
  EMPTY_COLUMN_MAPPING,
  type ImportCatalogs,
  loadSavedColumnMapping,
  normalizePriority,
  parseCsvSpreadsheet,
  parseFlexibleDate,
  parseXlsxSpreadsheet,
  saveColumnMapping,
  validateMappedRows,
} from "./spreadsheet-import";

const BASE_CATALOGS: ImportCatalogs = {
  columns: [
    { id: "col-1", slug: "to-do", name: "Por hacer", isFinal: false },
    { id: "col-2", slug: "in-progress", name: "En progreso", isFinal: false },
    { id: "col-3", slug: "done", name: "Hecho", isFinal: true },
  ],
  labels: [
    { id: "lbl-1", name: "Prioritario", color: "red", taskId: null },
    { id: "lbl-2", name: "Seguimiento", color: "blue", taskId: null },
  ],
  members: [
    {
      id: "user-1",
      name: "Carlos Díaz",
      email: "carlos@example.com",
      cedula: "12345678",
    },
    {
      id: "user-2",
      name: "Ana Pérez",
      email: "ana@example.com",
      cedula: "87654321",
    },
  ],
  unidades: [
    { id: "u-ceo", sigla: "CEO", nombre: "Comando Estratégico Operacional" },
    { id: "u-ejb", sigla: "EJB", nombre: "Ejército Bolivariano" },
  ],
  ejes: [
    { id: "eje-1", nombre: "Apresto Operacional" },
    { id: "eje-2", nombre: "Bienestar Social" },
  ],
  objetivos: [
    {
      id: "obj-1",
      ejeId: "eje-1",
      ejeAccion: "Apresto Operacional",
      objetivo: "Fortalecer la capacidad operativa",
    },
    {
      id: "obj-2",
      ejeId: "eje-2",
      ejeAccion: "Bienestar Social",
      objetivo: "Mejorar atención integral",
    },
  ],
};

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i] ?? 0;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildMinimalXlsx(rows: string[][]): Uint8Array {
  const escapeXml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const colRef = (idx: number) => String.fromCharCode(65 + idx);
  const sheetRowsXml = rows
    .map(
      (cells, rIdx) =>
        `<row r="${rIdx + 1}">${cells
          .map(
            (val, cIdx) =>
              `<c r="${colRef(cIdx)}${rIdx + 1}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`,
          )
          .join("")}</row>`,
    )
    .join("");

  const files: Array<{ name: string; content: string }> = [
    {
      name: "[Content_Types].xml",
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        "</Types>",
    },
    {
      name: "_rels/.rels",
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        "</Relationships>",
    },
    {
      name: "xl/workbook.xml",
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Tareas" sheetId="1" r:id="rId1"/></sheets></workbook>',
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        "</Relationships>",
    },
    {
      name: "xl/worksheets/sheet1.xml",
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRowsXml}</sheetData></worksheet>`,
    },
  ];

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const dataBuf = Buffer.from(file.content, "utf8");
    const compBuf = deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuf, compBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + compBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...localParts, centralDir, eocd]));
}

describe("spreadsheet-import", () => {
  it("parsea CSV con comas, punto y coma, BOM y campos entrecomillados", () => {
    const csv =
      '\uFEFFTítulo;Descripción;Etiquetas\r\n"Revisar informe; urgente";"Detalle con ""comillas""";"Prioritario, Seguimiento"\r\n';
    const parsed = parseCsvSpreadsheet(csv);
    expect(parsed.headers).toEqual(["Título", "Descripción", "Etiquetas"]);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toEqual({
      rowNumber: 2,
      cells: {
        Título: "Revisar informe; urgente",
        Descripción: 'Detalle con "comillas"',
        Etiquetas: "Prioritario, Seguimiento",
      },
    });
  });

  it("parsea archivos XLSX reales con read-excel-file", async () => {
    const bytes = buildMinimalXlsx([
      ["Col A", "Col B", "Col C"],
      ["Tarea XLSX 1", "En progreso", "Alta"],
      ["Tarea XLSX 2", "Por hacer", "Media"],
    ]);
    const parsed = await parseXlsxSpreadsheet(bytes);
    expect(parsed.fileType).toBe("xlsx");
    expect(parsed.sheetNames).toEqual(["Tareas"]);
    expect(parsed.headers).toEqual(["Col A", "Col B", "Col C"]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]?.cells["Col A"]).toBe("Tarea XLSX 1");
    expect(parsed.rows[1]?.rowNumber).toBe(3);
  });

  it("recuerda y restaura el mapeo por proyecto en Storage", () => {
    const storage = createMemoryStorage();
    const saved: ColumnMapping = {
      ...EMPTY_COLUMN_MAPPING,
      title: "Asunto personalizado",
      assignee: "Encargado",
    };
    saveColumnMapping("proj-1", saved, storage);

    expect(loadSavedColumnMapping("proj-2", storage)).toEqual({});
    const restored = buildInitialColumnMapping(
      ["Asunto personalizado", "Encargado", "Prioridad"],
      loadSavedColumnMapping("proj-1", storage),
    );
    expect(restored.title).toBe("Asunto personalizado");
    expect(restored.assignee).toBe("Encargado");
    expect(restored.priority).toBe("Prioridad");
  });

  it("valida fechas flexibles y prioridades en español e inglés", () => {
    expect(parseFlexibleDate("2026-12-15")).toBe("2026-12-15T12:00:00.000Z");
    expect(parseFlexibleDate("15/12/2026")).toBe("2026-12-15T12:00:00.000Z");
    expect(parseFlexibleDate("31/02/2026")).toBeNull();
    expect(parseFlexibleDate("no-es-fecha")).toBeNull();

    expect(normalizePriority("Alta")).toEqual({ value: "high" });
    expect(normalizePriority("Urgente")).toEqual({ value: "urgent" });
    expect("error" in normalizePriority("SuperAlta")).toBe(true);
  });

  it("resuelve filas válidas contra todos los catálogos sin inventar valores", () => {
    const csv = [
      "ColTitulo,ColDesc,ColEstado,ColPrio,ColFecha,ColResp,ColEtiq,ColUnid,ColEje,ColObj",
      '"Inspección general","Verificar equipos","En progreso","Alta","20/12/2026","V-12.345.678","Prioritario, Seguimiento","CEO, EJB","Apresto Operacional","Fortalecer la capacidad operativa"',
      '"Reunión de control","","Por hacer","Media","2026-12-22","Ana Pérez","Prioritario","CEO","Bienestar Social","Mejorar atención integral"',
    ].join("\n");

    const parsed = parseCsvSpreadsheet(csv);
    const mapping: ColumnMapping = {
      title: "ColTitulo",
      description: "ColDesc",
      status: "ColEstado",
      priority: "ColPrio",
      dueDate: "ColFecha",
      assignee: "ColResp",
      labels: "ColEtiq",
      units: "ColUnid",
      eje: "ColEje",
      objetivo: "ColObj",
    };

    const result = validateMappedRows({
      rows: parsed.rows,
      mapping,
      catalogs: BASE_CATALOGS,
      createMissingLabels: false,
    });

    expect(result.errorCount).toBe(0);
    expect(result.validCount).toBe(2);
    expect(result.validTasks[0]).toEqual({
      title: "Inspección general",
      description: "Verificar equipos",
      status: "in-progress",
      priority: "high",
      dueDate: "2026-12-20T12:00:00.000Z",
      userId: "user-1",
      labels: ["Prioritario", "Seguimiento"],
      granUnidadIds: ["u-ceo", "u-ejb"],
      ejeId: "eje-1",
      objetivoId: "obj-1",
    });
    expect(result.validTasks[1]?.userId).toBe("user-2");
    expect(result.validTasks[1]?.ejeId).toBe("eje-2");
    expect(result.validTasks[1]?.objetivoId).toBe("obj-2");
  });

  it("reporta valores inexistentes en catálogos y respeta la casilla crear etiquetas nuevas", () => {
    const parsed = parseCsvSpreadsheet(
      [
        "T,E,P,F,R,L,U,EJ,OB",
        '"Fila inválida","NoExiste","Rara","31/02/2026","99999999","NuevaTag","XYZ","EjeFalso","ObjFalso"',
        '"Solo etiqueta nueva","Por hacer","Baja","2026-12-10","12345678","NuevaTag","CEO","Apresto Operacional","Fortalecer la capacidad operativa"',
      ].join("\n"),
    );

    const mapping: ColumnMapping = {
      title: "T",
      description: "",
      status: "E",
      priority: "P",
      dueDate: "F",
      assignee: "R",
      labels: "L",
      units: "U",
      eje: "EJ",
      objetivo: "OB",
    };

    const strict = validateMappedRows({
      rows: parsed.rows,
      mapping,
      catalogs: BASE_CATALOGS,
      createMissingLabels: false,
    });
    expect(strict.validCount).toBe(0);
    expect(strict.errorCount).toBe(2);
    expect(strict.validatedRows[0]?.errors.length).toBeGreaterThanOrEqual(7);
    expect(strict.validatedRows[1]?.errors).toEqual([
      'Etiqueta no existe en el catálogo: "NuevaTag".',
    ]);

    const allowingNewLabels = validateMappedRows({
      rows: parsed.rows,
      mapping,
      catalogs: BASE_CATALOGS,
      createMissingLabels: true,
    });
    expect(allowingNewLabels.validCount).toBe(1);
    expect(allowingNewLabels.errorCount).toBe(1);
    expect(allowingNewLabels.missingLabelsToCreate).toEqual(["NuevaTag"]);
    expect(allowingNewLabels.validTasks[0]?.labels).toEqual(["NuevaTag"]);
  });
});
