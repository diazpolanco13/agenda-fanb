import { describe, expect, it } from "vite-plus/test";
import {
  normalizeSigefanbRankCode,
  resolveCargoDistinto,
  resolveGradoLimpio,
} from "./grado-cargo";

const CATALOGO = [
  {
    nombre: "Teniente Coronel",
    nombreNormalizado: "teniente coronel",
    abreviatura: "Tcnel.",
  },
  {
    nombre: "Mayor General",
    nombreNormalizado: "mayor general",
    abreviatura: "M/G",
  },
];

describe("grado-cargo", () => {
  it("normalizes raw SIGEFANB rank codes with single-letter or numeric prefix", () => {
    expect(normalizeSigefanbRankCode("F TENIENTE CORONEL")).toBe(
      "TENIENTE CORONEL",
    );
    expect(normalizeSigefanbRankCode("04 GENERAL DIVISION")).toBe(
      "GENERAL DE DIVISION",
    );
  });

  it("resolves clean rank name from institutional catalog without raw prefix", () => {
    expect(resolveGradoLimpio("F TENIENTE CORONEL", { grados: CATALOGO })).toBe(
      "Teniente Coronel",
    );
    expect(resolveGradoLimpio("mayor general", { grados: CATALOGO })).toBe(
      "Mayor General",
    );
  });

  it("suppresses cargo when it duplicates the rank (raw or clean) and preserves real functional cargo", () => {
    expect(
      resolveCargoDistinto("F TENIENTE CORONEL", "Teniente Coronel", {
        grados: CATALOGO,
      }),
    ).toBeNull();
    expect(
      resolveCargoDistinto("Teniente Coronel", "Teniente Coronel", {
        grados: CATALOGO,
      }),
    ).toBeNull();
    expect(
      resolveCargoDistinto("Comandante de Base", "Teniente Coronel", {
        grados: CATALOGO,
      }),
    ).toBe("Comandante de Base");
  });
});
