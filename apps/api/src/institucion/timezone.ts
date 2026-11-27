import { DEFAULT_DAILY_BRIEF_TZ, isValidTimeZone } from "./defaults";

const DAY_MS = 24 * 60 * 60 * 1000;

export function resolveSafeTimeZone(timeZone?: string | null): string {
  const candidate = timeZone?.trim();
  if (candidate && isValidTimeZone(candidate)) {
    return candidate;
  }
  return DEFAULT_DAILY_BRIEF_TZ;
}

export function getDateKeyInTimeZone(
  date: Date = new Date(),
  timeZone?: string | null,
): string {
  const tz = resolveSafeTimeZone(timeZone);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatLongDateInTimeZone(
  date: Date = new Date(),
  timeZone?: string | null,
): string {
  const tz = resolveSafeTimeZone(timeZone);
  const formatted = new Intl.DateTimeFormat("es-VE", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  return formatted.charAt(0).toLocaleUpperCase("es-VE") + formatted.slice(1);
}

export function getLocalHourMinuteInTimeZone(
  date: Date = new Date(),
  timeZone?: string | null,
): { hour: number; minute: number; dateKey: string } {
  const tz = resolveSafeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  const year = lookup("year");
  const month = lookup("month");
  const day = lookup("day");
  const hour = Number.parseInt(lookup("hour"), 10) % 24;
  const minute = Number.parseInt(lookup("minute"), 10);

  return {
    hour: Number.isFinite(hour) ? hour : 0,
    minute: Number.isFinite(minute) ? minute : 0,
    dateKey: `${year}-${month}-${day}`,
  };
}

/**
 * Calcula los límites [startToday, endToday) en UTC correspondientes al día calendario
 * de `now` en la zona horaria IANA indicada (sin offsets fijos).
 */
export function getDayBoundsInTimeZone(
  now: Date = new Date(),
  timeZone?: string | null,
): { dateKey: string; startToday: Date; endToday: Date } {
  const tz = resolveSafeTimeZone(timeZone);
  const dateKey = getDateKeyInTimeZone(now, tz);
  const [yStr, mStr, dStr] = dateKey.split("-");
  const y = Number.parseInt(yStr ?? "1970", 10);
  const m = Number.parseInt(mStr ?? "1", 10);
  const d = Number.parseInt(dStr ?? "1", 10);

  // Aproximación inicial UTC medianoche; luego ajustamos por el desfase real de `tz`.
  const approxMidnightUtc = Date.UTC(y, m - 1, d, 0, 0, 0);
  const { hour, minute } = getLocalHourMinuteInTimeZone(
    new Date(approxMidnightUtc),
    tz,
  );
  const localKeyAtApprox = getDateKeyInTimeZone(
    new Date(approxMidnightUtc),
    tz,
  );

  let offsetMinutes = hour * 60 + minute;
  if (localKeyAtApprox < dateKey) {
    // La zona horaria está detrás de UTC (ej. UTC-4 -> 20:00 del día anterior)
    offsetMinutes -= 24 * 60;
  } else if (localKeyAtApprox > dateKey) {
    // La zona horaria está delante de UTC
    offsetMinutes += 0;
  }

  const startMs = approxMidnightUtc - offsetMinutes * 60_000;
  return {
    dateKey,
    startToday: new Date(startMs),
    endToday: new Date(startMs + DAY_MS),
  };
}
