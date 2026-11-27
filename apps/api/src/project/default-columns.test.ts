import { describe, expect, it } from "vite-plus/test";
import { getDefaultProjectColumns } from "./default-columns";

describe("getDefaultProjectColumns", () => {
  it("devuelve columnas en español por defecto y para locales es*", () => {
    for (const locale of [
      undefined,
      null,
      "",
      "es",
      "es-VE",
      "es-ES,es;q=0.9,en;q=0.8",
    ]) {
      const cols = getDefaultProjectColumns(locale);
      expect(cols.map((c) => c.name)).toEqual([
        "Por hacer",
        "En progreso",
        "En revisión",
        "Hecho",
      ]);
      expect(cols.map((c) => c.slug)).toEqual([
        "to-do",
        "in-progress",
        "in-review",
        "done",
      ]);
      expect(cols.map((c) => c.isFinal)).toEqual([false, false, false, true]);
    }
  });

  it("devuelve columnas en inglés cuando el idioma principal es en*", () => {
    for (const locale of ["en", "en-US", "en-GB,en;q=0.9,es;q=0.5"]) {
      const cols = getDefaultProjectColumns(locale);
      expect(cols.map((c) => c.name)).toEqual([
        "To Do",
        "In Progress",
        "In Review",
        "Done",
      ]);
      expect(cols.map((c) => c.slug)).toEqual([
        "to-do",
        "in-progress",
        "in-review",
        "done",
      ]);
      expect(cols.map((c) => c.isFinal)).toEqual([false, false, false, true]);
    }
  });
});
