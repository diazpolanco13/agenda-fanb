import { maskCedula } from "../../sigefanb/military-assets";
import { maskLegacyCedulaEmailsInString } from "../../utils/internal-email";

const SECRET_KEY = /password|secret|token|api_?key|^key$|cookie/i;
const CEDULA_KEY = /cedula/i;
const MAX_DEPTH = 4;

function sanitizeStringValue(value: string): string {
  const withoutFoto = value.replace(
    /\/api\/sigefanb\/foto\/\d+/g,
    "/api/sigefanb/foto/[redacted]",
  );
  return maskLegacyCedulaEmailsInString(withoutFoto);
}

/**
 * Enmascara cédulas o correos internos legados en etiquetas de destino o actor en bitácora.
 */
export function sanitizeAuditTargetLabel(
  label: string | null | undefined,
): string | null {
  if (label === null || label === undefined) return null;
  const trimmed = label.trim();
  if (!trimmed) return null;
  return sanitizeStringValue(trimmed);
}

/**
 * Callers never pass credentials, but metadata is permanent: drop any key that
 * looks like one so a future mistake cannot write a secret into the log.
 */
export function sanitizeAuditMetadata(value: unknown, depth = 0): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    return sanitizeStringValue(value);
  }
  if (Array.isArray(value)) {
    return depth >= MAX_DEPTH
      ? []
      : value.map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (depth >= MAX_DEPTH) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, item]) => !SECRET_KEY.test(key) && item !== undefined)
      .map(([key, item]) => {
        if (CEDULA_KEY.test(key) && typeof item === "string") {
          return [key, maskCedula(item)];
        }
        return [key, sanitizeAuditMetadata(item, depth + 1)];
      }),
  );
}
