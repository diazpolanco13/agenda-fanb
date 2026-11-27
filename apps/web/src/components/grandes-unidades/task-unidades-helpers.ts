import type {
  EstadoAvanceUnidad,
  TaskUnidadSummary,
} from "@/fetchers/grandes-unidades";

export type PartitionedTaskUnidades = {
  active: TaskUnidadSummary[];
  unstarted: TaskUnidadSummary[];
  initialEstado: EstadoAvanceUnidad | null;
  initialLabel: string;
};

/**
 * Resuelve el estado inicial desde el catálogo sin depender de su nombre:
 * excluye estados cumplidos o excluidos del promedio y prioriza el primero
 * por orden con porcentajePorDefecto === 0, o el primero por orden.
 */
export function resolveInitialEstado(
  estados: EstadoAvanceUnidad[],
): EstadoAvanceUnidad | null {
  const ordered = estados
    .filter((estado) => !estado.archivadoEn)
    .map((estado, index) => ({ estado, index }))
    .sort((a, b) => a.estado.orden - b.estado.orden || a.index - b.index)
    .map((entry) => entry.estado);

  const candidates = ordered.filter(
    (estado) => !estado.cuentaComoCumplido && !estado.excluirDePromedio,
  );
  if (candidates.length === 0) return null;

  return (
    candidates.find((estado) => estado.porcentajePorDefecto === 0) ??
    candidates[0]
  );
}

export function getTaskUnidadEffectivePct(unidad: TaskUnidadSummary): number {
  if (unidad.cuentaComoCumplido) return 100;
  if (unidad.excluirDePromedio) return 0;
  return Math.max(0, Math.min(100, Math.round(unidad.porcentaje ?? 0)));
}

export function isTaskUnidadUnstarted(
  unidad: TaskUnidadSummary,
  initialEstado: EstadoAvanceUnidad | null,
): boolean {
  if (unidad.cuentaComoCumplido || unidad.excluirDePromedio) return false;
  if (getTaskUnidadEffectivePct(unidad) > 0) return false;
  return (
    unidad.estadoId == null ||
    (initialEstado != null && unidad.estadoId === initialEstado.id)
  );
}

export function partitionTaskUnidades(
  unidades: TaskUnidadSummary[],
  estados: EstadoAvanceUnidad[],
): PartitionedTaskUnidades {
  const initialEstado = resolveInitialEstado(estados);
  const active: TaskUnidadSummary[] = [];
  const unstarted: TaskUnidadSummary[] = [];

  for (const unidad of unidades) {
    if (isTaskUnidadUnstarted(unidad, initialEstado)) {
      unstarted.push(unidad);
    } else {
      active.push(unidad);
    }
  }

  return {
    active,
    unstarted,
    initialEstado,
    initialLabel: initialEstado?.nombre ?? "Sin iniciar",
  };
}

export function computeNextEstadoPct(
  nextEstado: EstadoAvanceUnidad,
  currentPct: number,
): number {
  if (nextEstado.cuentaComoCumplido) return 100;
  if (nextEstado.excluirDePromedio) return 0;
  if (nextEstado.porcentajePorDefecto != null) {
    return nextEstado.porcentajePorDefecto;
  }
  return currentPct;
}
