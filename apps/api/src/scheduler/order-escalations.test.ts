import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { EscalationLevelConfig } from "../institucion/defaults";
import type { RoleCapabilities } from "../roles/capabilities";

const mocks = vi.hoisted(() => {
  const sentKeys = new Set<string>();
  const selectResults: unknown[] = [];
  const persistNotification = vi.fn();
  const dispatchNotification = vi.fn();
  const getEscalationLevels = vi.fn();
  const getRoleCapabilitiesMap = vi.fn();

  const makeSelectChain = () => {
    const chain: Record<string, unknown> = {};
    const nextResult = () => selectResults.shift() ?? [];
    chain.from = vi.fn(() => chain);
    chain.innerJoin = vi.fn(() => chain);
    chain.leftJoin = vi.fn(() => chain);
    chain.where = vi.fn(() => Promise.resolve(nextResult()));
    return chain;
  };

  const makeTx = () => ({
    insert: vi.fn(() => ({
      values: vi.fn(
        (vals: {
          taskId: string;
          level: string;
          levelNombre?: string;
          horasUmbral?: number;
          recipientUserId: string;
        }) => ({
          onConflictDoNothing: vi.fn(() => ({
            returning: vi.fn(async () => {
              const key = `${vals.taskId}::${vals.level}::${vals.recipientUserId}`;
              if (sentKeys.has(key)) {
                return [];
              }
              sentKeys.add(key);
              return [{ id: `esc-${key}`, ...vals }];
            }),
          })),
        }),
      ),
    })),
    delete: vi.fn(() => ({
      where: vi.fn(async () => []),
    })),
  });

  const db = {
    select: vi.fn(() => makeSelectChain()),
    transaction: vi.fn(async (cb: (tx: ReturnType<typeof makeTx>) => unknown) =>
      cb(makeTx()),
    ),
  };

  return {
    sentKeys,
    selectResults,
    persistNotification,
    dispatchNotification,
    getEscalationLevels,
    getRoleCapabilitiesMap,
    db,
  };
});

vi.mock("../database", () => ({
  default: mocks.db,
}));

vi.mock("../notification/controllers/create-notification", () => ({
  persistNotification: mocks.persistNotification,
  dispatchNotification: mocks.dispatchNotification,
}));

vi.mock("../institucion/service", () => ({
  getEscalationLevels: mocks.getEscalationLevels,
}));

vi.mock("../roles/capabilities", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../roles/capabilities")>();
  return {
    ...actual,
    getRoleCapabilitiesMap: mocks.getRoleCapabilitiesMap,
  };
});

import {
  checkOrderEscalations,
  classifyEscalationLevel,
  getApplicableEscalationLevels,
} from "./order-escalations";

const DEFAULT_LEVELS: EscalationLevelConfig[] = [
  {
    id: "t0_jefe_despacho",
    clave: "t0_jefe_despacho",
    nombre: "Escalamiento al vencimiento (T+0)",
    horasTrasVencimiento: 0,
    rolesDestinatarios: ["jefe_despacho"],
    orden: 1,
    activo: true,
  },
  {
    id: "t48_ministro",
    clave: "t48_ministro",
    nombre: "Escalamiento crítico (T+48h)",
    horasTrasVencimiento: 48,
    rolesDestinatarios: ["ministro"],
    orden: 2,
    activo: true,
  },
];

describe("scheduler/order-escalations", () => {
  beforeEach(() => {
    mocks.sentKeys.clear();
    mocks.selectResults.length = 0;
    mocks.persistNotification.mockReset();
    mocks.dispatchNotification.mockReset();
    mocks.getEscalationLevels.mockReset();
    mocks.getRoleCapabilitiesMap.mockReset();
    mocks.db.select.mockClear();
    mocks.db.transaction.mockClear();

    mocks.getEscalationLevels.mockResolvedValue(DEFAULT_LEVELS);
    mocks.getRoleCapabilitiesMap.mockResolvedValue(
      new Map<string, RoleCapabilities>([
        [
          "supervisor",
          {
            veConfidencial: true,
            apruebaOrdenes: true,
            recibeEscalamiento: true,
            restringidoAAsignadas: false,
          },
        ],
      ]),
    );
  });

  it("clasifica ventanas configuradas e ignora niveles inactivos", () => {
    const dueDate = new Date("2026-11-24T12:00:00.000Z");
    const customLevels: EscalationLevelConfig[] = [
      {
        id: "n0",
        clave: "t0_inicial",
        nombre: "Aviso inicial",
        horasTrasVencimiento: 0,
        rolesDestinatarios: ["coordinador"],
        orden: 1,
        activo: true,
      },
      {
        id: "n_inactivo",
        clave: "t12_pausado",
        nombre: "Pausado",
        horasTrasVencimiento: 12,
        rolesDestinatarios: ["coordinador"],
        orden: 2,
        activo: false,
      },
      {
        id: "n24",
        clave: "t24_direccion",
        nombre: "Aviso 24h",
        horasTrasVencimiento: 24,
        rolesDestinatarios: ["director"],
        orden: 3,
        activo: true,
      },
    ];

    // Antes de vencer -> null
    expect(
      classifyEscalationLevel(
        dueDate,
        new Date("2026-11-24T11:59:59.000Z"),
        customLevels,
      ),
    ).toBeNull();
    expect(
      getApplicableEscalationLevels(
        dueDate,
        new Date("2026-11-24T11:59:59.000Z"),
        customLevels,
      ),
    ).toEqual([]);

    // Exactamente al vencer (T+0) -> t0_inicial
    expect(classifyEscalationLevel(dueDate, dueDate, customLevels)?.clave).toBe(
      "t0_inicial",
    );
    expect(
      getApplicableEscalationLevels(dueDate, dueDate, customLevels).map(
        (l) => l.clave,
      ),
    ).toEqual(["t0_inicial"]);

    // A las 15h -> sigue t0_inicial porque t12_pausado está inactivo
    expect(
      classifyEscalationLevel(
        dueDate,
        new Date("2026-11-25T03:00:00.000Z"),
        customLevels,
      )?.clave,
    ).toBe("t0_inicial");

    // A las 24h exactas -> t24_direccion (y aplica T+0 + T+24h)
    expect(
      classifyEscalationLevel(
        dueDate,
        new Date("2026-11-25T12:00:00.000Z"),
        customLevels,
      )?.clave,
    ).toBe("t24_direccion");
    expect(
      getApplicableEscalationLevels(
        dueDate,
        new Date("2026-11-25T12:00:00.000Z"),
        customLevels,
      ).map((l) => l.clave),
    ).toEqual(["t0_inicial", "t24_direccion"]);
  });

  it("envía según niveles configurados sin duplicar en ejecuciones repetidas", async () => {
    const dueT0 = new Date("2026-11-26T10:00:00.000Z");
    const dueT48 = new Date("2026-11-24T10:00:00.000Z");
    const now = new Date("2026-11-26T12:00:00.000Z");

    mocks.persistNotification.mockImplementation(async (input) => ({
      id: `notif-${input.userId}-${input.type}`,
      ...input,
    }));

    mocks.selectResults.push(
      [
        {
          id: "task-t0",
          title: "Orden reciente vencida",
          dueDate: dueT0,
          orderFolio: "ORD-2026-0001",
          projectId: "proj-1",
          workspaceId: "ws-1",
          assigneeName: "Resp. 1",
        },
        {
          id: "task-t48",
          title: "Orden crítica 50h",
          dueDate: dueT48,
          orderFolio: "ORD-2026-0002",
          projectId: "proj-1",
          workspaceId: "ws-1",
          assigneeName: "Resp. 2",
        },
      ],
      [
        { workspaceId: "ws-1", userId: "user-jefe", role: "jefe_despacho" },
        { workspaceId: "ws-1", userId: "user-ministro", role: "ministro" },
        { workspaceId: "ws-1", userId: "user-resp", role: "responsable" },
      ],
    );

    const firstRun = await checkOrderEscalations(now);
    expect(firstRun.degraded).toBe(false);
    expect(firstRun.sentCount).toBe(3);
    expect(mocks.persistNotification).toHaveBeenCalledTimes(3);
    expect(mocks.dispatchNotification).toHaveBeenCalledTimes(3);

    expect(mocks.persistNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-jefe",
        type: "order_escalation_t0",
        resourceId: "task-t0",
      }),
      expect.anything(),
    );
    expect(mocks.persistNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-jefe",
        type: "order_escalation_t0",
        resourceId: "task-t48",
      }),
      expect.anything(),
    );
    expect(mocks.persistNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-ministro",
        type: "order_escalation_t48",
        resourceId: "task-t48",
      }),
      expect.anything(),
    );

    // Segunda ejecución: 0 envíos nuevos
    mocks.selectResults.push(
      [
        {
          id: "task-t0",
          title: "Orden reciente vencida",
          dueDate: dueT0,
          orderFolio: "ORD-2026-0001",
          projectId: "proj-1",
          workspaceId: "ws-1",
          assigneeName: "Resp. 1",
        },
        {
          id: "task-t48",
          title: "Orden crítica 50h",
          dueDate: dueT48,
          orderFolio: "ORD-2026-0002",
          projectId: "proj-1",
          workspaceId: "ws-1",
          assigneeName: "Resp. 2",
        },
      ],
      [
        { workspaceId: "ws-1", userId: "user-jefe", role: "jefe_despacho" },
        { workspaceId: "ws-1", userId: "user-ministro", role: "ministro" },
      ],
    );

    const secondRun = await checkOrderEscalations(now);
    expect(secondRun).toEqual({ degraded: false, sentCount: 0 });
  });

  it("usa roles con recibeEscalamiento cuando un nivel personalizado tiene rolesDestinatarios vacío", async () => {
    const dueDate = new Date("2026-11-25T10:00:00.000Z");
    const now = new Date("2026-11-26T12:00:00.000Z");

    mocks.getEscalationLevels.mockResolvedValue([
      {
        id: "t24_custom",
        clave: "t24_custom",
        nombre: "Alerta 24h",
        horasTrasVencimiento: 24,
        rolesDestinatarios: [],
        orden: 1,
        activo: true,
      },
    ]);
    mocks.persistNotification.mockImplementation(async (input) => ({
      id: `notif-${input.userId}`,
      ...input,
    }));

    mocks.selectResults.push(
      [
        {
          id: "task-custom",
          title: "Orden personalizada",
          dueDate,
          orderFolio: "ORD-2026-0009",
          projectId: "proj-1",
          workspaceId: "ws-1",
          assigneeName: "Resp. 3",
        },
      ],
      [
        { workspaceId: "ws-1", userId: "user-sup", role: "supervisor" },
        { workspaceId: "ws-1", userId: "user-resp", role: "responsable" },
      ],
    );

    const result = await checkOrderEscalations(now);
    expect(result).toEqual({ degraded: false, sentCount: 1 });
    expect(mocks.persistNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-sup",
        type: "order_escalation",
        title: "Alerta 24h",
      }),
      expect.anything(),
    );
  });
});
