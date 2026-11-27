import { describe, expect, it } from "vite-plus/test";
import { composeDiscursoSystemPrompt } from "./extractor-llm";

describe("discurso/extractor-llm prompt dinámico", () => {
  it("usa un prompt y ejemplos genéricos neutros cuando no hay overrides ni catálogos", () => {
    const prompt = composeDiscursoSystemPrompt({});
    expect(prompt).toContain("Devuelve únicamente JSON válido");
    expect(prompt).toContain("Dirección de Planificación");
    expect(prompt).not.toMatch(
      /FANB|SIGEFANB|MPPD|Ejército|Armada|Rodríguez|González/i,
    );
  });

  it("inyecta dinámicamente grandes unidades, componentes y grados desde catálogos", () => {
    const prompt = composeDiscursoSystemPrompt({
      promptSistema: "Instrucciones personalizadas de prueba.",
      ejemplos: "Ejemplo personalizado.",
      catalogos: {
        grandesUnidades: [
          { sigla: "U1", nombre: "Unidad Uno" },
          { sigla: "U2", nombre: "Unidad Dos" },
        ],
        componentes: [{ codigo: "C1", nombre: "Componente Uno" }],
        grados: [{ nombre: "Director General", abreviatura: "Dir. Gral." }],
      },
    });

    expect(prompt).toContain("Instrucciones personalizadas de prueba.");
    expect(prompt).toContain(
      "Siglas de grandes unidades activas: U1 (Unidad Uno), U2 (Unidad Dos).",
    );
    expect(prompt).toContain(
      "Códigos de componentes/dependencias: C1 (Componente Uno).",
    );
    expect(prompt).toContain(
      "Catálogo de grados/cargos registrados: Director General (Dir. Gral.).",
    );
    expect(prompt).toContain("Ejemplo personalizado.");
  });
});
