import { describe, expect, it } from "vite-plus/test";
import {
  calcularDiasAtraso,
  calcularPorcentajeOrden,
  calcularSeguimientoPorUnidad,
  calcularTotalesPorUnidad,
  evaluarSemaforoUnidad,
  normalizePorcentajeConEstado,
  porcentajeEfectivo,
  rankearCumplimientoUnidades,
  rankearSeguimientoUnidades,
  type SemaforoUnidadUmbrales,
  type TotalPorUnidad,
  type UnidadBaseCalculo,
} from "./calculo";

describe("normalizePorcentajeConEstado", () => {
  it("forces 100 when cuentaComoCumplido is true and 0 when excluirDePromedio is true", () => {
    expect(
      normalizePorcentajeConEstado(
        { cuentaComoCumplido: true, excluirDePromedio: false },
        15,
      ),
    ).toBe(100);
    expect(
      normalizePorcentajeConEstado(
        { cuentaComoCumplido: false, excluirDePromedio: true },
        80,
      ),
    ).toBe(0);
  });

  it("uses porcentajePorDefecto when percentage is omitted and clamps explicit values", () => {
    expect(
      normalizePorcentajeConEstado({
        cuentaComoCumplido: false,
        excluirDePromedio: false,
        porcentajePorDefecto: 25,
      }),
    ).toBe(25);
    expect(
      normalizePorcentajeConEstado(
        { cuentaComoCumplido: false, excluirDePromedio: false },
        42.6,
      ),
    ).toBe(43);
    expect(normalizePorcentajeConEstado(null, 150)).toBe(100);
    expect(normalizePorcentajeConEstado(null, -10)).toBe(0);
    expect(normalizePorcentajeConEstado(null, Number.NaN)).toBe(0);
  });
});

describe("porcentajeEfectivo", () => {
  it("returns 100 for cuentaComoCumplido, null for excluirDePromedio, and clamped value otherwise", () => {
    expect(
      porcentajeEfectivo({
        cuentaComoCumplido: true,
        excluirDePromedio: false,
        porcentaje: 20,
      }),
    ).toBe(100);
    expect(
      porcentajeEfectivo({
        cuentaComoCumplido: false,
        excluirDePromedio: true,
        porcentaje: 50,
      }),
    ).toBeNull();
    expect(
      porcentajeEfectivo({
        cuentaComoCumplido: false,
        excluirDePromedio: false,
        porcentaje: 65.4,
      }),
    ).toBe(65);
    expect(
      porcentajeEfectivo({
        cuentaComoCumplido: false,
        excluirDePromedio: false,
        porcentaje: 120,
      }),
    ).toBe(100);
  });
});

describe("calcularPorcentajeOrden", () => {
  it("returns null percentages when empty or all units are excluded from average", () => {
    expect(calcularPorcentajeOrden([])).toEqual({
      completadoPct: null,
      faltantePct: null,
      aplicables: 0,
      cumplidas: 0,
    });

    expect(
      calcularPorcentajeOrden([
        { cuentaComoCumplido: false, excluirDePromedio: true, porcentaje: 100 },
        { cuentaComoCumplido: false, excluirDePromedio: true, porcentaje: 0 },
      ]),
    ).toEqual({
      completadoPct: null,
      faltantePct: null,
      aplicables: 0,
      cumplidas: 0,
    });
  });

  it("excludes non-applicable units and averages applicable ones using cuentaComoCumplido", () => {
    const result = calcularPorcentajeOrden([
      { cuentaComoCumplido: true, excluirDePromedio: false, porcentaje: 10 },
      { cuentaComoCumplido: false, excluirDePromedio: false, porcentaje: 50 },
      { cuentaComoCumplido: false, excluirDePromedio: false, porcentaje: 0 },
      { cuentaComoCumplido: false, excluirDePromedio: true, porcentaje: 100 },
    ]);

    expect(result).toEqual({
      completadoPct: 50,
      faltantePct: 50,
      aplicables: 3,
      cumplidas: 1,
    });
  });

  it("counts 100% progress as fulfilled even if state flag is false and rounds average", () => {
    const result = calcularPorcentajeOrden([
      { cuentaComoCumplido: false, excluirDePromedio: false, porcentaje: 100 },
      { cuentaComoCumplido: false, excluirDePromedio: false, porcentaje: 50 },
      { cuentaComoCumplido: false, excluirDePromedio: false, porcentaje: 50 },
    ]);

    expect(result).toEqual({
      completadoPct: 67,
      faltantePct: 33,
      aplicables: 3,
      cumplidas: 1,
    });
  });
});

describe("calcularTotalesPorUnidad", () => {
  const unidades: UnidadBaseCalculo[] = [
    {
      id: "u1",
      nombre: "Unidad Alfa",
      sigla: "UA",
      color: "#4B5D3A",
      orden: 2,
    },
    {
      id: "u2",
      nombre: "Unidad Beta",
      sigla: "UB",
      color: "#0F4C81",
      orden: 3,
    },
    {
      id: "u3",
      nombre: "Unidad Gamma",
      sigla: "UG",
      color: "#0284C7",
      orden: 4,
    },
  ];

  it("computes totals and excludes units marked excluirDePromedio", () => {
    const totales = calcularTotalesPorUnidad(unidades, [
      {
        asignaciones: [
          {
            granUnidadId: "u1",
            cuentaComoCumplido: true,
            excluirDePromedio: false,
            porcentaje: 100,
          },
          {
            granUnidadId: "u2",
            cuentaComoCumplido: false,
            excluirDePromedio: false,
            porcentaje: 50,
          },
          {
            granUnidadId: "u3",
            cuentaComoCumplido: false,
            excluirDePromedio: true,
            porcentaje: 0,
          },
        ],
      },
      {
        asignaciones: [
          {
            granUnidadId: "u1",
            cuentaComoCumplido: false,
            excluirDePromedio: false,
            porcentaje: 0,
          },
          {
            granUnidadId: "u2",
            cuentaComoCumplido: true,
            excluirDePromedio: false,
            porcentaje: 100,
          },
          {
            granUnidadId: "u_unknown",
            cuentaComoCumplido: true,
            excluirDePromedio: false,
            porcentaje: 100,
          },
        ],
      },
    ]);

    expect(totales).toEqual([
      {
        granUnidadId: "u1",
        nombre: "Unidad Alfa",
        sigla: "UA",
        color: "#4B5D3A",
        orden: 2,
        totalAsignadas: 2,
        completadas: 1,
        noCompletadas: 1,
        porcentajePromedio: 50,
      },
      {
        granUnidadId: "u2",
        nombre: "Unidad Beta",
        sigla: "UB",
        color: "#0F4C81",
        orden: 3,
        totalAsignadas: 2,
        completadas: 1,
        noCompletadas: 1,
        porcentajePromedio: 75,
      },
      {
        granUnidadId: "u3",
        nombre: "Unidad Gamma",
        sigla: "UG",
        color: "#0284C7",
        orden: 4,
        totalAsignadas: 0,
        completadas: 0,
        noCompletadas: 0,
        porcentajePromedio: null,
      },
    ]);
  });
});

describe("rankearCumplimientoUnidades", () => {
  it("orders assigned units by percentage desc, completadas desc, orden asc, and puts unassigned last", () => {
    const input: TotalPorUnidad[] = [
      {
        granUnidadId: "u4",
        nombre: "Unidad Delta",
        sigla: "UD",
        color: "#6B2138",
        orden: 5,
        totalAsignadas: 0,
        completadas: 0,
        noCompletadas: 0,
        porcentajePromedio: null,
      },
      {
        granUnidadId: "u2",
        nombre: "Unidad Beta",
        sigla: "UB",
        color: "#0F4C81",
        orden: 3,
        totalAsignadas: 2,
        completadas: 1,
        noCompletadas: 1,
        porcentajePromedio: 75,
      },
      {
        granUnidadId: "u1",
        nombre: "Unidad Alfa",
        sigla: "UA",
        color: "#4B5D3A",
        orden: 2,
        totalAsignadas: 4,
        completadas: 3,
        noCompletadas: 1,
        porcentajePromedio: 75,
      },
      {
        granUnidadId: "u3",
        nombre: "Unidad Central",
        sigla: "UC",
        color: "#1E3A5F",
        orden: 1,
        totalAsignadas: 2,
        completadas: 2,
        noCompletadas: 0,
        porcentajePromedio: 100,
      },
      {
        granUnidadId: "u5",
        nombre: "Unidad Gamma",
        sigla: "UG",
        color: "#0284C7",
        orden: 4,
        totalAsignadas: 0,
        completadas: 0,
        noCompletadas: 0,
        porcentajePromedio: null,
      },
    ];

    const ranked = rankearCumplimientoUnidades(input);
    expect(ranked.map((r) => r.sigla)).toEqual(["UC", "UA", "UB", "UG", "UD"]);
    expect(input[0]?.sigla).toBe("UD");
  });
});

describe("calcularDiasAtraso", () => {
  const now = new Date("2026-11-26T15:00:00Z"); // 11:00 America/Caracas

  it("returns 0 when dueDate is null, today, or future, and positive calendar days when overdue", () => {
    expect(calcularDiasAtraso(null, now)).toBe(0);
    expect(calcularDiasAtraso(new Date("2026-11-26T10:00:00Z"), now)).toBe(0);
    expect(calcularDiasAtraso(new Date("2026-11-27T12:00:00Z"), now)).toBe(0);
    expect(calcularDiasAtraso(new Date("2026-11-25T16:00:00Z"), now)).toBe(1);
    expect(calcularDiasAtraso(new Date("2026-11-20T16:00:00Z"), now)).toBe(6);
  });
});

describe("evaluarSemaforoUnidad", () => {
  const umbrales: SemaforoUnidadUmbrales = {
    verdeMinPct: 80,
    ambarMinPct: 50,
    ambarDiasAtraso: 1,
    rojoDiasAtraso: 5,
    rojoMinVencidas: 2,
  };

  it("returns sin_datos when unit has no assigned orders", () => {
    expect(
      evaluarSemaforoUnidad(
        {
          totalAsignadas: 0,
          porcentajePromedio: null,
          vencidas: 0,
          maxDiasAtraso: 0,
        },
        umbrales,
      ).semaforo,
    ).toBe("sin_datos");
  });

  it("evaluates verde, ambar, and rojo strictly from configured thresholds", () => {
    expect(
      evaluarSemaforoUnidad(
        {
          totalAsignadas: 3,
          porcentajePromedio: 85,
          vencidas: 0,
          maxDiasAtraso: 0,
        },
        umbrales,
      ).semaforo,
    ).toBe("verde");

    // High % but 1 overdue order >= ambarDiasAtraso -> ambar
    expect(
      evaluarSemaforoUnidad(
        {
          totalAsignadas: 3,
          porcentajePromedio: 90,
          vencidas: 1,
          maxDiasAtraso: 2,
        },
        umbrales,
      ).semaforo,
    ).toBe("ambar");

    // Medium % without overdue -> ambar
    expect(
      evaluarSemaforoUnidad(
        {
          totalAsignadas: 3,
          porcentajePromedio: 67,
          vencidas: 0,
          maxDiasAtraso: 0,
        },
        umbrales,
      ).semaforo,
    ).toBe("ambar");

    // Below ambarMinPct -> rojo
    expect(
      evaluarSemaforoUnidad(
        {
          totalAsignadas: 3,
          porcentajePromedio: 49,
          vencidas: 0,
          maxDiasAtraso: 0,
        },
        umbrales,
      ).semaforo,
    ).toBe("rojo");

    // Overdue days >= rojoDiasAtraso -> rojo even if % is high
    expect(
      evaluarSemaforoUnidad(
        {
          totalAsignadas: 3,
          porcentajePromedio: 90,
          vencidas: 1,
          maxDiasAtraso: 5,
        },
        umbrales,
      ).semaforo,
    ).toBe("rojo");

    // Overdue count >= rojoMinVencidas -> rojo even with 1 day delay
    expect(
      evaluarSemaforoUnidad(
        {
          totalAsignadas: 4,
          porcentajePromedio: 80,
          vencidas: 2,
          maxDiasAtraso: 1,
        },
        umbrales,
      ).semaforo,
    ).toBe("rojo");

    // Custom stricter thresholds change the classification without hardcoded rules
    expect(
      evaluarSemaforoUnidad(
        {
          totalAsignadas: 3,
          porcentajePromedio: 85,
          vencidas: 0,
          maxDiasAtraso: 0,
        },
        { ...umbrales, verdeMinPct: 95, ambarMinPct: 90 },
      ).semaforo,
    ).toBe("rojo");
  });
});

describe("calcularSeguimientoPorUnidad y rankearSeguimientoUnidades", () => {
  const now = new Date("2026-11-26T15:00:00Z");
  const umbrales: SemaforoUnidadUmbrales = {
    verdeMinPct: 80,
    ambarMinPct: 50,
    ambarDiasAtraso: 1,
    rojoDiasAtraso: 5,
    rojoMinVencidas: 2,
  };

  const unidades = [
    {
      id: "u1",
      nombre: "Unidad Alfa",
      sigla: "UA",
      color: "#16A34A",
      orden: 1,
    },
    {
      id: "u2",
      nombre: "Unidad Beta",
      sigla: "UB",
      color: "#D97706",
      orden: 2,
    },
    {
      id: "u3",
      nombre: "Unidad Gamma",
      sigla: "UG",
      color: "#DC2626",
      orden: 3,
    },
    {
      id: "u4",
      nombre: "Unidad Delta",
      sigla: "UD",
      color: "#64748B",
      orden: 4,
    },
  ];

  const baseTask = {
    projectId: "p1",
    projectName: "Proyecto Prueba",
    projectSlug: "PRU",
    status: "in-progress",
    statusName: "En curso",
    isFinal: false,
    priority: "high",
    isOrder: true,
    orderClosureStatus: "abierta",
    ejeId: null,
    ejeAccion: null,
    objetivoId: null,
    objetivoEstrategico: null,
    responsable: null,
  };

  it("computes traffic light, overdue counts, most delayed order, and ranks by criticidad/cumplimiento", () => {
    const items = calcularSeguimientoPorUnidad(
      unidades,
      [
        {
          ...baseTask,
          id: "t1",
          number: 1,
          title: "Orden vencida 6 días",
          orderFolio: "ORD-2026-0001",
          dueDate: new Date("2026-11-20T16:00:00Z"),
          asignaciones: [
            {
              granUnidadId: "u1",
              estadoId: "e-ok",
              estadoNombre: "Cumplida",
              estadoColor: "#16A34A",
              cuentaComoCumplido: true,
              excluirDePromedio: false,
              porcentaje: 100,
              nota: null,
              actualizadoEn: now,
            },
            {
              granUnidadId: "u2",
              estadoId: "e-mid",
              estadoNombre: "En ejecución",
              estadoColor: "#D97706",
              cuentaComoCumplido: false,
              excluirDePromedio: false,
              porcentaje: 60,
              nota: null,
              actualizadoEn: now,
            },
            {
              granUnidadId: "u3",
              estadoId: "e-pend",
              estadoNombre: "Pendiente",
              estadoColor: "#DC2626",
              cuentaComoCumplido: false,
              excluirDePromedio: false,
              porcentaje: 10,
              nota: null,
              actualizadoEn: now,
            },
          ],
        },
        {
          ...baseTask,
          id: "t2",
          number: 2,
          title: "Orden a tiempo",
          orderFolio: "ORD-2026-0002",
          dueDate: new Date("2026-12-05T16:00:00Z"),
          asignaciones: [
            {
              granUnidadId: "u1",
              estadoId: "e-ok",
              estadoNombre: "Cumplida",
              estadoColor: "#16A34A",
              cuentaComoCumplido: true,
              excluirDePromedio: false,
              porcentaje: 100,
              nota: null,
              actualizadoEn: now,
            },
            {
              granUnidadId: "u2",
              estadoId: "e-mid",
              estadoNombre: "En ejecución",
              estadoColor: "#D97706",
              cuentaComoCumplido: false,
              excluirDePromedio: false,
              porcentaje: 70,
              nota: null,
              actualizadoEn: now,
            },
          ],
        },
      ],
      umbrales,
      { now },
    );

    const ua = items.find((i) => i.sigla === "UA");
    const ub = items.find((i) => i.sigla === "UB");
    const ug = items.find((i) => i.sigla === "UG");
    const ud = items.find((i) => i.sigla === "UD");

    // UA fulfilled its own overdue task -> 0 overdue, 100%, verde
    expect(ua?.semaforo).toBe("verde");
    expect(ua?.vencidas).toBe(0);
    expect(ua?.porcentajePromedio).toBe(100);
    expect(ua?.ordenMasAtrasada).toBeNull();

    // UB has 65% avg AND 1 order 6 days overdue (>= 5d) -> rojo
    expect(ub?.semaforo).toBe("rojo");
    expect(ub?.vencidas).toBe(1);
    expect(ub?.maxDiasAtraso).toBe(6);
    expect(ub?.porcentajePromedio).toBe(65);
    expect(ub?.ordenMasAtrasada?.taskId).toBe("t1");

    // UG has 10% and 6 days overdue -> rojo
    expect(ug?.semaforo).toBe("rojo");
    expect(ug?.porcentajePromedio).toBe(10);

    // UD has no orders -> sin_datos
    expect(ud?.semaforo).toBe("sin_datos");

    // Ranking criticidad: UG (rojo 10%) before UB (rojo 65%), then UA (verde), then UD (sin_datos)
    expect(
      rankearSeguimientoUnidades(items, "criticidad").map((i) => i.sigla),
    ).toEqual(["UG", "UB", "UA", "UD"]);

    // Ranking cumplimiento: UA (100%) -> UB (65%) -> UG (10%) -> UD (null)
    expect(
      rankearSeguimientoUnidades(items, "cumplimiento").map((i) => i.sigla),
    ).toEqual(["UA", "UB", "UG", "UD"]);
  });
});
