import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SigefanbPersonalItem } from "./personal-query";

const mocks = vi.hoisted(() => ({
  selectQueue: [] as unknown[][],
  insertReturningQueue: [] as unknown[][],
  updateReturningQueue: [] as unknown[][],
  obtenerPersonalPorCedula: vi.fn(),
  recordAdminAction: vi.fn().mockResolvedValue(undefined),
}));

function makeQueryBuilder(queue: unknown[][]) {
  const result = queue.shift() ?? [];
  const builder: Record<string, unknown> = {
    from: () => builder,
    innerJoin: () => builder,
    leftJoin: () => builder,
    where: () => builder,
    limit: () => Promise.resolve(result),
    values: () => builder,
    set: () => builder,
    returning: () => Promise.resolve(result),
    for: () => builder,
    // oxlint-disable-next-line unicorn/no-thenable -- mimics a Drizzle query builder
    then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

vi.mock("../database", () => ({
  default: {
    select: () => makeQueryBuilder(mocks.selectQueue),
    insert: () => makeQueryBuilder(mocks.insertReturningQueue),
    update: () => makeQueryBuilder(mocks.updateReturningQueue),
    transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb({}),
  },
  schema: {
    userTable: {
      banned: "user.banned",
      banExpires: "user.banExpires",
    },
  },
}));

vi.mock("./personal-query", () => ({
  obtenerPersonalPorCedula: (...args: unknown[]) =>
    mocks.obtenerPersonalPorCedula(...args),
}));

vi.mock("../admin/audit/record-admin-action", () => ({
  recordAdminAction: (...args: unknown[]) => mocks.recordAdminAction(...args),
}));

vi.mock("./foto-token", () => ({
  buildOpaqueFotoUrl: ({
    userId,
    personaId,
    cedula,
  }: {
    userId?: string | null;
    personaId?: string | null;
    cedula?: string | null;
  }) =>
    userId
      ? `/api/sigefanb/foto/u/${userId}`
      : personaId
        ? `/api/sigefanb/foto/p/${personaId}`
        : `/api/sigefanb/foto/t/${cedula ?? "tok"}`,
  buildPersonaFotoUrl: (id: string) => `/api/sigefanb/foto/p/${id}`,
  buildUserFotoUrl: (id: string) => `/api/sigefanb/foto/u/${id}`,
  resolveCedulaOrToken: ({ cedula }: { cedula?: string | null }) =>
    cedula ?? "12345678",
  signFotoToken: (c: string) => `tok-${c}`,
}));

import {
  enrichSigefanbItemsWithAgenda,
  upsertPersonaSigefanb,
} from "./personas";

function makeSigefanbItem(
  overrides: Partial<SigefanbPersonalItem> = {},
): SigefanbPersonalItem {
  return {
    cedula: "12345678",
    nacionalidad: "V",
    nombreCompleto: "Andrés Felipe Rivas",
    grado: "Coronel",
    componente: "EJB",
    unidad: "Comando General",
    sexo: "M",
    insignia: null,
    fotoUrl: "/api/sigefanb/foto/t/tok",
    ...overrides,
  };
}

afterEach(() => {
  mocks.selectQueue.length = 0;
  mocks.insertReturningQueue.length = 0;
  mocks.updateReturningQueue.length = 0;
  vi.clearAllMocks();
});

describe("SIGEFANB deactivated user handling", () => {
  it("marks banned linked user as external + cuentaInactiva with null agendaUserId", async () => {
    mocks.selectQueue.push(
      // perfiles
      [
        {
          userId: "user-banned",
          cedula: "12345678",
          telefono: "04141112233",
          correo: "inactivo@mppd.gob.ve",
          banned: true,
          banExpires: null,
        },
      ],
      // personas
      [
        {
          id: "persona-1",
          cedula: "12345678",
          userId: "user-banned",
          telefono: null,
          correo: null,
          banned: true,
          banExpires: null,
        },
      ],
    );

    const [enriched] = await enrichSigefanbItemsWithAgenda([
      makeSigefanbItem(),
    ]);
    expect(enriched?.tieneCuentaAgenda).toBe(false);
    expect(enriched?.agendaUserId).toBeNull();
    expect(enriched?.cuentaInactiva).toBe(true);
    expect(enriched?.agendaPersonaId).toBe("persona-1");
  });

  it("keeps active linked user as system user with agendaUserId", async () => {
    mocks.selectQueue.push(
      [
        {
          userId: "user-active",
          cedula: "12345678",
          telefono: null,
          correo: null,
          banned: false,
          banExpires: null,
        },
      ],
      [],
    );

    const [enriched] = await enrichSigefanbItemsWithAgenda([
      makeSigefanbItem(),
    ]);
    expect(enriched?.tieneCuentaAgenda).toBe(true);
    expect(enriched?.agendaUserId).toBe("user-active");
    expect(enriched?.cuentaInactiva).toBe(false);
  });

  it("upserts a deactivated user as external responsible without assigning userId", async () => {
    const now = new Date("2026-11-26T12:00:00Z");
    mocks.obtenerPersonalPorCedula.mockResolvedValue(makeSigefanbItem());
    mocks.selectQueue.push(
      // ensureWorkspaceExists
      [{ id: "ws-1" }],
      // findUserByCedula (filtered by notBannedCondition -> empty)
      [],
      // upsertPersonaSnapshot: existing persona_sigefanb
      [
        {
          id: "persona-1",
          cedula: "12345678",
          nacionalidad: "V",
          nombreCompleto: "Andrés Felipe Rivas",
          grado: "Coronel",
          categoria: null,
          componente: "EJB",
          unidad: "Comando General",
          cargo: null,
          sexo: "M",
          fotoUrl: null,
          origenBd: null,
          userId: "user-banned",
          telefono: null,
          correo: null,
          sincronizadoEn: now,
          createdAt: now,
          updatedAt: now,
        },
      ],
    );
    mocks.updateReturningQueue.push([
      {
        id: "persona-1",
        cedula: "12345678",
        nacionalidad: "V",
        nombreCompleto: "Andrés Felipe Rivas",
        grado: "Coronel",
        categoria: null,
        componente: "EJB",
        unidad: "Comando General",
        cargo: null,
        sexo: "M",
        fotoUrl: null,
        origenBd: null,
        userId: "user-banned",
        telefono: null,
        correo: null,
        sincronizadoEn: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const result = await upsertPersonaSigefanb({
      cedula: "12345678",
      workspaceId: "ws-1",
    });

    expect(result.tipo).toBe("externo");
    expect(result.userId).toBeNull();
    expect(result.persona.userId).toBeNull();
    expect(result.persona.fotoUrl).toBe("/api/sigefanb/foto/p/persona-1");
  });
});
