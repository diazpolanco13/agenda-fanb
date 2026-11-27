import { rankInsignia, restoreRankDe } from "@/lib/military-assets";
import {
  type GradoCatalogoEntry,
  useInstitucionStore,
} from "@/store/institucion";

function foldForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\.+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const LOWERCASE_WORDS = new Set(["de", "del", "la", "las", "los", "y", "en"]);

function toSpanishTitleCase(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      const lower = word.toLocaleLowerCase("es-VE");
      if (index > 0 && LOWERCASE_WORDS.has(lower)) return lower;
      return lower.charAt(0).toLocaleUpperCase("es-VE") + lower.slice(1);
    })
    .join(" ");
}

/**
 * Normaliza un código crudo de cargo/grado SIGEFANB (por ejemplo `"F TENIENTE CORONEL"`
 * o `"04 CORONEL"`) eliminando prefijos de nómina/clasificación y restaurando
 * preposiciones (`GENERAL DIVISION` -> `GENERAL DE DIVISION`).
 */
export function normalizeSigefanbRankCode(value: string): string {
  const upper = value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
  const stripped = upper
    .replace(/^[A-Z] /, "")
    .replace(/^\d{1,2} /, "")
    .replace(/ (?:TIEMPO PARCIAL|TP)$/, "")
    .trim();
  return restoreRankDe(stripped);
}

function findInGradoCatalogo(
  raw: string,
  grados?: ReadonlyArray<GradoCatalogoEntry>,
): GradoCatalogoEntry | null {
  const catalog = grados ?? useInstitucionStore.getState().grados ?? [];
  if (catalog.length === 0) return null;

  const candidates = new Set([
    foldForMatch(raw),
    foldForMatch(normalizeSigefanbRankCode(raw)),
  ]);
  candidates.delete("");

  for (const entry of catalog) {
    const keys = [
      foldForMatch(entry.nombreNormalizado || entry.nombre),
      foldForMatch(entry.nombre),
      foldForMatch(entry.abreviatura),
    ];
    if (keys.some((key) => key && candidates.has(key))) {
      return entry;
    }
  }

  return null;
}

export type ResolveGradoOptions = {
  grados?: ReadonlyArray<GradoCatalogoEntry>;
  componente?: string | null;
  unidad?: string | null;
};

/**
 * Resuelve la jerarquía o grado limpio desde el catálogo institucional (`grado_catalogo`)
 * o, en su defecto, desde el reconocedor de insignias FANB, evitando mostrar
 * códigos crudos con prefijo SIGEFANB (ej. `"F TENIENTE CORONEL"` -> `"Teniente Coronel"`).
 */
export function resolveGradoLimpio(
  rawGrado: string | null | undefined,
  options: ResolveGradoOptions = {},
): string | null {
  const raw = rawGrado?.trim();
  if (!raw) return null;

  const catalogMatch = findInGradoCatalogo(raw, options.grados);
  if (catalogMatch) {
    return catalogMatch.nombre;
  }

  const insignia = rankInsignia(raw, options.componente, options.unidad);
  if (insignia) {
    const byInsignia = findInGradoCatalogo(insignia.name, options.grados);
    return byInsignia ? byInsignia.nombre : insignia.name;
  }

  const normalized = normalizeSigefanbRankCode(raw);
  const rawUpper = raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
  if (normalized && normalized !== rawUpper) {
    return toSpanishTitleCase(normalized);
  }

  return raw;
}

/**
 * Devuelve el cargo funcional solo cuando es distinto del grado militar.
 * Si el campo `cargo` contiene únicamente un grado (crudo como `"F TENIENTE CORONEL"`
 * o ya limpio como `"Teniente Coronel"`), devuelve `null` para no repetirlo.
 */
export function resolveCargoDistinto(
  rawCargo: string | null | undefined,
  gradoLimpio: string | null | undefined,
  options: ResolveGradoOptions = {},
): string | null {
  const raw = rawCargo?.trim();
  if (!raw) return null;

  if (findInGradoCatalogo(raw, options.grados)) {
    return null;
  }

  if (rankInsignia(raw, options.componente, options.unidad)) {
    return null;
  }

  if (gradoLimpio) {
    const cleanGradoKey = foldForMatch(gradoLimpio);
    const cargoKey = foldForMatch(raw);
    const normalizedCargoKey = foldForMatch(normalizeSigefanbRankCode(raw));
    if (
      cargoKey === cleanGradoKey ||
      (normalizedCargoKey && normalizedCargoKey === cleanGradoKey)
    ) {
      return null;
    }
  }

  return raw;
}
