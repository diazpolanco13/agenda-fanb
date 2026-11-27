import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const mockState = vi.hoisted(() => ({
  perfilEmail: null as string | null,
  personaEmail: null as string | null,
  authHandlerCalls: [] as Array<{ email: string; password: string }>,
}));

vi.mock("./auth", () => ({
  auth: {
    handler: async (req: Request) => {
      const body = (await req.json()) as { email: string; password: string };
      mockState.authHandlerCalls.push(body);
      return new Response(JSON.stringify({ ok: true, email: body.email }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  },
}));

vi.mock("./database", () => {
  const createJoinChain = (tableName: string) => ({
    innerJoin: () => ({
      where: () => ({
        limit: async () => {
          if (tableName === "militar_perfil") {
            return mockState.perfilEmail
              ? [{ email: mockState.perfilEmail }]
              : [];
          }
          if (tableName === "persona_sigefanb") {
            return mockState.personaEmail
              ? [{ email: mockState.personaEmail }]
              : [];
          }
          return [];
        },
      }),
    }),
  });

  return {
    default: {
      select: () => ({
        from: (table: { _table?: string }) =>
          createJoinChain(table?._table ?? "unknown"),
      }),
    },
  };
});

vi.mock("./database/schema", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./database/schema")>();
  return {
    ...actual,
    militarPerfilTable: {
      ...actual.militarPerfilTable,
      _table: "militar_perfil",
    },
    personaSigefanbTable: {
      ...actual.personaSigefanbTable,
      _table: "persona_sigefanb",
    },
  };
});

import authIdentificador, {
  resolveLoginEmailByCedula,
} from "./auth-identificador";

describe("auth-identificador", () => {
  beforeEach(() => {
    mockState.perfilEmail = null;
    mockState.personaEmail = null;
    mockState.authHandlerCalls = [];
  });

  it("resolves cedula via militar_perfil to opaque internal email without reconstructing", async () => {
    mockState.perfilEmail = "u-cm3abcxyz123@agenda.mppd.local";
    const resolved = await resolveLoginEmailByCedula("12345678");
    expect(resolved).toBe("u-cm3abcxyz123@agenda.mppd.local");

    const response = await authIdentificador.request("/ingresar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identificador: "V-12.345.678",
        password: "secret",
      }),
    });
    expect(response.status).toBe(200);
    expect(mockState.authHandlerCalls).toEqual([
      { email: "u-cm3abcxyz123@agenda.mppd.local", password: "secret" },
    ]);
  });

  it("falls back to persona_sigefanb when militar_perfil has no row", async () => {
    mockState.personaEmail = "u-persona999@agenda.mppd.local";
    const resolved = await resolveLoginEmailByCedula("15999888");
    expect(resolved).toBe("u-persona999@agenda.mppd.local");
  });

  it("returns 401 and never reconstructs v<cedula>@ when cedula is not registered", async () => {
    const response = await authIdentificador.request("/ingresar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identificador: "V-99.999.999",
        password: "secret",
      }),
    });
    expect(response.status).toBe(401);
    expect(mockState.authHandlerCalls).toEqual([]);
  });

  it("passes email identifiers in lowercase directly to Better Auth", async () => {
    const response = await authIdentificador.request("/ingresar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identificador: "  Comandante@MPPD.gob.ve ",
        password: "secret",
      }),
    });
    expect(response.status).toBe(200);
    expect(mockState.authHandlerCalls).toEqual([
      { email: "comandante@mppd.gob.ve", password: "secret" },
    ]);
  });
});
