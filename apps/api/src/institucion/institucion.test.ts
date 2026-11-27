import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  abreviarGrado,
  setGradoCatalogoEntries,
  shortDisplayName,
} from "../executive/rank-abbrev";
import { shouldRunDailyBriefNow } from "../parte-diario/delivery";
import { DEFAULT_PUBLIC_INSTITUCION } from "./defaults";
import {
  parseEscalationLevelsValue,
  resolveSafeDefaultWorkspaceRole,
} from "./service";
import { getDateKeyInTimeZone, getDayBoundsInTimeZone } from "./timezone";

describe("institucion/configuracion y catálogos", () => {
  afterEach(() => {
    setGradoCatalogoEntries([]);
  });

  it("usa fallbacks neutros sin textos fijos de ninguna institución", () => {
    expect(DEFAULT_PUBLIC_INSTITUCION.nombreApp).toBe("Agenda");
    expect(DEFAULT_PUBLIC_INSTITUCION.nombreInstitucion).toBe("");
    expect(DEFAULT_PUBLIC_INSTITUCION.parteDiarioZonaHoraria).toBe("UTC");
  });

  it("ordena y filtra niveles de escalamiento configurables", () => {
    const levels = parseEscalationLevelsValue([
      {
        id: "n2",
        clave: "t48",
        nombre: "Crítico 48h",
        horasTrasVencimiento: 48,
        rolesDestinatarios: ["direccion"],
        orden: 2,
        activo: true,
      },
      {
        id: "n1",
        clave: "t0",
        nombre: "Inicial",
        horasTrasVencimiento: 0,
        rolesDestinatarios: ["coordinacion"],
        orden: 1,
        activo: true,
      },
    ]);

    expect(levels.map((l) => l.clave)).toEqual(["t0", "t48"]);
    expect(levels[0]?.rolesDestinatarios).toEqual(["coordinacion"]);
  });

  it("evalúa ventana horaria del parte diario según hora y zona horaria configuradas", () => {
    // 10:35 UTC = 06:35 en America/Caracas (-04:00)
    const now = new Date("2026-11-26T10:35:00.000Z");
    expect(
      shouldRunDailyBriefNow(now, {
        activo: true,
        hora: "06:30",
        zonaHoraria: "America/Caracas",
      }),
    ).toEqual({
      shouldRun: true,
      dateKey: "2026-11-26",
      timeZone: "America/Caracas",
    });

    // Fuera de la ventana (06:00 UTC != 06:30 UTC)
    expect(
      shouldRunDailyBriefNow(new Date("2026-11-26T06:00:00.000Z"), {
        activo: true,
        hora: "06:30",
        zonaHoraria: "UTC",
      }).shouldRun,
    ).toBe(false);

    // Desactivado
    expect(
      shouldRunDailyBriefNow(now, {
        activo: false,
        hora: "06:30",
        zonaHoraria: "America/Caracas",
      }).shouldRun,
    ).toBe(false);
  });

  it("calcula límites diarios exactos para distintas zonas horarias IANA", () => {
    const caracasBounds = getDayBoundsInTimeZone(
      new Date("2026-11-26T10:00:00.000Z"),
      "America/Caracas",
    );
    expect(caracasBounds.dateKey).toBe("2026-11-26");
    expect(caracasBounds.startToday.toISOString()).toBe(
      "2026-11-26T04:00:00.000Z",
    );
    expect(caracasBounds.endToday.toISOString()).toBe(
      "2026-11-27T04:00:00.000Z",
    );

    expect(
      getDateKeyInTimeZone(new Date("2026-11-26T02:00:00.000Z"), "UTC"),
    ).toBe("2026-11-26");
  });

  it("resuelve abreviaturas de grados desde el catálogo en memoria", () => {
    setGradoCatalogoEntries([
      {
        nombre: "Coronel",
        nombreNormalizado: "coronel",
        abreviatura: "Cnel.",
      },
      {
        nombre: "Mayor General",
        nombreNormalizado: "mayor general",
        abreviatura: "M/G",
      },
    ]);

    expect(abreviarGrado("Coronel")).toBe("Cnel.");
    expect(abreviarGrado("Mayor General")).toBe("M/G");
    expect(shortDisplayName("Cnel. Carlos Eduardo Pérez")).toBe(
      "Carlos Eduardo",
    );
  });

  it("restringe el rol de espacio por defecto a roles seguros sin privilegios directivos", () => {
    expect(resolveSafeDefaultWorkspaceRole("member")).toBe("member");
    expect(resolveSafeDefaultWorkspaceRole("responsable")).toBe("responsable");
    expect(resolveSafeDefaultWorkspaceRole("viewer")).toBe("viewer");
    expect(resolveSafeDefaultWorkspaceRole("ministro")).toBe("member");
    expect(resolveSafeDefaultWorkspaceRole("jefe_despacho")).toBe("member");
    expect(resolveSafeDefaultWorkspaceRole("admin")).toBe("member");
    expect(resolveSafeDefaultWorkspaceRole("owner")).toBe("member");
    expect(resolveSafeDefaultWorkspaceRole("")).toBe("member");
  });
});
