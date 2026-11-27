import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import db from "../database";
import {
  componenteCatalogoTable,
  gradoCatalogoTable,
  granUnidadTable,
} from "../database/schema";
import {
  DEFAULT_DISCURSO_EJEMPLOS,
  DEFAULT_DISCURSO_PROMPT_SISTEMA,
} from "../institucion/defaults";
import { getDiscursoPromptConfig } from "../institucion/service";
import { getDefaultTimeZone } from "../institucion/zona-horaria";
import { extraerOrdenesPorReglas } from "./extractor-reglas";
import { parsePlazoEspanol } from "./plazo-parser";
import type {
  DiscursoMotorUsado,
  DiscursoOrdenBorrador,
  DiscursoPrioridad,
} from "./types";

const MAX_CHUNK_CHARS = 3500;
const CHUNK_OVERLAP_CHARS = 300;
const OLLAMA_TIMEOUT_MS = 45_000;

const llmOrderSchema = z.object({
  titulo: z.string().trim().min(3),
  descripcion: z.string().trim().optional().default(""),
  responsable_mencionado: z.string().trim().optional().default(""),
  grado: z.string().trim().nullable().optional().default(null),
  componente: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .nullable()
    .optional()
    .default(null),
  nombre: z.string().trim().nullable().optional().default(null),
  apellido: z.string().trim().nullable().optional().default(null),
  plazo_texto: z.string().trim().nullable().optional().default(null),
  prioridad: z
    .enum(["no-priority", "low", "medium", "high", "urgent"])
    .optional()
    .default("medium"),
  cita_textual: z.string().trim().min(3),
  confianza: z.number().min(0).max(1).optional().default(0.8),
});

const llmResponseSchema = z.object({
  ordenes: z.array(llmOrderSchema),
});

const OLLAMA_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ordenes"],
  properties: {
    ordenes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "titulo",
          "descripcion",
          "responsable_mencionado",
          "grado",
          "componente",
          "nombre",
          "apellido",
          "plazo_texto",
          "prioridad",
          "cita_textual",
          "confianza",
        ],
        properties: {
          titulo: { type: "string" },
          descripcion: { type: "string" },
          responsable_mencionado: { type: "string" },
          grado: { type: ["string", "null"] },
          componente: { type: ["string", "null"] },
          nombre: { type: ["string", "null"] },
          apellido: { type: ["string", "null"] },
          plazo_texto: { type: ["string", "null"] },
          prioridad: {
            type: "string",
            enum: ["no-priority", "low", "medium", "high", "urgent"],
          },
          cita_textual: { type: "string" },
          confianza: { type: "number" },
        },
      },
    },
  },
} as const;

export type DiscursoCatalogContext = {
  grandesUnidades: Array<{ sigla: string; nombre: string }>;
  componentes: Array<{ codigo: string; nombre: string }>;
  grados: Array<{ nombre: string; abreviatura: string }>;
};

export function composeDiscursoSystemPrompt(input: {
  promptSistema?: string | null;
  ejemplos?: string | null;
  catalogos?: Partial<DiscursoCatalogContext>;
}): string {
  const sections: string[] = [];
  const basePrompt =
    input.promptSistema?.trim() || DEFAULT_DISCURSO_PROMPT_SISTEMA;
  sections.push(basePrompt);

  const catalogLines: string[] = [];
  const unidades = (input.catalogos?.grandesUnidades ?? []).filter(
    (u) => u.sigla.trim().length > 0,
  );
  if (unidades.length > 0) {
    const formatted = unidades
      .map((u) =>
        u.nombre.trim()
          ? `${u.sigla.trim()} (${u.nombre.trim()})`
          : u.sigla.trim(),
      )
      .join(", ");
    catalogLines.push(`Siglas de grandes unidades activas: ${formatted}.`);
  }

  const componentes = (input.catalogos?.componentes ?? []).filter(
    (c) => c.codigo.trim().length > 0,
  );
  if (componentes.length > 0) {
    const formatted = componentes
      .map((c) =>
        c.nombre.trim()
          ? `${c.codigo.trim()} (${c.nombre.trim()})`
          : c.codigo.trim(),
      )
      .join(", ");
    catalogLines.push(`Códigos de componentes/dependencias: ${formatted}.`);
  }

  const grados = (input.catalogos?.grados ?? []).filter(
    (g) => g.nombre.trim().length > 0,
  );
  if (grados.length > 0) {
    const formatted = grados
      .map((g) =>
        g.abreviatura.trim()
          ? `${g.nombre.trim()} (${g.abreviatura.trim()})`
          : g.nombre.trim(),
      )
      .join(", ");
    catalogLines.push(`Catálogo de grados/cargos registrados: ${formatted}.`);
  }

  if (catalogLines.length > 0) {
    sections.push(
      `Catálogos institucionales vigentes:\n${catalogLines.join("\n")}`,
    );
  }

  const ejemplos = input.ejemplos?.trim() || DEFAULT_DISCURSO_EJEMPLOS;
  if (ejemplos) {
    sections.push(ejemplos);
  }

  return sections.join("\n\n");
}

async function loadDiscursoCatalogContext(
  workspaceId?: string | null,
): Promise<DiscursoCatalogContext> {
  try {
    const [unidadesRows, componentesRows, gradosRows] = await Promise.all([
      db
        .select({
          sigla: granUnidadTable.sigla,
          nombre: granUnidadTable.nombre,
        })
        .from(granUnidadTable)
        .where(
          workspaceId
            ? and(
                eq(granUnidadTable.workspaceId, workspaceId),
                isNull(granUnidadTable.archivadaEn),
              )
            : isNull(granUnidadTable.archivadaEn),
        )
        .orderBy(asc(granUnidadTable.orden), asc(granUnidadTable.sigla)),
      db
        .select({
          codigo: componenteCatalogoTable.codigo,
          nombre: componenteCatalogoTable.nombre,
        })
        .from(componenteCatalogoTable)
        .where(eq(componenteCatalogoTable.activo, true))
        .orderBy(
          asc(componenteCatalogoTable.orden),
          asc(componenteCatalogoTable.codigo),
        ),
      db
        .select({
          nombre: gradoCatalogoTable.nombre,
          abreviatura: gradoCatalogoTable.abreviatura,
        })
        .from(gradoCatalogoTable)
        .where(eq(gradoCatalogoTable.activo, true))
        .orderBy(asc(gradoCatalogoTable.orden), asc(gradoCatalogoTable.nombre)),
    ]);

    const seenSiglas = new Set<string>();
    const grandesUnidades: Array<{ sigla: string; nombre: string }> = [];
    for (const row of unidadesRows) {
      const key = row.sigla.trim().toUpperCase();
      if (!key || seenSiglas.has(key)) continue;
      seenSiglas.add(key);
      grandesUnidades.push({
        sigla: row.sigla.trim(),
        nombre: row.nombre.trim(),
      });
    }

    return {
      grandesUnidades,
      componentes: componentesRows,
      grados: gradosRows,
    };
  } catch {
    return { grandesUnidades: [], componentes: [], grados: [] };
  }
}

export async function buildDiscursoSystemPrompt(
  workspaceId?: string | null,
): Promise<string> {
  const [promptConfig, catalogos] = await Promise.all([
    getDiscursoPromptConfig(workspaceId),
    loadDiscursoCatalogContext(workspaceId),
  ]);
  return composeDiscursoSystemPrompt({
    promptSistema: promptConfig.promptSistema,
    ejemplos: promptConfig.ejemplos,
    catalogos,
  });
}

export type ExtraccionOrdenesResultado = {
  ordenes: DiscursoOrdenBorrador[];
  motorUsado: DiscursoMotorUsado;
  fallbackMotivo?: string;
};

function chunkText(texto: string): string[] {
  const clean = texto.trim();
  if (clean.length <= MAX_CHUNK_CHARS) {
    return [clean];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(clean.length, start + MAX_CHUNK_CHARS);
    if (end < clean.length) {
      const boundary = clean.lastIndexOf("\n", end);
      const sentenceBoundary = clean.lastIndexOf(". ", end);
      const bestBoundary = Math.max(boundary, sentenceBoundary);
      if (bestBoundary > start + MAX_CHUNK_CHARS * 0.5) {
        end = bestBoundary + 1;
      }
    }

    const slice = clean.slice(start, end).trim();
    if (slice) {
      chunks.push(slice);
    }

    if (end >= clean.length) break;
    start = Math.max(start + 1, end - CHUNK_OVERLAP_CHARS);
  }

  return chunks;
}

function normalizeForDedupe(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function areSimilar(a: string, b: string): boolean {
  const na = normalizeForDedupe(a);
  const nb = normalizeForDedupe(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.includes(nb) || nb.includes(na)) return true;

  const setA = new Set(na.split(" ").filter((w) => w.length > 2));
  const setB = new Set(nb.split(" ").filter((w) => w.length > 2));
  if (setA.size === 0 || setB.size === 0) return false;

  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const overlap = intersection / Math.min(setA.size, setB.size);
  return overlap >= 0.8;
}

function deduplicateOrders(
  items: DiscursoOrdenBorrador[],
): DiscursoOrdenBorrador[] {
  const unique: DiscursoOrdenBorrador[] = [];

  for (const item of items) {
    const isDup = unique.some(
      (existing) =>
        areSimilar(existing.citaTextual, item.citaTextual) ||
        (areSimilar(existing.titulo, item.titulo) &&
          (existing.pistas.apellido ?? "") === (item.pistas.apellido ?? "")),
    );
    if (!isDup) {
      unique.push({
        ...item,
        id: `orden-${unique.length + 1}`,
      });
    }
  }

  return unique;
}

function mapLlmOrder(
  raw: z.infer<typeof llmOrderSchema>,
  index: number,
  fechaBase: Date,
  timeZone?: string | null,
): DiscursoOrdenBorrador {
  const plazoSource = raw.plazo_texto || raw.cita_textual;
  const parsedPlazo = parsePlazoEspanol(plazoSource, fechaBase, timeZone);
  const prioridad: DiscursoPrioridad =
    raw.prioridad !== "medium"
      ? raw.prioridad
      : (parsedPlazo.prioridadSugerida ?? raw.prioridad);

  return {
    id: `orden-${index + 1}`,
    seleccionada: true,
    titulo:
      raw.titulo.length <= 120
        ? raw.titulo
        : `${raw.titulo.slice(0, 117).trimEnd()}...`,
    descripcion: raw.descripcion || raw.cita_textual,
    proyectoId: null,
    responsableMencionado: raw.responsable_mencionado,
    pistas: {
      grado: raw.grado,
      componente: raw.componente,
      apellido: raw.apellido,
      nombre: raw.nombre,
    },
    asignacionModo: "sin_responsable",
    responsableCedula: null,
    responsableUserId: null,
    candidatos: [],
    plazo: parsedPlazo.fechaIso,
    plazoTexto: raw.plazo_texto ?? parsedPlazo.textoDetectado,
    prioridad,
    citaTextual: raw.cita_textual,
    confianza: Number(raw.confianza.toFixed(2)),
  };
}

async function callOllamaChunk(
  chunk: string,
  baseUrl: string,
  model: string,
  systemPrompt: string,
): Promise<z.infer<typeof llmOrderSchema>[]> {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/api/chat`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(OLLAMA_TIMEOUT_MS),
    body: JSON.stringify({
      model,
      stream: false,
      think: false,
      format: OLLAMA_JSON_SCHEMA,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Extrae las órdenes e instrucciones del siguiente texto:\n\n"""\n${chunk}\n"""`,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Ollama respondió HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    message?: { content?: string };
    response?: string;
  };
  const content = payload.message?.content ?? payload.response ?? "";
  if (!content.trim()) {
    throw new Error("Ollama devolvió una respuesta vacía");
  }

  const parsedJson: unknown = JSON.parse(content);
  const validated = llmResponseSchema.parse(parsedJson);
  return validated.ordenes;
}

/**
 * Extrae órdenes usando Ollama local con fallback automático a `extractor-reglas.ts`.
 */
export async function extraerOrdenesConLlm(
  texto: string,
  fechaBase: Date = new Date(),
  options?: { workspaceId?: string | null },
): Promise<ExtraccionOrdenesResultado> {
  const baseUrl = process.env.AGENDA_LLM_URL || "http://127.0.0.1:11434";
  const model = process.env.AGENDA_LLM_MODEL || "qwen3:8b";
  const chunks = chunkText(texto);
  const [systemPrompt, timeZone] = await Promise.all([
    buildDiscursoSystemPrompt(options?.workspaceId),
    getDefaultTimeZone(options?.workspaceId),
  ]);

  try {
    const collected: DiscursoOrdenBorrador[] = [];
    for (const chunk of chunks) {
      const items = await callOllamaChunk(chunk, baseUrl, model, systemPrompt);
      for (const item of items) {
        collected.push(
          mapLlmOrder(item, collected.length, fechaBase, timeZone),
        );
      }
    }

    const deduplicated = deduplicateOrders(collected);
    if (deduplicated.length === 0) {
      const fallbackOrdenes = extraerOrdenesPorReglas(texto, fechaBase);
      return {
        ordenes: fallbackOrdenes,
        motorUsado: "reglas",
        fallbackMotivo:
          "El modelo local no devolvió órdenes; se aplicó el extractor determinista.",
      };
    }

    return {
      ordenes: deduplicated,
      motorUsado: "ollama",
    };
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Error desconocido en Ollama";
    const fallbackOrdenes = extraerOrdenesPorReglas(texto, fechaBase);
    return {
      ordenes: fallbackOrdenes,
      motorUsado: "reglas",
      fallbackMotivo: `Ollama no disponible (${reason}); se aplicó el extractor determinista.`,
    };
  }
}
