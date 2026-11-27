export type EstadoAvanceCalculo = {
  id?: string | null;
  cuentaComoCumplido: boolean;
  excluirDePromedio?: boolean;
  porcentajePorDefecto?: number | null;
};

export type AsignacionUnidadCalculo = {
  granUnidadId: string;
  estadoId?: string | null;
  cuentaComoCumplido: boolean;
  excluirDePromedio?: boolean;
  porcentaje: number;
};

export type UnidadBaseCalculo = {
  id: string;
  nombre: string;
  sigla: string;
  color: string;
  orden: number;
};

export type PorcentajeOrdenResult = {
  completadoPct: number | null;
  faltantePct: number | null;
  aplicables: number;
  cumplidas: number;
};

export type TotalPorUnidad = {
  granUnidadId: string;
  nombre: string;
  sigla: string;
  color: string;
  orden: number;
  totalAsignadas: number;
  completadas: number;
  noCompletadas: number;
  porcentajePromedio: number | null;
};

export type SemaforoUnidadColor = "verde" | "ambar" | "rojo" | "sin_datos";

export type SemaforoUnidadUmbrales = {
  verdeMinPct: number;
  ambarMinPct: number;
  ambarDiasAtraso: number;
  rojoDiasAtraso: number;
  rojoMinVencidas: number;
};

export type OrdenMasAtrasadaResumen = {
  taskId: string;
  projectId: string;
  projectSlug: string;
  number: number | null;
  orderFolio: string | null;
  title: string;
  dueDate: Date | null;
  diasAtraso: number;
  porcentajeUnidad: number;
  estadoNombre: string | null;
  estadoColor: string | null;
};

export type AsignacionDetalleCalculo = AsignacionUnidadCalculo & {
  estadoNombre: string | null;
  estadoColor: string | null;
  nota: string | null;
  actualizadoEn: Date;
};

export type TareaSeguimientoInput<TResponsable = unknown> = {
  id: string;
  projectId: string;
  projectName: string;
  projectSlug: string;
  number: number | null;
  title: string;
  status: string;
  statusName: string | null;
  isFinal: boolean;
  priority: string;
  dueDate: Date | null;
  isOrder: boolean;
  orderFolio: string | null;
  orderClosureStatus: string;
  ejeId: string | null;
  ejeAccion: string | null;
  objetivoId: string | null;
  objetivoEstrategico: string | null;
  responsable: TResponsable;
  asignaciones: ReadonlyArray<AsignacionDetalleCalculo>;
};

export type OrdenEnUnidadCalculo<TResponsable = unknown> = {
  taskId: string;
  projectId: string;
  projectName: string;
  projectSlug: string;
  number: number | null;
  title: string;
  status: string;
  statusName: string | null;
  isFinal: boolean;
  priority: string;
  dueDate: Date | null;
  isOrder: boolean;
  orderFolio: string | null;
  orderClosureStatus: string;
  ejeId: string | null;
  ejeAccion: string | null;
  objetivoId: string | null;
  objetivoEstrategico: string | null;
  responsable: TResponsable;
  estadoId: string | null;
  estadoNombre: string | null;
  estadoColor: string | null;
  cuentaComoCumplido: boolean;
  excluirDePromedio: boolean;
  porcentajeUnidad: number;
  ordenCompletadoPct: number | null;
  nota: string | null;
  actualizadoEn: Date;
  diasAtraso: number;
  estaVencida: boolean;
};

export type SeguimientoPorUnidadItem<TResponsable = unknown> = {
  granUnidadId: string;
  nombre: string;
  sigla: string;
  color: string;
  insignia: string | null;
  orden: number;
  totalAsignadas: number;
  completadas: number;
  enCurso: number;
  pendientes: number;
  noCompletadas: number;
  vencidas: number;
  maxDiasAtraso: number;
  porcentajePromedio: number | null;
  semaforo: SemaforoUnidadColor;
  semaforoMotivo: string;
  ordenMasAtrasada: OrdenMasAtrasadaResumen | null;
  ordenes: OrdenEnUnidadCalculo<TResponsable>[];
};

export type SeguimientoRankMode = "criticidad" | "cumplimiento" | "orden";

export function clampPorcentaje(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Normaliza el porcentaje almacenado según las reglas configuradas en el catálogo de estados.
 */
export function normalizePorcentajeConEstado(
  estado: EstadoAvanceCalculo | null | undefined,
  porcentaje?: number | null,
): number {
  if (estado?.excluirDePromedio) return 0;
  if (estado?.cuentaComoCumplido) return 100;
  if (porcentaje !== undefined && porcentaje !== null) {
    return clampPorcentaje(porcentaje);
  }
  if (
    estado?.porcentajePorDefecto !== undefined &&
    estado?.porcentajePorDefecto !== null
  ) {
    return clampPorcentaje(estado.porcentajePorDefecto);
  }
  return 0;
}

/**
 * Devuelve el porcentaje efectivo para promedio (null si el estado excluye del promedio).
 */
export function porcentajeEfectivo(
  item: Pick<
    AsignacionUnidadCalculo,
    "cuentaComoCumplido" | "excluirDePromedio" | "porcentaje"
  >,
): number | null {
  if (item.excluirDePromedio) return null;
  if (item.cuentaComoCumplido) return 100;
  return clampPorcentaje(item.porcentaje);
}

/**
 * Determina si una asignación de unidad cuenta como cumplida.
 */
export function esUnidadCumplida(
  item: Pick<
    AsignacionUnidadCalculo,
    "cuentaComoCumplido" | "excluirDePromedio" | "porcentaje"
  >,
): boolean {
  if (item.excluirDePromedio) return false;
  return item.cuentaComoCumplido || clampPorcentaje(item.porcentaje) === 100;
}

/**
 * Calcula el avance promedio y las unidades cumplidas de una orden/tarea.
 */
export function calcularPorcentajeOrden(
  asignaciones: ReadonlyArray<
    Pick<
      AsignacionUnidadCalculo,
      "cuentaComoCumplido" | "excluirDePromedio" | "porcentaje"
    >
  >,
): PorcentajeOrdenResult {
  const aplicables = asignaciones.filter((item) => !item.excluirDePromedio);
  if (aplicables.length === 0) {
    return {
      completadoPct: null,
      faltantePct: null,
      aplicables: 0,
      cumplidas: 0,
    };
  }

  let suma = 0;
  let cumplidas = 0;

  for (const item of aplicables) {
    const efectivo = porcentajeEfectivo(item) ?? 0;
    suma += efectivo;
    if (esUnidadCumplida(item)) {
      cumplidas += 1;
    }
  }

  const completadoPct = Math.round(suma / aplicables.length);
  return {
    completadoPct,
    faltantePct: 100 - completadoPct,
    aplicables: aplicables.length,
    cumplidas,
  };
}

/**
 * Agrega totales y porcentaje promedio por cada Gran Unidad sobre asignaciones aplicables.
 */
export function calcularTotalesPorUnidad(
  unidades: ReadonlyArray<UnidadBaseCalculo>,
  tareasConAsignaciones: ReadonlyArray<{
    asignaciones: ReadonlyArray<AsignacionUnidadCalculo>;
  }>,
): TotalPorUnidad[] {
  const stats = new Map<
    string,
    { totalAsignadas: number; completadas: number; sumaPct: number }
  >();

  for (const unidad of unidades) {
    stats.set(unidad.id, { totalAsignadas: 0, completadas: 0, sumaPct: 0 });
  }

  for (const tarea of tareasConAsignaciones) {
    for (const asignacion of tarea.asignaciones) {
      if (asignacion.excluirDePromedio) continue;
      const bucket = stats.get(asignacion.granUnidadId);
      if (!bucket) continue;

      const efectivo = porcentajeEfectivo(asignacion) ?? 0;
      bucket.totalAsignadas += 1;
      bucket.sumaPct += efectivo;
      if (esUnidadCumplida(asignacion)) {
        bucket.completadas += 1;
      }
    }
  }

  return unidades.map((unidad) => {
    const bucket = stats.get(unidad.id) ?? {
      totalAsignadas: 0,
      completadas: 0,
      sumaPct: 0,
    };
    const totalAsignadas = bucket.totalAsignadas;
    const completadas = bucket.completadas;
    return {
      granUnidadId: unidad.id,
      nombre: unidad.nombre,
      sigla: unidad.sigla,
      color: unidad.color,
      orden: unidad.orden,
      totalAsignadas,
      completadas,
      noCompletadas: totalAsignadas - completadas,
      porcentajePromedio:
        totalAsignadas > 0 ? Math.round(bucket.sumaPct / totalAsignadas) : null,
    };
  });
}

/**
 * Ordena las unidades por cumplimiento: primero las que tienen asignaciones,
 * por porcentaje promedio descendente, luego completadas descendente y orden ascendente.
 */
export function rankearCumplimientoUnidades(
  totales: ReadonlyArray<TotalPorUnidad>,
): TotalPorUnidad[] {
  return [...totales].sort((a, b) => {
    const aHas = a.totalAsignadas > 0 ? 1 : 0;
    const bHas = b.totalAsignadas > 0 ? 1 : 0;
    if (aHas !== bHas) return bHas - aHas;

    const aPct = a.porcentajePromedio ?? -1;
    const bPct = b.porcentajePromedio ?? -1;
    if (aPct !== bPct) return bPct - aPct;

    if (a.completadas !== b.completadas) {
      return b.completadas - a.completadas;
    }

    return a.orden - b.orden;
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;

function formatCalendarDayKey(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
}

/**
 * Calcula días calendario completos de atraso respecto al día actual en la zona horaria dada.
 * Devuelve 0 si no tiene fecha límite o si vence hoy o en el futuro.
 */
export function calcularDiasAtraso(
  dueDate: Date | null | undefined,
  now = new Date(),
  timeZone = "UTC",
): number {
  if (!dueDate) return 0;
  const todayKey = formatCalendarDayKey(now, timeZone);
  const dueKey = formatCalendarDayKey(dueDate, timeZone);
  if (dueKey >= todayKey) return 0;

  const startTodayUtc = Date.parse(`${todayKey}T00:00:00Z`);
  const startDueUtc = Date.parse(`${dueKey}T00:00:00Z`);
  if (!Number.isFinite(startTodayUtc) || !Number.isFinite(startDueUtc)) {
    return 0;
  }
  return Math.max(1, Math.round((startTodayUtc - startDueUtc) / DAY_MS));
}

/**
 * Evalúa el semáforo de una Gran Unidad exclusivamente con los umbrales recibidos desde BD.
 */
export function evaluarSemaforoUnidad(
  stats: {
    totalAsignadas: number;
    porcentajePromedio: number | null;
    vencidas: number;
    maxDiasAtraso: number;
  },
  umbrales: SemaforoUnidadUmbrales,
): { semaforo: SemaforoUnidadColor; motivo: string } {
  if (stats.totalAsignadas === 0 || stats.porcentajePromedio === null) {
    return { semaforo: "sin_datos", motivo: "Sin órdenes asignadas" };
  }

  if (stats.porcentajePromedio < umbrales.ambarMinPct) {
    return {
      semaforo: "rojo",
      motivo: `Cumplimiento ${stats.porcentajePromedio}% (< ${umbrales.ambarMinPct}%)`,
    };
  }

  if (
    umbrales.rojoDiasAtraso > 0 &&
    stats.vencidas > 0 &&
    stats.maxDiasAtraso >= umbrales.rojoDiasAtraso
  ) {
    return {
      semaforo: "rojo",
      motivo: `Atraso de ${stats.maxDiasAtraso} ${stats.maxDiasAtraso === 1 ? "día" : "días"} (≥ ${umbrales.rojoDiasAtraso} d)`,
    };
  }

  if (
    umbrales.rojoMinVencidas > 0 &&
    stats.vencidas >= umbrales.rojoMinVencidas
  ) {
    return {
      semaforo: "rojo",
      motivo: `${stats.vencidas} ${stats.vencidas === 1 ? "orden vencida" : "órdenes vencidas"} (≥ ${umbrales.rojoMinVencidas})`,
    };
  }

  if (stats.porcentajePromedio < umbrales.verdeMinPct) {
    return {
      semaforo: "ambar",
      motivo: `Cumplimiento ${stats.porcentajePromedio}% (< ${umbrales.verdeMinPct}%)`,
    };
  }

  if (stats.vencidas > 0 && stats.maxDiasAtraso >= umbrales.ambarDiasAtraso) {
    return {
      semaforo: "ambar",
      motivo: `${stats.vencidas} ${stats.vencidas === 1 ? "orden vencida" : "órdenes vencidas"} (${stats.maxDiasAtraso} d de atraso)`,
    };
  }

  return { semaforo: "verde", motivo: "En cumplimiento" };
}

/**
 * Construye el seguimiento consolidado por cada Gran Unidad con semáforo, vencidas,
 * orden más atrasada y lista de órdenes para drill-down.
 */
export function calcularSeguimientoPorUnidad<TResponsable = unknown>(
  unidades: ReadonlyArray<UnidadBaseCalculo & { insignia?: string | null }>,
  tareas: ReadonlyArray<TareaSeguimientoInput<TResponsable>>,
  umbrales: SemaforoUnidadUmbrales,
  options?: { now?: Date; timeZone?: string },
): SeguimientoPorUnidadItem<TResponsable>[] {
  const now = options?.now ?? new Date();
  const timeZone = options?.timeZone ?? "UTC";

  const buckets = new Map<
    string,
    {
      totalAsignadas: number;
      completadas: number;
      enCurso: number;
      pendientes: number;
      sumaPct: number;
      vencidas: number;
      maxDiasAtraso: number;
      ordenMasAtrasada: OrdenMasAtrasadaResumen | null;
      ordenes: OrdenEnUnidadCalculo<TResponsable>[];
    }
  >();

  for (const unidad of unidades) {
    buckets.set(unidad.id, {
      totalAsignadas: 0,
      completadas: 0,
      enCurso: 0,
      pendientes: 0,
      sumaPct: 0,
      vencidas: 0,
      maxDiasAtraso: 0,
      ordenMasAtrasada: null,
      ordenes: [],
    });
  }

  for (const tarea of tareas) {
    const ordenPct = calcularPorcentajeOrden(tarea.asignaciones).completadoPct;
    const ordenCerrada =
      tarea.isFinal ||
      tarea.orderClosureStatus === "aprobada" ||
      tarea.orderClosureStatus === "cerrada";
    const diasAtrasoBase = ordenCerrada
      ? 0
      : calcularDiasAtraso(tarea.dueDate, now, timeZone);

    for (const asig of tarea.asignaciones) {
      const bucket = buckets.get(asig.granUnidadId);
      if (!bucket) continue;

      const unidadCumplida = esUnidadCumplida(asig);
      const pctUnidad = asig.excluirDePromedio
        ? 0
        : (porcentajeEfectivo(asig) ?? 0);
      const diasAtraso =
        asig.excluirDePromedio || unidadCumplida ? 0 : diasAtrasoBase;
      const estaVencida = diasAtraso > 0;

      bucket.ordenes.push({
        taskId: tarea.id,
        projectId: tarea.projectId,
        projectName: tarea.projectName,
        projectSlug: tarea.projectSlug,
        number: tarea.number,
        title: tarea.title,
        status: tarea.status,
        statusName: tarea.statusName,
        isFinal: tarea.isFinal,
        priority: tarea.priority,
        dueDate: tarea.dueDate,
        isOrder: tarea.isOrder,
        orderFolio: tarea.orderFolio,
        orderClosureStatus: tarea.orderClosureStatus,
        ejeId: tarea.ejeId,
        ejeAccion: tarea.ejeAccion,
        objetivoId: tarea.objetivoId,
        objetivoEstrategico: tarea.objetivoEstrategico,
        responsable: tarea.responsable,
        estadoId: asig.estadoId ?? null,
        estadoNombre: asig.estadoNombre,
        estadoColor: asig.estadoColor,
        cuentaComoCumplido: asig.cuentaComoCumplido,
        excluirDePromedio: Boolean(asig.excluirDePromedio),
        porcentajeUnidad: pctUnidad,
        ordenCompletadoPct: ordenPct,
        nota: asig.nota,
        actualizadoEn: asig.actualizadoEn,
        diasAtraso,
        estaVencida,
      });

      if (asig.excluirDePromedio) continue;

      bucket.totalAsignadas += 1;
      bucket.sumaPct += pctUnidad;

      if (unidadCumplida) {
        bucket.completadas += 1;
      } else if (pctUnidad > 0) {
        bucket.enCurso += 1;
      } else {
        bucket.pendientes += 1;
      }

      if (estaVencida) {
        bucket.vencidas += 1;
        if (diasAtraso > bucket.maxDiasAtraso) {
          bucket.maxDiasAtraso = diasAtraso;
        }
        const current = bucket.ordenMasAtrasada;
        const shouldReplace =
          !current ||
          diasAtraso > current.diasAtraso ||
          (diasAtraso === current.diasAtraso &&
            pctUnidad < current.porcentajeUnidad) ||
          (diasAtraso === current.diasAtraso &&
            pctUnidad === current.porcentajeUnidad &&
            (tarea.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER) <
              (current.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER));

        if (shouldReplace) {
          bucket.ordenMasAtrasada = {
            taskId: tarea.id,
            projectId: tarea.projectId,
            projectSlug: tarea.projectSlug,
            number: tarea.number,
            orderFolio: tarea.orderFolio,
            title: tarea.title,
            dueDate: tarea.dueDate,
            diasAtraso,
            porcentajeUnidad: pctUnidad,
            estadoNombre: asig.estadoNombre,
            estadoColor: asig.estadoColor,
          };
        }
      }
    }
  }

  return unidades.map((unidad) => {
    const bucket = buckets.get(unidad.id) ?? {
      totalAsignadas: 0,
      completadas: 0,
      enCurso: 0,
      pendientes: 0,
      sumaPct: 0,
      vencidas: 0,
      maxDiasAtraso: 0,
      ordenMasAtrasada: null,
      ordenes: [],
    };
    const porcentajePromedio =
      bucket.totalAsignadas > 0
        ? Math.round(bucket.sumaPct / bucket.totalAsignadas)
        : null;

    const { semaforo, motivo } = evaluarSemaforoUnidad(
      {
        totalAsignadas: bucket.totalAsignadas,
        porcentajePromedio,
        vencidas: bucket.vencidas,
        maxDiasAtraso: bucket.maxDiasAtraso,
      },
      umbrales,
    );

    bucket.ordenes.sort((a, b) => {
      if (a.estaVencida !== b.estaVencida) return a.estaVencida ? -1 : 1;
      if (a.diasAtraso !== b.diasAtraso) return b.diasAtraso - a.diasAtraso;
      const aDone = a.cuentaComoCumplido || a.porcentajeUnidad === 100;
      const bDone = b.cuentaComoCumplido || b.porcentajeUnidad === 100;
      if (aDone !== bDone) return aDone ? 1 : -1;
      const aDue = a.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bDue = b.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
      if (aDue !== bDue) return aDue - bDue;
      return a.porcentajeUnidad - b.porcentajeUnidad;
    });

    return {
      granUnidadId: unidad.id,
      nombre: unidad.nombre,
      sigla: unidad.sigla,
      color: unidad.color,
      insignia: unidad.insignia ?? null,
      orden: unidad.orden,
      totalAsignadas: bucket.totalAsignadas,
      completadas: bucket.completadas,
      enCurso: bucket.enCurso,
      pendientes: bucket.pendientes,
      noCompletadas: bucket.totalAsignadas - bucket.completadas,
      vencidas: bucket.vencidas,
      maxDiasAtraso: bucket.maxDiasAtraso,
      porcentajePromedio,
      semaforo,
      semaforoMotivo: motivo,
      ordenMasAtrasada: bucket.ordenMasAtrasada,
      ordenes: bucket.ordenes,
    };
  });
}

const SEMAFORO_SEVERITY: Record<SemaforoUnidadColor, number> = {
  rojo: 0,
  ambar: 1,
  verde: 2,
  sin_datos: 3,
};

/**
 * Ordena tarjetas/filas de seguimiento según criterio ejecutivo:
 * - criticidad: rojo → ámbar → verde → sin datos (prioriza vencidas y menor %)
 * - cumplimiento: mayor % promedio primero, menos vencidas, más completadas
 * - orden: orden configurado en el catálogo
 */
export function rankearSeguimientoUnidades<
  T extends Pick<
    SeguimientoPorUnidadItem,
    | "semaforo"
    | "totalAsignadas"
    | "porcentajePromedio"
    | "vencidas"
    | "maxDiasAtraso"
    | "completadas"
    | "orden"
    | "nombre"
  >,
>(items: ReadonlyArray<T>, mode: SeguimientoRankMode = "criticidad"): T[] {
  return [...items].sort((a, b) => {
    if (mode === "orden") {
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.nombre.localeCompare(b.nombre, "es-VE");
    }

    if (mode === "cumplimiento") {
      const aHas = a.totalAsignadas > 0 ? 1 : 0;
      const bHas = b.totalAsignadas > 0 ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;

      const aPct = a.porcentajePromedio ?? -1;
      const bPct = b.porcentajePromedio ?? -1;
      if (aPct !== bPct) return bPct - aPct;

      if (a.vencidas !== b.vencidas) return a.vencidas - b.vencidas;
      if (a.completadas !== b.completadas) return b.completadas - a.completadas;
      return a.orden - b.orden;
    }

    // criticidad
    const sevDiff =
      SEMAFORO_SEVERITY[a.semaforo] - SEMAFORO_SEVERITY[b.semaforo];
    if (sevDiff !== 0) return sevDiff;
    if (a.vencidas !== b.vencidas) return b.vencidas - a.vencidas;
    if (a.maxDiasAtraso !== b.maxDiasAtraso) {
      return b.maxDiasAtraso - a.maxDiasAtraso;
    }
    const aPct = a.porcentajePromedio ?? 101;
    const bPct = b.porcentajePromedio ?? 101;
    if (aPct !== bPct) return aPct - bPct;
    return a.orden - b.orden;
  });
}
