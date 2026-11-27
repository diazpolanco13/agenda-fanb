import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { PersonaNombre } from "@/components/shared/persona-nombre";
import { useInstitucionStore } from "@/store/institucion";
import { abbreviateGrado, formatPersonaNombre } from "./persona-nombre";

const SAMPLE_CATALOGO = [
  {
    nombre: "Mayor General",
    nombreNormalizado: "mayor general",
    abreviatura: "M/G",
  },
  {
    nombre: "Coronel",
    nombreNormalizado: "coronel",
    abreviatura: "Cnel.",
  },
  {
    nombre: "Primer Teniente",
    nombreNormalizado: "primer teniente",
    abreviatura: "Ptte.",
  },
  {
    nombre: "Teniente de Navío",
    nombreNormalizado: "teniente de navio",
    abreviatura: "T/N",
  },
];

describe("formatPersonaNombre", () => {
  beforeEach(() => {
    useInstitucionStore.setState({ grados: SAMPLE_CATALOGO });
  });

  afterEach(() => {
    cleanup();
    useInstitucionStore.setState({ grados: [] });
  });

  it("abbreviates rank from the institutional catalog and formats 'Apellidos, Nombres'", () => {
    const res = formatPersonaNombre({
      grado: "Coronel",
      apellidos: "Ramirez Medina",
      nombres: "Antonio Jose",
      cedula: "V-11.028.144",
    });

    expect(res.gradoAbrev).toBe("Cnel.");
    expect(res.apellidosNombre).toBe("Ramirez Medina, Antonio Jose");
    expect(res.display).toBe("Cnel. Ramirez Medina, Antonio Jose");
    expect(res.prefix).toBe("Cnel. Ramirez Medina");
    expect(res.suffix).toBe(", Antonio Jose");
  });

  it("handles Mayor General and accented/case-insensitive rank catalog matches", () => {
    expect(abbreviateGrado("MAYOR GENERAL")).toBe("M/G");
    expect(abbreviateGrado("teniente de navio")).toBe("T/N");

    const res = formatPersonaNombre({
      grado: "Mayor General",
      apellidos: "Sulbaran Quintero",
      nombres: "Juan Ernesto",
    });
    expect(res.display).toBe("M/G Sulbaran Quintero, Juan Ernesto");
  });

  it("formats separated apellidos and nombres even without grade", () => {
    const res = formatPersonaNombre({
      grado: null,
      apellidos: "Becerra Hernandez",
      nombres: "Sila Victoria",
      cedula: "V-22.210.430",
    });
    expect(res.gradoAbrev).toBeNull();
    expect(res.display).toBe("Becerra Hernandez, Sila Victoria");
  });

  it("does not reorder plain account users without cedula", () => {
    const res = formatPersonaNombre({
      nombreCompleto: "Administrador Despacho Ministerial",
      tieneCedula: false,
    });
    expect(res.display).toBe("Administrador Despacho Ministerial");
    expect(res.prefix).toBe("Administrador Despacho Ministerial");
    expect(res.suffix).toBe("");
  });

  it("avoids fragile heuristics when only nombreCompleto is provided without comma", () => {
    const res = formatPersonaNombre({
      grado: "Primer Teniente",
      nombreCompleto: "Sila Victoria Becerra Hernandez",
      cedula: "V-22.210.430",
    });
    expect(res.display).toBe("Ptte. Sila Victoria Becerra Hernandez");

    const alreadyComma = formatPersonaNombre({
      grado: "Coronel",
      nombreCompleto: "Ramirez Medina, Antonio Jose",
      cedula: "V-11.028.144",
    });
    expect(alreadyComma.display).toBe("Cnel. Ramirez Medina, Antonio Jose");
  });
});

describe("PersonaNombre", () => {
  beforeEach(() => {
    useInstitucionStore.setState({ grados: SAMPLE_CATALOGO });
  });

  afterEach(() => {
    cleanup();
    useInstitucionStore.setState({ grados: [] });
  });

  it("keeps grade + apellidos unshrunk and truncates suffix names with accessible full title", () => {
    const { container } = render(
      <PersonaNombre
        grado="Coronel"
        apellidos="Ramirez Medina"
        nombres="Antonio Jose"
        cedula="V-11.028.144"
      />,
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute("title", "Cnel. Ramirez Medina, Antonio Jose");
    expect(root).toHaveAttribute(
      "aria-label",
      "Cnel. Ramirez Medina, Antonio Jose",
    );
    expect(screen.getByText("Cnel. Ramirez Medina").className).toContain(
      "shrink-0",
    );
    expect(screen.getByText(", Antonio Jose").className).toContain("truncate");
  });
});
