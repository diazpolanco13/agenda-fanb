import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import {
  indexMilitaryProfiles,
  resolvePersonMilitary,
  useResponsableFoto,
} from "./use-responsable-foto";

describe("useResponsableFoto (opaque URLs)", () => {
  it("never builds a raw cedula photo URL", () => {
    const { result } = renderHook(() =>
      useResponsableFoto({
        cedula: "12345678",
        name: "G/B Simón Bolívar",
      }),
    );

    expect(result.current.src).toBeNull();
    expect(result.current.initials).toBe("SB");
  });

  it("uses opaque personaId or userId routes when fotoUrl is not provided", () => {
    const byPersona = renderHook(() =>
      useResponsableFoto({
        personaId: "persona-abc",
        userId: "user-1",
        cedula: "V-••••5678",
        name: "Cnel. Antonio Sucre",
      }),
    );
    expect(byPersona.result.current.src).toBe(
      "/api/sigefanb/foto/p/persona-abc",
    );

    const byUser = renderHook(() =>
      useResponsableFoto({
        userId: "user-1",
        cedula: "V-••••5678",
        name: "Cnel. Antonio Sucre",
      }),
    );
    expect(byUser.result.current.src).toBe("/api/sigefanb/foto/u/user-1");

    const civilUser = renderHook(() =>
      useResponsableFoto({
        userId: "user-civil",
        cedula: null,
        image: "/api/user/avatar/123",
        name: "Ana Pérez",
      }),
    );
    expect(civilUser.result.current.src).toBe("/api/user/avatar/123");
  });

  it("ignores legacy raw cedula fotoUrl and falls back on markFailed", () => {
    const { result } = renderHook(() =>
      useResponsableFoto({
        userId: "user-9",
        cedula: "V-••••9999",
        fotoUrl: "/api/sigefanb/foto/12345678",
        image: "/local/avatar.png",
        name: "May. Carlos Díaz",
      }),
    );

    expect(result.current.src).toBe("/api/sigefanb/foto/u/user-9");

    act(() => {
      result.current.markFailed("/api/sigefanb/foto/u/user-9");
    });

    expect(result.current.src).toBe("/local/avatar.png");
  });

  it("propagates fotoUrl through indexMilitaryProfiles and resolvePersonMilitary", () => {
    const map = indexMilitaryProfiles([
      {
        id: "u1",
        cedula: "V-••••5678",
        fotoUrl: "/api/sigefanb/foto/u/u1",
        grado: "Coronel",
      },
    ]);

    expect(resolvePersonMilitary("u1", map)).toMatchObject({
      cedula: "V-••••5678",
      fotoUrl: "/api/sigefanb/foto/u/u1",
      grado: "Coronel",
    });

    expect(
      resolvePersonMilitary("u2", map, [
        {
          assigneeCedula: "V-••••1111",
          assigneeFotoUrl: "/api/sigefanb/foto/p/p2",
        },
      ]),
    ).toMatchObject({
      cedula: "V-••••1111",
      fotoUrl: "/api/sigefanb/foto/p/p2",
    });
  });
});
