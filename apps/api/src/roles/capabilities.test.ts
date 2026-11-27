import { describe, expect, it } from "vite-plus/test";
import {
  type RoleCapabilities,
  resolveIsRestrictedByCapabilities,
  resolveRolesHaveCapability,
} from "./capabilities";

const SAMPLE_MAP = new Map<string, RoleCapabilities>([
  [
    "nivel_alto",
    {
      veConfidencial: true,
      apruebaOrdenes: true,
      recibeEscalamiento: true,
      restringidoAAsignadas: false,
    },
  ],
  [
    "revisor",
    {
      veConfidencial: false,
      apruebaOrdenes: true,
      recibeEscalamiento: false,
      restringidoAAsignadas: false,
    },
  ],
  [
    "operativo_restringido",
    {
      veConfidencial: false,
      apruebaOrdenes: false,
      recibeEscalamiento: false,
      restringidoAAsignadas: true,
    },
  ],
]);

describe("roles/capabilities", () => {
  it("evalúa veConfidencial, apruebaOrdenes y recibeEscalamiento desde el mapa de capacidades", () => {
    expect(
      resolveRolesHaveCapability(["owner"], "veConfidencial", SAMPLE_MAP),
    ).toBe(true);
    expect(
      resolveRolesHaveCapability(["admin"], "apruebaOrdenes", SAMPLE_MAP),
    ).toBe(true);
    expect(
      resolveRolesHaveCapability(["revisor"], "veConfidencial", SAMPLE_MAP),
    ).toBe(false);
    expect(
      resolveRolesHaveCapability(["revisor"], "apruebaOrdenes", SAMPLE_MAP),
    ).toBe(true);
    expect(
      resolveRolesHaveCapability(
        ["nivel_alto"],
        "recibeEscalamiento",
        SAMPLE_MAP,
      ),
    ).toBe(true);
    expect(
      resolveRolesHaveCapability(
        ["operativo_restringido"],
        "apruebaOrdenes",
        SAMPLE_MAP,
      ),
    ).toBe(false);
  });

  it("restringe únicamente cuando todos los roles conocidos tienen restringidoAAsignadas", () => {
    expect(
      resolveIsRestrictedByCapabilities(["operativo_restringido"], SAMPLE_MAP),
    ).toBe(true);
    expect(
      resolveIsRestrictedByCapabilities(
        ["operativo_restringido", "revisor"],
        SAMPLE_MAP,
      ),
    ).toBe(false);
    expect(
      resolveIsRestrictedByCapabilities(
        ["operativo_restringido", "owner"],
        SAMPLE_MAP,
      ),
    ).toBe(false);
    expect(resolveIsRestrictedByCapabilities(["revisor"], SAMPLE_MAP)).toBe(
      false,
    );
    expect(resolveIsRestrictedByCapabilities([], SAMPLE_MAP)).toBe(false);
  });
});
