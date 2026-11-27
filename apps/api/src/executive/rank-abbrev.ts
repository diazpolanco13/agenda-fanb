import { asc, eq } from "drizzle-orm";
import db from "../database";
import { gradoCatalogoTable } from "../database/schema";
import { buildOpaqueFotoUrl } from "../sigefanb/foto-token";
import {
  formatGrado,
  maskCedula,
  rankInsignia,
} from "../sigefanb/military-assets";

export type GradoCatalogoCacheEntry = {
  nombre: string;
  nombreNormalizado: string;
  abreviatura: string;
};

let cachedEntries: GradoCatalogoCacheEntry[] = [];
let cachedMap = new Map<string, string>();
let knownAbbrevPrefixes = new Set<string>();
let cacheLoaded = false;

export function normalizeRankText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function rebuildIndexes(entries: readonly GradoCatalogoCacheEntry[]): void {
  cachedEntries = [...entries];
  cachedMap = new Map();
  knownAbbrevPrefixes = new Set();
  for (const entry of entries) {
    const key = normalizeRankText(entry.nombreNormalizado || entry.nombre);
    if (!key || !entry.abreviatura.trim()) continue;
    cachedMap.set(key, entry.abreviatura.trim());
    knownAbbrevPrefixes.add(
      entry.abreviatura.trim().replace(/\.$/, "").toUpperCase(),
    );
  }
}

/**
 * Permite inyectar entradas en memoria (útil en pruebas unitarias sin BD).
 */
export function setGradoCatalogoEntries(
  entries: readonly GradoCatalogoCacheEntry[],
): void {
  rebuildIndexes(entries);
  cacheLoaded = true;
}

export function invalidateGradoCatalogoCache(): void {
  cacheLoaded = false;
}

/**
 * Carga en memoria los grados activos desde `grado_catalogo` para uso síncrono
 * en resúmenes ejecutivos y listados de órdenes.
 */
export async function refreshGradoCatalogoCache(): Promise<void> {
  try {
    const rows = await db
      .select({
        nombre: gradoCatalogoTable.nombre,
        nombreNormalizado: gradoCatalogoTable.nombreNormalizado,
        abreviatura: gradoCatalogoTable.abreviatura,
      })
      .from(gradoCatalogoTable)
      .where(eq(gradoCatalogoTable.activo, true))
      .orderBy(asc(gradoCatalogoTable.orden), asc(gradoCatalogoTable.nombre));

    rebuildIndexes(rows);
    cacheLoaded = true;
  } catch (error) {
    console.warn(
      "[rank-abbrev] No se pudo refrescar grado_catalogo desde BD:",
      error instanceof Error ? error.message : String(error),
    );
  }
}

export function isGradoCatalogoCacheLoaded(): boolean {
  return cacheLoaded;
}

/**
 * Convierte un grado a su abreviatura corta según el catálogo `grado_catalogo` en BD.
 * Si el grado no figura en el catálogo, devuelve el texto formateado sin modificar.
 */
export function abreviarGrado(
  grado: string | null | undefined,
  componente?: string | null,
  unidad?: string | null,
): string | null {
  const raw = grado?.trim();
  if (!raw) return null;

  const formatted = formatGrado(raw, componente, unidad) || raw;
  const normalized = normalizeRankText(formatted);
  const exact = cachedMap.get(normalized);
  if (exact) {
    return exact;
  }

  for (const [key, abbr] of cachedMap.entries()) {
    if (normalized.includes(key)) {
      return abbr;
    }
  }

  return formatted;
}

/**
 * Devuelve un nombre corto legible sin duplicar prefijos de grado conocidos.
 */
export function shortDisplayName(name: string | null | undefined): string {
  const tokens = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const firstToken = tokens[0];
  if (!firstToken) return "";

  const firstNormalized = firstToken.replace(/\.$/, "").toUpperCase();
  const cleanTokens =
    tokens.length > 1 && knownAbbrevPrefixes.has(firstNormalized)
      ? tokens.slice(1)
      : tokens;

  if (cleanTokens.length <= 2) {
    return cleanTokens.join(" ");
  }

  return `${cleanTokens[0]} ${cleanTokens[cleanTokens.length - 2]}`;
}

export function resolveMilitarySummaryMeta(input: {
  userId?: string | null;
  personaId?: string | null;
  nacionalidad?: string | null;
  grado: string | null | undefined;
  componente: string | null | undefined;
  unidad: string | null | undefined;
  cedula: string | null | undefined;
  image: string | null | undefined;
}) {
  const formattedGrado = input.grado
    ? formatGrado(input.grado, input.componente, input.unidad) || input.grado
    : null;
  const insignia = formattedGrado
    ? (rankInsignia(formattedGrado, input.componente, input.unidad)?.src ??
      null)
    : null;
  const fotoUrl = buildOpaqueFotoUrl({
    userId: input.userId,
    personaId: input.personaId,
    cedula: input.cedula,
    fallbackImage: input.image ?? null,
  });
  const cedulaEnmascarada = input.cedula?.trim()
    ? maskCedula(input.cedula, input.nacionalidad)
    : null;

  return {
    grado: formattedGrado,
    insignia,
    fotoUrl,
    cedulaEnmascarada,
  };
}

export function getCachedGradoCatalogoCount(): number {
  return cachedEntries.length;
}
