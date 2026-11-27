import {
  maskCedula,
  normalizeCedulaInput,
} from "../../sigefanb/military-assets";
import { maskLegacyCedulaEmailsInString } from "../../utils/internal-email";

export type KnownCedulaMap = Map<string, "V" | "E">;

/**
 * Construye el mapa de cédulas conocidas (6 a 10 dígitos) a su nacionalidad.
 */
export function collectKnownCedulas(
  rows: ReadonlyArray<{ cedula: string; nacionalidad?: string | null }>,
): KnownCedulaMap {
  const map: KnownCedulaMap = new Map();
  for (const row of rows) {
    const normalized = normalizeCedulaInput(row.cedula);
    if (!normalized || normalized.length < 6 || normalized.length > 10) {
      continue;
    }
    const nac = row.nacionalidad?.trim().toUpperCase() === "E" ? "E" : "V";
    const existing = map.get(normalized);
    if (!existing || nac === "E") {
      map.set(normalized, nac);
    }
  }
  return map;
}

const KNOWN_CEDULA_TEXT_PATTERN =
  /(?<![0-9A-Za-z•])(?:([VvEe])-?)?(\d{1,3}(?:\.\d{3}){1,2}|\d{6,9})(?![0-9A-Za-z])/g;

/**
 * Enmascara correos internos legados y apariciones de cédulas conocidas en un texto.
 */
export function maskKnownCedulasInString(
  value: string,
  knownCedulas: ReadonlyMap<string, "V" | "E">,
  domains: readonly string[],
): string {
  if (!value) return value;

  let next = maskLegacyCedulaEmailsInString(value, process.env, domains);
  next = next.replace(
    /\/api\/sigefanb\/foto\/\d+/g,
    "/api/sigefanb/foto/[redacted]",
  );

  if (knownCedulas.size === 0) {
    return next;
  }

  return next.replace(
    KNOWN_CEDULA_TEXT_PATTERN,
    (fullMatch, rawPrefix: string | undefined, rawDigits: string) => {
      const digits = rawDigits.replace(/\./g, "");
      if (digits.length < 6 || digits.length > 9) {
        return fullMatch;
      }
      const knownNac = knownCedulas.get(digits);
      if (!knownNac) {
        return fullMatch;
      }
      const prefix = rawPrefix ? rawPrefix.toUpperCase() : knownNac;
      return `${prefix}-••••${digits.slice(-4)}`;
    },
  );
}

function maskMetadataValue(
  value: unknown,
  knownCedulas: ReadonlyMap<string, "V" | "E">,
  domains: readonly string[],
  keyName?: string,
): unknown {
  if (typeof value === "string") {
    if (keyName && /cedula/i.test(keyName)) {
      const normalized = normalizeCedulaInput(value);
      if (normalized) {
        const nac = /^[Ee]/.test(value.trim())
          ? "E"
          : (knownCedulas.get(normalized) ?? "V");
        return maskCedula(normalized, nac);
      }
    }
    return maskKnownCedulasInString(value, knownCedulas, domains);
  }

  if (Array.isArray(value)) {
    return value.map((item) => maskMetadataValue(item, knownCedulas, domains));
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        maskMetadataValue(v, knownCedulas, domains, k),
      ]),
    );
  }

  return value;
}

/**
 * Enmascara cédulas conocidas y correos internos legados dentro de `metadata` de auditoría.
 */
export function maskAuditMetadataRecord(
  metadata: Record<string, unknown> | null,
  knownCedulas: ReadonlyMap<string, "V" | "E">,
  domains: readonly string[],
): { changed: boolean; value: Record<string, unknown> | null } {
  if (!metadata) {
    return { changed: false, value: null };
  }
  const masked = maskMetadataValue(metadata, knownCedulas, domains) as Record<
    string,
    unknown
  >;
  const changed = JSON.stringify(masked) !== JSON.stringify(metadata);
  return { changed, value: masked };
}
