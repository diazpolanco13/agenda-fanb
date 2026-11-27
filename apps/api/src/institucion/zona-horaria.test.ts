import { afterEach, describe, expect, it } from "vite-plus/test";
import { AJUSTE_CLAVES } from "./defaults";
import {
  getCachedDefaultTimeZone,
  getDefaultTimeZone,
  getYearInTimeZone,
  invalidateDefaultTimeZoneCache,
  resolveEnvFallbackTimeZone,
  resolveTimeZoneFromMap,
  setDefaultTimeZoneForTest,
} from "./zona-horaria";

describe("institucion/zona-horaria", () => {
  const originalAgendaTz = process.env.AGENDA_TZ;

  afterEach(() => {
    setDefaultTimeZoneForTest(null);
    invalidateDefaultTimeZoneCache();
    if (originalAgendaTz === undefined) {
      delete process.env.AGENDA_TZ;
    } else {
      process.env.AGENDA_TZ = originalAgendaTz;
    }
  });

  it("resuelve respaldo de entorno AGENDA_TZ y cae en UTC si falta o es inválida", () => {
    delete process.env.AGENDA_TZ;
    expect(resolveEnvFallbackTimeZone()).toBe("UTC");

    process.env.AGENDA_TZ = "America/Bogota";
    expect(resolveEnvFallbackTimeZone()).toBe("America/Bogota");

    process.env.AGENDA_TZ = "Zona/Invalida";
    expect(resolveEnvFallbackTimeZone()).toBe("UTC");
  });

  it("prioriza institucion.zona_horaria > parte_diario.zona_horaria > AGENDA_TZ > UTC", () => {
    process.env.AGENDA_TZ = "Europe/Madrid";

    expect(
      resolveTimeZoneFromMap(
        new Map([
          [AJUSTE_CLAVES.INSTITUCION_ZONA_HORARIA, "America/Bogota"],
          [AJUSTE_CLAVES.PARTE_DIARIO_ZONA_HORARIA, "America/Lima"],
        ]),
      ),
    ).toBe("America/Bogota");

    expect(
      resolveTimeZoneFromMap(
        new Map([
          [AJUSTE_CLAVES.INSTITUCION_ZONA_HORARIA, "No/Existe"],
          [AJUSTE_CLAVES.PARTE_DIARIO_ZONA_HORARIA, "America/Lima"],
        ]),
      ),
    ).toBe("America/Lima");

    expect(resolveTimeZoneFromMap(new Map())).toBe("Europe/Madrid");

    delete process.env.AGENDA_TZ;
    expect(resolveTimeZoneFromMap(new Map())).toBe("UTC");
  });

  it("usa la zona en caché/override y calcula el año calendario según la zona", async () => {
    setDefaultTimeZoneForTest("Etc/GMT+4");
    expect(await getDefaultTimeZone()).toBe("Etc/GMT+4");
    expect(getCachedDefaultTimeZone()).toBe("Etc/GMT+4");

    // 2026-01-01T03:30:00Z es 2025-12-31 23:30 en UTC-4, pero 2026 en UTC
    const boundary = new Date("2026-01-01T03:30:00Z");
    expect(getYearInTimeZone(boundary)).toBe(2025);
    expect(getYearInTimeZone(boundary, "UTC")).toBe(2026);
  });
});
