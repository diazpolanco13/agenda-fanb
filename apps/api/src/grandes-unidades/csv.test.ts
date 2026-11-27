import { describe, expect, it } from "vite-plus/test";
import {
  normalizeCsvHeader,
  parseCsvBoolean,
  parseCsvOptionalInt,
  parseCsvText,
  pickCsvField,
} from "./csv";

describe("normalizeCsvHeader", () => {
  it("strips BOM, accents, spaces and punctuation", () => {
    expect(normalizeCsvHeader("\uFEFFCuenta como cumplido")).toBe(
      "cuenta_como_cumplido",
    );
    expect(normalizeCsvHeader(" Descripción ")).toBe("descripcion");
    expect(normalizeCsvHeader("Porcentaje-por-defecto")).toBe(
      "porcentaje_por_defecto",
    );
  });
});

describe("parseCsvText", () => {
  it("parses comma-separated CSV with quoted commas and escaped quotes", () => {
    const csv = [
      "Nombre,Sigla,Color,Orden",
      '"Unidad ""Central"", Norte",UC,#1E3A5F,1',
      "Unidad Sur,US,#4B5D3A,2",
    ].join("\n");

    const parsed = parseCsvText(csv);
    expect(parsed.headers).toEqual(["nombre", "sigla", "color", "orden"]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toEqual({
      lineNumber: 2,
      record: {
        nombre: 'Unidad "Central", Norte',
        sigla: "UC",
        color: "#1E3A5F",
        orden: "1",
      },
    });
    expect(parsed.rows[1]?.record.sigla).toBe("US");
  });

  it("auto-detects semicolon delimiter and skips blank lines", () => {
    const csv = [
      "\uFEFFnombre;color;cuenta como cumplido;orden",
      "",
      "Pendiente;#64748B;no;1",
      "Cumplida;#16A34A;sí;2",
    ].join("\r\n");

    const parsed = parseCsvText(csv);
    expect(parsed.headers).toEqual([
      "nombre",
      "color",
      "cuenta_como_cumplido",
      "orden",
    ]);
    expect(parsed.rows).toHaveLength(2);
    expect(parseCsvBoolean(parsed.rows[0]?.record.cuenta_como_cumplido)).toBe(
      false,
    );
    expect(parseCsvBoolean(parsed.rows[1]?.record.cuenta_como_cumplido)).toBe(
      true,
    );
    expect(parseCsvOptionalInt(parsed.rows[1]?.record.orden)).toBe(2);
  });

  it("resolves alias fields cleanly", () => {
    const record = { eje_de_accion: "Eje 1", objetivo_estrategico: "Obj 1" };
    expect(pickCsvField(record, ["eje", "eje_accion", "eje_de_accion"])).toBe(
      "Eje 1",
    );
    expect(pickCsvField(record, ["objetivo", "objetivo_estrategico"])).toBe(
      "Obj 1",
    );
    expect(parseCsvOptionalInt("abc")).toBeNull();
    expect(parseCsvOptionalInt("")).toBeNull();
  });
});
