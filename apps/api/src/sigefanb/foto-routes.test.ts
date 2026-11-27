import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { signFotoToken } from "./foto-token";

const mockState = vi.hoisted(() => ({
  userId: "user-1",
  isAdmin: false,
  personaRow: { cedula: "12345678" } as { cedula: string } | null,
  perfilRow: { cedula: "87654321" } as { cedula: string } | null,
  fotoResult: {
    body: new Uint8Array([1, 2, 3, 4]),
    contentType: "image/jpeg",
    etag: null as string | null,
    contentLength: 4,
  } as {
    body: Uint8Array;
    contentType: string;
    etag: string | null;
    contentLength: number;
  } | null,
}));

vi.mock("../utils/require-user-session", () => ({
  requireUserSession: async (
    c: { set: (key: string, value: unknown) => void },
    next: () => Promise<void>,
  ) => {
    c.set("userId", mockState.userId);
    c.set("user", { id: mockState.userId });
    c.set("session", { id: "sess-1" });
    return next();
  },
}));

vi.mock("../admin/roles/get-instance-access", () => ({
  getUserAccess: async () => ({
    isAdmin: mockState.isAdmin,
    permissions: mockState.isAdmin ? ["users:read"] : [],
  }),
  holdsAll: () => mockState.isAdmin,
}));

vi.mock("./rate-limit", () => ({
  enforceSigefanbPhotoRateLimit: () => {},
  enforceSigefanbRateLimit: () => {},
}));

vi.mock("./fotos", () => ({
  obtenerFotoSigefanb: async () => mockState.fotoResult,
}));

vi.mock("../database", () => {
  const createSelectChain = (tableName: string) => ({
    from: () => ({
      where: () => ({
        limit: async () => {
          if (tableName === "persona") {
            return mockState.personaRow ? [mockState.personaRow] : [];
          }
          if (tableName === "perfil") {
            return mockState.perfilRow ? [mockState.perfilRow] : [];
          }
          return [];
        },
      }),
    }),
  });

  return {
    default: {
      select: (fields: Record<string, unknown>) => {
        const key = Object.values(fields)[0];
        if (key === "persona_cedula") return createSelectChain("persona");
        return createSelectChain("perfil");
      },
    },
  };
});

vi.mock("../database/schema", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../database/schema")>();
  return {
    ...actual,
    personaSigefanbTable: {
      ...actual.personaSigefanbTable,
      id: "persona_id",
      cedula: "persona_cedula",
      userId: "persona_user_id",
    },
    militarPerfilTable: {
      ...actual.militarPerfilTable,
      userId: "perfil_user_id",
      cedula: "perfil_cedula",
    },
  };
});

import sigefanb from "./index";

describe("sigefanb opaque photo routes", () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = "test-auth-secret-with-at-least-32-characters";
    mockState.userId = "user-1";
    mockState.isAdmin = false;
    mockState.personaRow = { cedula: "12345678" };
    mockState.perfilRow = { cedula: "87654321" };
    mockState.fotoResult = {
      body: new Uint8Array([1, 2, 3, 4]),
      contentType: "image/jpeg",
      etag: null,
      contentLength: 4,
    };
  });

  it("serves photo by opaque personaId with private cache and opaque ETag", async () => {
    const res = await sigefanb.request("/foto/p/persona-1");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=86400");
    const etag = res.headers.get("ETag") ?? "";
    expect(etag).toMatch(/^"sigefanb-[a-f0-9]{24}"$/);
    expect(etag).not.toContain("12345678");

    const res304 = await sigefanb.request("/foto/p/persona-1", {
      headers: { "If-None-Match": etag },
    });
    expect(res304.status).toBe(304);
  });

  it("serves photo by linked userId and returns 204 when user has no military profile", async () => {
    const res = await sigefanb.request("/foto/u/user-99");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=86400");

    mockState.perfilRow = null;
    mockState.personaRow = null;
    const resMissing = await sigefanb.request("/foto/u/user-99");
    expect(resMissing.status).toBe(204);
  });

  it("serves photo by signed token and rejects invalid tokens with 403", async () => {
    const token = signFotoToken("15222333");
    const res = await sigefanb.request(`/foto/t/${token}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=86400");

    const invalidRes = await sigefanb.request(
      "/foto/t/invalid-token-1234567890",
    );
    expect(invalidRes.status).toBe(403);
  });

  it("restricts legacy /foto/:cedula route to instance admins", async () => {
    mockState.isAdmin = false;
    const forbidden = await sigefanb.request("/foto/12345678");
    expect(forbidden.status).toBe(403);

    mockState.isAdmin = true;
    const allowed = await sigefanb.request("/foto/12345678");
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("Deprecation")).toBe("true");
  });
});
