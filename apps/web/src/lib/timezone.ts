import { useInstitucionStore } from "@/store/institucion";

export const AGENDA_TIMEZONE_STORAGE_KEY = "agenda.timezone";
export const DEFAULT_FALLBACK_TIMEZONE = "UTC";

const FALLBACK_IANA_ZONES = [
  "UTC",
  "America/Bogota",
  "America/Buenos_Aires",
  "America/Lima",
  "America/Mexico_City",
  "America/New_York",
  "America/Panama",
  "America/Santiago",
  "America/Santo_Domingo",
  "Europe/Madrid",
] as const;

export function isValidIanaTimeZone(tz: string | null | undefined): boolean {
  const candidate = tz?.trim();
  if (!candidate) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return true;
  } catch {
    return false;
  }
}

export function getEffectiveInstitucionTimeZone(): string {
  const state = useInstitucionStore.getState();
  if (isValidIanaTimeZone(state.zonaHoraria)) {
    return state.zonaHoraria.trim();
  }
  if (isValidIanaTimeZone(state.parteDiarioZonaHoraria)) {
    return state.parteDiarioZonaHoraria.trim();
  }
  return DEFAULT_FALLBACK_TIMEZONE;
}

export function getAppTimeZone(): string {
  try {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(AGENDA_TIMEZONE_STORAGE_KEY);
      if (saved && isValidIanaTimeZone(saved)) {
        return saved.trim();
      }
    }
  } catch {
    // Ignore storage access failures in restricted contexts.
  }
  return getEffectiveInstitucionTimeZone();
}

export function getAvailableIanaTimeZones(
  currentValue?: string | null,
): string[] {
  const intlWithSupported = Intl as typeof Intl & {
    supportedValuesOf?: (key: "timeZone") => string[];
  };
  let zones: string[] = [];
  try {
    if (typeof intlWithSupported.supportedValuesOf === "function") {
      zones = intlWithSupported.supportedValuesOf("timeZone");
    }
  } catch {
    zones = [];
  }

  const set = new Set<string>(zones.length > 0 ? zones : FALLBACK_IANA_ZONES);
  set.add("UTC");
  if (currentValue && isValidIanaTimeZone(currentValue)) {
    set.add(currentValue.trim());
  }

  return Array.from(set).sort((a, b) => {
    if (a === "UTC") return -1;
    if (b === "UTC") return 1;
    return a.localeCompare(b, "en");
  });
}

export function formatTimeZoneOptionLabel(
  timeZone: string,
  referenceDate: Date = new Date(),
): string {
  if (timeZone === "UTC") return "UTC (UTC+0)";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(referenceDate);
    const rawOffset =
      parts.find((part) => part.type === "timeZoneName")?.value ?? "";
    if (!rawOffset) return timeZone;
    const normalized =
      rawOffset === "GMT" ? "UTC+0" : rawOffset.replace(/^GMT/, "UTC");
    return `${timeZone} (${normalized})`;
  } catch {
    return timeZone;
  }
}
