import { AJUSTE_CLAVES, isValidTimeZone } from "./defaults";
import { getRawAjustesMap } from "./service";

const CACHE_TTL_MS = 5_000;

let cachedTimeZone: { value: string; expiresAt: number } | null = null;
let inflightPromise: Promise<string> | null = null;
let testTimeZoneOverride: string | null = null;

/**
 * Resuelve la zona horaria por defecto desde variables de entorno (`AGENDA_TZ`)
 * con respaldo final neutro en `"UTC"`.
 */
export function resolveEnvFallbackTimeZone(): string {
  const envTz = process.env.AGENDA_TZ?.trim();
  if (envTz && isValidTimeZone(envTz)) {
    return envTz;
  }
  return "UTC";
}

/**
 * Resuelve la zona horaria efectiva a partir del mapa de `ajuste_institucional`:
 * 1) `institucion.zona_horaria`
 * 2) `parte_diario.zona_horaria` (compatibilidad con configuraciones previas)
 * 3) `process.env.AGENDA_TZ`
 * 4) `"UTC"`
 */
export function resolveTimeZoneFromMap(
  map: ReadonlyMap<string, unknown>,
): string {
  const candidates = [
    map.get(AJUSTE_CLAVES.INSTITUCION_ZONA_HORARIA),
    map.get(AJUSTE_CLAVES.PARTE_DIARIO_ZONA_HORARIA),
  ];

  for (const raw of candidates) {
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (trimmed && isValidTimeZone(trimmed)) {
        return trimmed;
      }
    }
  }

  return resolveEnvFallbackTimeZone();
}

export function invalidateDefaultTimeZoneCache(): void {
  cachedTimeZone = null;
  inflightPromise = null;
}

export function setDefaultTimeZoneForTest(timeZone: string | null): void {
  if (timeZone === null) {
    testTimeZoneOverride = null;
    invalidateDefaultTimeZoneCache();
    return;
  }
  const trimmed = timeZone.trim();
  if (!isValidTimeZone(trimmed)) {
    throw new Error(`Zona horaria IANA inválida para prueba: ${timeZone}`);
  }
  testTimeZoneOverride = trimmed;
  cachedTimeZone = { value: trimmed, expiresAt: Date.now() + CACHE_TTL_MS };
}

/**
 * Lee la zona horaria institucional activa desde `ajuste_institucional`
 * con caché corta en memoria y respaldo `AGENDA_TZ` -> `"UTC"`.
 */
export async function getDefaultTimeZone(
  workspaceId?: string | null,
): Promise<string> {
  if (testTimeZoneOverride) {
    return testTimeZoneOverride;
  }

  const now = Date.now();
  if (!workspaceId && cachedTimeZone && cachedTimeZone.expiresAt > now) {
    return cachedTimeZone.value;
  }

  if (!workspaceId) {
    if (!inflightPromise) {
      inflightPromise = getRawAjustesMap()
        .then((map) => {
          const resolved = resolveTimeZoneFromMap(map);
          cachedTimeZone = {
            value: resolved,
            expiresAt: Date.now() + CACHE_TTL_MS,
          };
          return resolved;
        })
        .catch(() => resolveEnvFallbackTimeZone())
        .finally(() => {
          inflightPromise = null;
        });
    }
    return inflightPromise;
  }

  try {
    const map = await getRawAjustesMap(workspaceId);
    return resolveTimeZoneFromMap(map);
  } catch {
    return resolveEnvFallbackTimeZone();
  }
}

/**
 * Acceso síncrono a la última zona horaria institucional cargada en caché,
 * con respaldo `AGENDA_TZ` -> `"UTC"`.
 */
export function getCachedDefaultTimeZone(): string {
  if (testTimeZoneOverride) {
    return testTimeZoneOverride;
  }
  if (cachedTimeZone?.value && isValidTimeZone(cachedTimeZone.value)) {
    return cachedTimeZone.value;
  }
  return resolveEnvFallbackTimeZone();
}

export async function warmupDefaultTimeZone(): Promise<string> {
  return getDefaultTimeZone();
}

/**
 * Obtiene el año calendario vigente en la zona horaria indicada o en la
 * zona horaria institucional activa.
 */
export function getYearInTimeZone(
  date: Date = new Date(),
  timeZone?: string | null,
): number {
  const candidate = timeZone?.trim();
  const tz =
    candidate && isValidTimeZone(candidate)
      ? candidate
      : getCachedDefaultTimeZone();
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
  }).format(date);
  const parsed = Number.parseInt(formatted, 10);
  return Number.isFinite(parsed) ? parsed : date.getUTCFullYear();
}
