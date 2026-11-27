import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { httpExceptionResponse } from "../../errors/http-exception-response";
import { signFotoToken } from "../../sigefanb/foto-token";
import type { SigefanbPersonalItem } from "../../sigefanb/personal-query";

const mockState = vi.hoisted(() => ({
  actorUserId: "admin-1",
  actorIsAdmin: true,
  actorPermissions: ["users:read", "users:update"] as string[],
  targetIsAdmin: false,
  targetPermissions: [] as string[],
  sigefanbResult: null as SigefanbPersonalItem | null,
  users: new Map<
    string,
    {
      id: string;
      name: string;
      email: string;
      emailVerified: boolean;
      isAnonymous: boolean;
      image: string | null;
      role: string | null;
      banned: boolean;
      banReason: string | null;
      banExpires: Date | null;
      createdAt: Date;
      updatedAt: Date;
    }
  >(),
  militarPerfiles: new Map<
    string,
    {
      userId: string;
      cedula: string;
      nacionalidad: string | null;
      grado: string | null;
      categoria: string | null;
      componente: string | null;
      unidad: string | null;
      cargo: string | null;
      sexo: string | null;
      telefono: string | null;
      correo: string | null;
      origenBd: string | null;
      pendiente: boolean;
      sincronizadoEn: Date | null;
    }
  >(),
  personasSigefanb: new Map<
    string,
    {
      id: string;
      cedula: string;
      nacionalidad: string;
      nombreCompleto: string;
      grado: string | null;
      categoria: string | null;
      componente: string | null;
      unidad: string | null;
      cargo: string | null;
      sexo: string | null;
      fotoUrl: string | null;
      telefono: string | null;
      correo: string | null;
      origenBd: string | null;
      userId: string | null;
      sincronizadoEn: Date | null;
    }
  >(),
  taskUserUpdates: [] as Array<{ personaId: string; userId: string }>,
  auditActions: [] as Array<{
    actorUserId: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    targetLabel?: string | null;
    metadata?: Record<string, unknown> | null;
  }>,
  selectQueue: [] as unknown[][],
  updatedUserSets: [] as Array<Record<string, unknown>>,
}));

vi.mock("../../utils/require-user-session", () => ({
  requireUserSession: async (
    c: { set: (key: string, value: unknown) => void },
    next: () => Promise<void>,
  ) => {
    c.set("userId", mockState.actorUserId);
    c.set("user", { id: mockState.actorUserId });
    c.set("userEmail", "carlos@example.com");
    c.set("session", { id: "sess-1" });
    return next();
  },
}));

vi.mock("../roles/get-instance-access", () => ({
  getUserAccess: async (userId: string) => {
    if (userId === mockState.actorUserId) {
      return {
        isAdmin: mockState.actorIsAdmin,
        permissions: mockState.actorPermissions,
      };
    }
    return {
      isAdmin: mockState.targetIsAdmin,
      permissions: mockState.targetPermissions,
    };
  },
  holdsAll: (
    actor: { isAdmin: boolean; permissions: string[] },
    required: readonly string[],
  ) =>
    actor.isAdmin ||
    required.every((permission) => actor.permissions.includes(permission)),
}));

vi.mock("../../sigefanb/personal-query", () => ({
  obtenerPersonalPorCedula: async () => mockState.sigefanbResult,
}));

vi.mock("../audit/record-admin-action", () => ({
  recordAdminAction: async (entry: (typeof mockState.auditActions)[number]) => {
    mockState.auditActions.push(entry);
  },
}));

vi.mock("../users/lock-admin-target-user", () => ({
  lockAdminTargetUser: async (userId: string) => {
    const user = mockState.users.get(userId);
    if (!user) {
      const { ApiError } = await import("../../errors/api-error");
      throw new ApiError(404, { code: "NOT_FOUND", message: "User not found" });
    }
    return user;
  },
}));

vi.mock("../users/read-admin-user", () => ({
  readAdminUser: async (userId: string) => {
    const user = mockState.users.get(userId);
    if (!user) throw new Error("User disappeared");
    const perfil = mockState.militarPerfiles.get(userId) ?? null;
    const masked = perfil
      ? `${perfil.nacionalidad === "E" ? "E" : "V"}-••••${perfil.cedula.slice(-4)}`
      : null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      isAnonymous: user.isAnonymous,
      image: user.image,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: null,
      lastActiveAt: null,
      signInMethods: ["credential"],
      cedula: masked,
      cedulaEnmascarada: masked,
      fotoUrl: perfil ? `/api/sigefanb/foto/u/${user.id}` : user.image,
      nacionalidad: perfil?.nacionalidad ?? null,
      grado: perfil?.grado ?? null,
      categoria: perfil?.categoria ?? null,
      componente: perfil?.componente ?? null,
      unidad: perfil?.unidad ?? null,
      cargo: perfil?.cargo ?? null,
      telefono: perfil?.telefono ?? null,
      correoContacto: perfil?.correo ?? null,
      vinculadoSigefanb: Boolean(perfil?.cedula && perfil?.sincronizadoEn),
      esCorreoInterno: false,
      pendiente: perfil?.pendiente ?? null,
      sincronizadoEn: perfil?.sincronizadoEn?.toISOString() ?? null,
    };
  },
}));

vi.mock("../../database/schema", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../database/schema")>();
  return {
    ...actual,
    militarPerfilTable: {
      ...actual.militarPerfilTable,
      __table: "militar_perfil",
      userId: "militar_perfil.user_id",
      cedula: "militar_perfil.cedula",
      telefono: "militar_perfil.telefono",
      correo: "militar_perfil.correo",
      nacionalidad: "militar_perfil.nacionalidad",
      pendiente: "militar_perfil.pendiente",
    },
    personaSigefanbTable: {
      ...actual.personaSigefanbTable,
      __table: "persona_sigefanb",
      id: "persona_sigefanb.id",
      cedula: "persona_sigefanb.cedula",
      userId: "persona_sigefanb.user_id",
      telefono: "persona_sigefanb.telefono",
      correo: "persona_sigefanb.correo",
    },
    userTable: {
      ...actual.userTable,
      __table: "user",
      id: "user.id",
    },
    taskTable: {
      ...actual.taskTable,
      __table: "task",
      responsablePersonaId: "task.responsable_persona_id",
      userId: "task.user_id",
    },
  };
});

function extractEqFilters(
  clause: unknown,
): Array<{ col: string; val: unknown }> {
  if (!clause || typeof clause !== "object") return [];
  const obj = clause as Record<string, unknown>;
  if (obj.type === "eq") {
    return [{ col: String(obj.col), val: obj.val }];
  }
  if (obj.type === "and" && Array.isArray(obj.clauses)) {
    return obj.clauses.flatMap((c) => extractEqFilters(c));
  }
  return [];
}

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: unknown, val: unknown) => ({ type: "eq", col, val }),
    and: (...clauses: unknown[]) => ({ type: "and", clauses }),
    isNull: (col: unknown) => ({ type: "isNull", col }),
  };
});

function makeTx() {
  return {
    select: () => ({
      from: (table: { __table?: string }) => ({
        where: (clause: unknown) => ({
          limit: async () => {
            const filters = extractEqFilters(clause);
            if (table.__table === "militar_perfil") {
              const userFilter = filters.find(
                (f) => f.col === "militar_perfil.user_id",
              );
              if (userFilter) {
                const row = mockState.militarPerfiles.get(
                  String(userFilter.val),
                );
                return row ? [row] : [];
              }
              const cedulaFilter = filters.find(
                (f) => f.col === "militar_perfil.cedula",
              );
              if (cedulaFilter) {
                const found = [...mockState.militarPerfiles.values()].find(
                  (p) => p.cedula === cedulaFilter.val,
                );
                return found ? [found] : [];
              }
            }
            if (table.__table === "persona_sigefanb") {
              const cedulaFilter = filters.find(
                (f) => f.col === "persona_sigefanb.cedula",
              );
              if (cedulaFilter) {
                const found = mockState.personasSigefanb.get(
                  String(cedulaFilter.val),
                );
                return found ? [found] : [];
              }
            }
            return mockState.selectQueue.shift() ?? [];
          },
        }),
      }),
    }),
    insert: (table: { __table?: string }) => ({
      values: async (vals: Record<string, unknown>) => {
        if (table.__table === "militar_perfil") {
          mockState.militarPerfiles.set(String(vals.userId), vals as never);
        } else if (table.__table === "persona_sigefanb") {
          mockState.personasSigefanb.set(
            String(vals.cedula),
            Object.assign({ id: `persona-${vals.cedula}` }, vals) as never,
          );
        }
      },
    }),
    update: (table: { __table?: string }) => ({
      set: (vals: Record<string, unknown>) => ({
        where: async (clause: unknown) => {
          const filters = extractEqFilters(clause);
          if (table.__table === "militar_perfil") {
            const userFilter = filters.find(
              (f) => f.col === "militar_perfil.user_id",
            );
            if (userFilter) {
              const existing = mockState.militarPerfiles.get(
                String(userFilter.val),
              );
              if (existing) {
                mockState.militarPerfiles.set(
                  String(userFilter.val),
                  Object.assign({}, existing, vals) as typeof existing,
                );
              }
            }
          } else if (table.__table === "persona_sigefanb") {
            const idFilter = filters.find(
              (f) => f.col === "persona_sigefanb.id",
            );
            const userFilter = filters.find(
              (f) => f.col === "persona_sigefanb.user_id",
            );
            const cedulaFilter = filters.find(
              (f) => f.col === "persona_sigefanb.cedula",
            );
            for (const [key, persona] of mockState.personasSigefanb.entries()) {
              const matchesId = !idFilter || persona.id === idFilter.val;
              const matchesUser =
                !userFilter || persona.userId === userFilter.val;
              const matchesCedula =
                !cedulaFilter || persona.cedula === cedulaFilter.val;
              if (matchesId && matchesUser && matchesCedula) {
                mockState.personasSigefanb.set(
                  key,
                  Object.assign({}, persona, vals) as typeof persona,
                );
              }
            }
          } else if (table.__table === "user") {
            const idFilter = filters.find((f) => f.col === "user.id");
            if (idFilter) {
              const existing = mockState.users.get(String(idFilter.val));
              if (existing) {
                mockState.updatedUserSets.push(vals);
                mockState.users.set(
                  String(idFilter.val),
                  Object.assign({}, existing, vals) as typeof existing,
                );
              }
            }
          } else if (table.__table === "task") {
            const personaFilter = filters.find(
              (f) => f.col === "task.responsable_persona_id",
            );
            if (personaFilter && typeof vals.userId === "string") {
              mockState.taskUserUpdates.push({
                personaId: String(personaFilter.val),
                userId: vals.userId,
              });
            }
          }
        },
      }),
    }),
    delete: (table: { __table?: string }) => ({
      where: async (clause: unknown) => {
        const filters = extractEqFilters(clause);
        if (table.__table === "militar_perfil") {
          const userFilter = filters.find(
            (f) => f.col === "militar_perfil.user_id",
          );
          if (userFilter) {
            mockState.militarPerfiles.delete(String(userFilter.val));
          }
        }
      },
    }),
  };
}

vi.mock("../../database", async () => {
  const schema = await import("../../database/schema");
  return {
    schema,
    default: {
      transaction: async <T>(
        cb: (tx: ReturnType<typeof makeTx>) => Promise<T>,
      ) => cb(makeTx()),
    },
  };
});

import adminUserRoutes from "../user-routes";

function createTestApp() {
  const app = new Hono();
  app.onError((err) => {
    if (err instanceof HTTPException) {
      return httpExceptionResponse(err);
    }
    return Response.json({ message: err.message }, { status: 500 });
  });
  app.route("/", adminUserRoutes);
  return app;
}

function makeSigefanbItem(
  overrides: Partial<SigefanbPersonalItem> = {},
): SigefanbPersonalItem {
  return {
    cedula: "14555666",
    nacionalidad: "V",
    nombreCompleto: "Andrés Felipe Rivas Mendoza",
    grado: "Coronel",
    categoria: "Oficial Superior",
    componente: "EJB",
    unidad: "Despacho del Ministro",
    cargo: "Director",
    sexo: "M",
    insignia: null,
    fotoUrl: "/api/sigefanb/foto/t/opaque",
    origenBd: "profesionales",
    ...overrides,
  };
}

describe("adminUserRoutes SIGEFANB link/unlink", () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = "test-auth-secret-with-at-least-32-characters";
    mockState.actorUserId = "admin-1";
    mockState.actorIsAdmin = true;
    mockState.actorPermissions = ["users:read", "users:update"];
    mockState.targetIsAdmin = false;
    mockState.targetPermissions = [];
    mockState.sigefanbResult = makeSigefanbItem();
    mockState.users.clear();
    mockState.militarPerfiles.clear();
    mockState.personasSigefanb.clear();
    mockState.taskUserUpdates.length = 0;
    mockState.auditActions.length = 0;
    mockState.selectQueue.length = 0;
    mockState.updatedUserSets.length = 0;

    const now = new Date("2026-11-25T10:00:00.000Z");
    mockState.users.set("admin-1", {
      id: "admin-1",
      name: "Carlos Diaz",
      email: "diazpolanco13@gmail.com",
      emailVerified: true,
      isAnonymous: false,
      image: null,
      role: "admin",
      banned: false,
      banReason: null,
      banExpires: null,
      createdAt: now,
      updatedAt: now,
    });
    mockState.users.set("user-2", {
      id: "user-2",
      name: "Usuario Existente",
      email: "existente@mppd.gob.ve",
      emailVerified: true,
      isAnonymous: false,
      image: null,
      role: "responsable",
      banned: false,
      banReason: null,
      banExpires: null,
      createdAt: now,
      updatedAt: now,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("rejects callers without users:update permission with 403", async () => {
    mockState.actorIsAdmin = false;
    mockState.actorPermissions = ["users:read"];

    const app = createTestApp();
    const res = await app.request("/user-2/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nacionalidad: "V", cedula: "14555666" }),
    });

    expect(res.status).toBe(403);
  });

  it("rejects non-admin custom roles managing an admin with higher permissions (403)", async () => {
    mockState.actorUserId = "custom-1";
    mockState.actorIsAdmin = false;
    mockState.actorPermissions = ["users:update"];
    mockState.targetIsAdmin = true;
    mockState.targetPermissions = ["users:update", "roles:manage"];

    const app = createTestApp();
    const res = await app.request("/admin-1/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nacionalidad: "V", cedula: "14555666" }),
    });

    expect(res.status).toBe(403);
  });

  it("returns 404 when SIGEFANB has no active person for that cedula", async () => {
    mockState.sigefanbResult = null;
    const app = createTestApp();

    const res = await app.request("/user-2/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nacionalidad: "V", cedula: "99999999" }),
    });

    expect(res.status).toBe(404);
  });

  it("returns 404 when target user account does not exist", async () => {
    const app = createTestApp();

    const res = await app.request("/missing-user/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nacionalidad: "V", cedula: "14555666" }),
    });

    expect(res.status).toBe(404);
  });

  it("returns 409 when cedula is already linked to another account", async () => {
    mockState.militarPerfiles.set("user-2", {
      userId: "user-2",
      cedula: "14555666",
      nacionalidad: "V",
      grado: "Coronel",
      categoria: "Oficial Superior",
      componente: "EJB",
      unidad: "Despacho",
      cargo: null,
      sexo: "M",
      telefono: null,
      correo: null,
      origenBd: "profesionales",
      pendiente: false,
      sincronizadoEn: new Date(),
    });

    const app = createTestApp();
    const res = await app.request("/admin-1/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nacionalidad: "V", cedula: "14555666" }),
    });

    expect(res.status).toBe(409);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe("CEDULA_ALREADY_LINKED");
  });

  it("returns 409 when account already has another cedula unless reemplazar=true", async () => {
    mockState.militarPerfiles.set("user-2", {
      userId: "user-2",
      cedula: "11111111",
      nacionalidad: "V",
      grado: "Mayor",
      categoria: "Oficial Superior",
      componente: "EJB",
      unidad: "Unidad Vieja",
      cargo: null,
      sexo: "M",
      telefono: "0414-0000000",
      correo: null,
      origenBd: "profesionales",
      pendiente: false,
      sincronizadoEn: new Date(),
    });
    mockState.personasSigefanb.set("11111111", {
      id: "persona-old",
      cedula: "11111111",
      nacionalidad: "V",
      nombreCompleto: "Usuario Viejo",
      grado: "Mayor",
      categoria: null,
      componente: "EJB",
      unidad: "Unidad Vieja",
      cargo: null,
      sexo: "M",
      fotoUrl: null,
      telefono: null,
      correo: null,
      origenBd: "profesionales",
      userId: "user-2",
      sincronizadoEn: new Date(),
    });

    const app = createTestApp();
    const conflictRes = await app.request("/user-2/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nacionalidad: "V", cedula: "14555666" }),
    });
    expect(conflictRes.status).toBe(409);
    expect(((await conflictRes.json()) as { code: string }).code).toBe(
      "USER_ALREADY_LINKED",
    );

    const replaceRes = await app.request("/user-2/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nacionalidad: "V",
        cedula: "14555666",
        reemplazar: true,
      }),
    });
    expect(replaceRes.status).toBe(200);
    expect(mockState.militarPerfiles.get("user-2")?.cedula).toBe("14555666");
    expect(mockState.personasSigefanb.get("11111111")?.userId).toBeNull();
    expect(mockState.personasSigefanb.get("14555666")?.userId).toBe("user-2");
    expect(mockState.auditActions.at(-1)?.metadata).toMatchObject({
      replaced: true,
      previousCedula: "V-••••1111",
    });
  });

  it("allows an instance admin to self-link without modifying real email, role, or password", async () => {
    mockState.personasSigefanb.set("14555666", {
      id: "persona-existing",
      cedula: "14555666",
      nacionalidad: "V",
      nombreCompleto: "Carlos Diaz Anterior",
      grado: "Teniente Coronel",
      categoria: null,
      componente: "EJB",
      unidad: "Unidad Anterior",
      cargo: null,
      sexo: "M",
      fotoUrl: "old-foto",
      telefono: "0414-9998877",
      correo: null,
      origenBd: "profesionales",
      userId: null,
      sincronizadoEn: null,
    });

    const app = createTestApp();
    const res = await app.request("/admin-1/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nacionalidad: "V", cedula: "14555666" }),
    });

    expect(res.status).toBe(200);
    const linked = (await res.json()) as {
      id: string;
      name: string;
      email: string;
      role: string | null;
      vinculadoSigefanb: boolean;
      fotoUrl: string | null;
      cedulaEnmascarada: string | null;
      origenBd?: string;
    };

    expect(linked.id).toBe("admin-1");
    expect(linked.name).toBe("Andrés Felipe Rivas Mendoza");
    expect(linked.email).toBe("diazpolanco13@gmail.com");
    expect(linked.role).toBe("admin");
    expect(linked.vinculadoSigefanb).toBe(true);
    expect(linked.fotoUrl).toBe("/api/sigefanb/foto/u/admin-1");
    expect(linked.cedulaEnmascarada).toBe("V-••••5666");

    // Verify user update never touched email or role
    expect(mockState.updatedUserSets).toEqual([
      { name: "Andrés Felipe Rivas Mendoza" },
    ]);

    // Verify militar_perfil & persona_sigefanb & orphan task linkage
    const perfil = mockState.militarPerfiles.get("admin-1");
    expect(perfil?.origenBd).toBe("profesionales");
    expect(perfil?.sincronizadoEn).toBeInstanceOf(Date);
    expect(mockState.personasSigefanb.get("14555666")?.userId).toBe("admin-1");
    expect(mockState.personasSigefanb.get("14555666")?.fotoUrl).toBeNull();
    expect(mockState.taskUserUpdates).toEqual([
      { personaId: "persona-existing", userId: "admin-1" },
    ]);

    // Verify audit log masks cedula and never exposes raw digits
    const audit = mockState.auditActions.at(-1);
    expect(audit?.action).toBe("user.sigefanb_linked");
    expect(audit?.metadata?.cedula).toBe("V-••••5666");
    expect(JSON.stringify(audit)).not.toContain("14555666");
  });

  it("supports personaToken and rejects invalid tokens with 400", async () => {
    const token = signFotoToken("14555666");
    const app = createTestApp();

    const invalidRes = await app.request("/admin-1/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ personaToken: "invalid-token-123456" }),
    });
    expect(invalidRes.status).toBe(400);

    const okRes = await app.request("/admin-1/vincular-sigefanb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ personaToken: token }),
    });
    expect(okRes.status).toBe(200);
    expect(mockState.militarPerfiles.get("admin-1")?.cedula).toBe("14555666");
  });

  it("unlinks SIGEFANB profile and returns 409 when user has no link", async () => {
    const app = createTestApp();

    const notLinkedRes = await app.request("/user-2/desvincular-sigefanb", {
      method: "POST",
    });
    expect(notLinkedRes.status).toBe(409);

    mockState.militarPerfiles.set("user-2", {
      userId: "user-2",
      cedula: "14555666",
      nacionalidad: "V",
      grado: "Coronel",
      categoria: "Oficial Superior",
      componente: "EJB",
      unidad: "Despacho",
      cargo: null,
      sexo: "M",
      telefono: null,
      correo: null,
      origenBd: "profesionales",
      pendiente: false,
      sincronizadoEn: new Date(),
    });
    mockState.personasSigefanb.set("14555666", {
      id: "persona-2",
      cedula: "14555666",
      nacionalidad: "V",
      nombreCompleto: "Usuario Existente",
      grado: "Coronel",
      categoria: null,
      componente: "EJB",
      unidad: "Despacho",
      cargo: null,
      sexo: "M",
      fotoUrl: null,
      telefono: null,
      correo: null,
      origenBd: "profesionales",
      userId: "user-2",
      sincronizadoEn: new Date(),
    });

    const unlinkRes = await app.request("/user-2/desvincular-sigefanb", {
      method: "POST",
    });
    expect(unlinkRes.status).toBe(200);
    expect(mockState.militarPerfiles.has("user-2")).toBe(false);
    expect(mockState.personasSigefanb.get("14555666")?.userId).toBeNull();
    expect(mockState.auditActions.at(-1)?.action).toBe(
      "user.sigefanb_unlinked",
    );
    expect(mockState.auditActions.at(-1)?.metadata?.cedula).toBe("V-••••5666");
  });
});
