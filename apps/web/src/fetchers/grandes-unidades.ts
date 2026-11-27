import { getApiUrl } from "@/fetchers/get-api-url";
import { HttpError } from "@/lib/http-error";

export type GranUnidad = {
  id: string;
  workspaceId: string;
  nombre: string;
  sigla: string;
  color: string;
  insignia: string | null;
  orden: number;
  archivadaEn: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EjeAccion = {
  id: string;
  workspaceId: string;
  nombre: string;
  descripcion: string | null;
  color: string;
  orden: number;
  archivadoEn: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EstadoAvanceUnidad = {
  id: string;
  workspaceId: string;
  nombre: string;
  color: string;
  cuentaComoCumplido: boolean;
  excluirDePromedio: boolean;
  porcentajePorDefecto: number | null;
  orden: number;
  archivadoEn: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TaskUnidadSummary = {
  granUnidadId: string;
  nombre: string;
  sigla: string;
  color: string;
  insignia: string | null;
  orden: number;
  estadoId: string | null;
  estadoNombre: string | null;
  estadoColor: string | null;
  cuentaComoCumplido: boolean;
  excluirDePromedio: boolean;
  porcentaje: number;
  nota: string | null;
  actualizadoEn: string;
};

export type ObjetivoMinisterial = {
  id: string;
  workspaceId: string;
  projectId: string | null;
  ejeId: string | null;
  ejeAccion: string;
  ejeColor?: string | null;
  objetivo: string;
  orden: number;
  archivadoEn: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CsvImportResult = {
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ line: number; message: string }>;
};

export type TaskUnidadesResponse = {
  taskId: string;
  unidades: TaskUnidadSummary[];
  completadoPct: number | null;
  faltantePct: number | null;
  aplicables: number;
  cumplidas: number;
};

export type UpdateTaskUnidadCellResponse = TaskUnidadesResponse & {
  celda: TaskUnidadSummary;
};

export type MatrizResponsable = {
  userId: string | null;
  personaId: string | null;
  esExterno: boolean;
  name: string;
  nombres?: string | null;
  apellidos?: string | null;
  fotoUrl: string | null;
  grado: string | null;
  gradoCorto: string | null;
  insignia: string | null;
  categoria?: string | null;
  componente: string | null;
  unidad: string | null;
  cedula?: string | null;
  nacionalidad?: string | null;
  cargo?: string | null;
  telefono?: string | null;
  correo?: string | null;
};

export type MatrizFila = {
  id: string;
  number: number | null;
  title: string;
  status: string;
  statusName: string | null;
  isFinal: boolean;
  priority: string;
  dueDate: string | null;
  isOrder: boolean;
  orderFolio: string | null;
  orderClosureStatus: string;
  ejeId: string | null;
  ejeAccion: string | null;
  objetivoId: string | null;
  objetivoEstrategico: string | null;
  responsable: MatrizResponsable | null;
  unidades: TaskUnidadSummary[];
  completadoPct: number | null;
  faltantePct: number | null;
};

export type MatrizUnidadTotal = {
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

export type SemaforoConfigOrigen = "espacio" | "institucion" | "defecto";

export type SemaforoUnidadConfigResponse = {
  umbrales: SemaforoUnidadUmbrales;
  origen: SemaforoConfigOrigen;
};

export type OrdenMasAtrasadaResumen = {
  taskId: string;
  projectId: string;
  projectSlug: string;
  number: number | null;
  orderFolio: string | null;
  title: string;
  dueDate: string | null;
  diasAtraso: number;
  porcentajeUnidad: number;
  estadoNombre: string | null;
  estadoColor: string | null;
};

export type SeguimientoResponsable = MatrizResponsable & {
  cedula: string | null;
  cargo: string | null;
  telefono: string | null;
  correo: string | null;
  nacionalidad: string | null;
};

export type OrdenEnUnidad = {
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
  dueDate: string | null;
  isOrder: boolean;
  orderFolio: string | null;
  orderClosureStatus: string;
  ejeId: string | null;
  ejeAccion: string | null;
  objetivoId: string | null;
  objetivoEstrategico: string | null;
  responsable: SeguimientoResponsable | null;
  estadoId: string | null;
  estadoNombre: string | null;
  estadoColor: string | null;
  cuentaComoCumplido: boolean;
  excluirDePromedio: boolean;
  porcentajeUnidad: number;
  ordenCompletadoPct: number | null;
  nota: string | null;
  actualizadoEn: string;
  diasAtraso: number;
  estaVencida: boolean;
};

export type SeguimientoUnidadItem = {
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
  ordenes: OrdenEnUnidad[];
};

export type SeguimientoPorUnidadResponse = {
  scope: {
    workspaceId: string;
    projectId: string | null;
    projectName: string | null;
    projectSlug: string | null;
  };
  umbrales: SemaforoUnidadUmbrales;
  umbralesOrigen: SemaforoConfigOrigen;
  estados: EstadoAvanceUnidad[];
  ejes: EjeAccion[];
  resumen: {
    totalUnidades: number;
    conAsignaciones: number;
    sinDatos: number;
    verde: number;
    ambar: number;
    rojo: number;
    totalOrdenes: number;
    totalVencidas: number;
    cumplimientoGlobalPct: number | null;
  };
  unidades: SeguimientoUnidadItem[];
};

export type ExecutiveUnidadRanking = MatrizUnidadTotal & {
  vencidas?: number;
  maxDiasAtraso?: number;
  semaforo?: SemaforoUnidadColor;
  semaforoMotivo?: string;
  ordenMasAtrasada?: {
    taskId: string;
    projectId: string;
    orderFolio: string | null;
    title: string;
    diasAtraso: number;
  } | null;
};

export type MatrizProyectoResponse = {
  project: {
    id: string;
    name: string;
    slug: string;
    workspaceId: string;
  };
  unidades: GranUnidad[];
  ejes: EjeAccion[];
  objetivos: ObjetivoMinisterial[];
  estados: EstadoAvanceUnidad[];
  filas: MatrizFila[];
  totalesPorUnidad: MatrizUnidadTotal[];
  resumenGlobal: {
    totalTareas: number;
    totalOrdenes: number;
    conUnidades: number;
    sinUnidades: number;
    completadoPromedioPct: number | null;
    unidadesActivas: number;
  };
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(getApiUrl(url), {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return (await response.json()) as T;
}

// --- Grandes Unidades ---

export function getGrandesUnidades(
  workspaceId: string,
  includeArchived = false,
) {
  const params = new URLSearchParams({ workspaceId });
  if (includeArchived) params.set("includeArchived", "true");
  return requestJson<{
    unidades: GranUnidad[];
    ejes: EjeAccion[];
    estados: EstadoAvanceUnidad[];
  }>(`/grandes-unidades?${params.toString()}`);
}

export function createGranUnidad(payload: {
  workspaceId: string;
  nombre: string;
  sigla: string;
  color?: string;
  insignia?: string | null;
  orden?: number;
}) {
  return requestJson<GranUnidad>("/grandes-unidades", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateGranUnidad(
  id: string,
  payload: {
    nombre?: string;
    sigla?: string;
    color?: string;
    insignia?: string | null;
    orden?: number;
  },
) {
  return requestJson<GranUnidad>(
    `/grandes-unidades/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function reorderGrandesUnidades(payload: {
  workspaceId: string;
  orderedIds: string[];
}) {
  return requestJson<{ ok: boolean; updated: number }>(
    "/grandes-unidades/reordenar",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function archiveGranUnidad(id: string, archivada: boolean) {
  return requestJson<GranUnidad>(
    `/grandes-unidades/${encodeURIComponent(id)}/archivar`,
    {
      method: "POST",
      body: JSON.stringify({ archivada }),
    },
  );
}

export function importGrandesUnidadesCsv(payload: {
  workspaceId: string;
  csv: string;
}) {
  return requestJson<CsvImportResult>("/grandes-unidades/importar", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// --- Ejes de Acción ---

export function getEjesAccion(workspaceId: string, includeArchived = false) {
  const params = new URLSearchParams({ workspaceId });
  if (includeArchived) params.set("includeArchived", "true");
  return requestJson<{ ejes: EjeAccion[] }>(
    `/grandes-unidades/ejes?${params.toString()}`,
  );
}

export function createEjeAccion(payload: {
  workspaceId: string;
  nombre: string;
  descripcion?: string | null;
  color?: string;
  orden?: number;
}) {
  return requestJson<EjeAccion>("/grandes-unidades/ejes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateEjeAccion(
  id: string,
  payload: {
    nombre?: string;
    descripcion?: string | null;
    color?: string;
    orden?: number;
    archivado?: boolean;
  },
) {
  return requestJson<EjeAccion>(
    `/grandes-unidades/ejes/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function reorderEjesAccion(payload: {
  workspaceId: string;
  orderedIds: string[];
}) {
  return requestJson<{ ok: boolean; updated: number }>(
    "/grandes-unidades/ejes/reordenar",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function importEjesAccionCsv(payload: {
  workspaceId: string;
  csv: string;
}) {
  return requestJson<CsvImportResult>("/grandes-unidades/ejes/importar", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// --- Objetivos Estratégicos ---

export function getObjetivosMinisteriales(params: {
  workspaceId: string;
  projectId?: string;
  includeArchived?: boolean;
}) {
  const search = new URLSearchParams({ workspaceId: params.workspaceId });
  if (params.projectId) search.set("projectId", params.projectId);
  if (params.includeArchived) search.set("includeArchived", "true");
  return requestJson<{ ejes: EjeAccion[]; objetivos: ObjetivoMinisterial[] }>(
    `/grandes-unidades/objetivos?${search.toString()}`,
  );
}

export function createObjetivoMinisterial(payload: {
  workspaceId: string;
  projectId?: string | null;
  ejeId: string;
  objetivo: string;
  orden?: number;
}) {
  return requestJson<ObjetivoMinisterial>("/grandes-unidades/objetivos", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateObjetivoMinisterial(
  id: string,
  payload: {
    projectId?: string | null;
    ejeId?: string;
    objetivo?: string;
    orden?: number;
    archivado?: boolean;
  },
) {
  return requestJson<ObjetivoMinisterial>(
    `/grandes-unidades/objetivos/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function reorderObjetivosMinisteriales(payload: {
  workspaceId: string;
  orderedIds: string[];
}) {
  return requestJson<{ ok: boolean; updated: number }>(
    "/grandes-unidades/objetivos/reordenar",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function importObjetivosMinisterialesCsv(payload: {
  workspaceId: string;
  projectId?: string | null;
  csv: string;
}) {
  return requestJson<CsvImportResult>("/grandes-unidades/objetivos/importar", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// --- Estados de Avance ---

export function getEstadosAvanceUnidad(
  workspaceId: string,
  includeArchived = false,
) {
  const params = new URLSearchParams({ workspaceId });
  if (includeArchived) params.set("includeArchived", "true");
  return requestJson<{ estados: EstadoAvanceUnidad[] }>(
    `/grandes-unidades/estados?${params.toString()}`,
  );
}

export function createEstadoAvanceUnidad(payload: {
  workspaceId: string;
  nombre: string;
  color?: string;
  cuentaComoCumplido?: boolean;
  excluirDePromedio?: boolean;
  porcentajePorDefecto?: number | null;
  orden?: number;
}) {
  return requestJson<EstadoAvanceUnidad>("/grandes-unidades/estados", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateEstadoAvanceUnidad(
  id: string,
  payload: {
    nombre?: string;
    color?: string;
    cuentaComoCumplido?: boolean;
    excluirDePromedio?: boolean;
    porcentajePorDefecto?: number | null;
    orden?: number;
    archivado?: boolean;
  },
) {
  return requestJson<EstadoAvanceUnidad>(
    `/grandes-unidades/estados/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function reorderEstadosAvanceUnidad(payload: {
  workspaceId: string;
  orderedIds: string[];
}) {
  return requestJson<{ ok: boolean; updated: number }>(
    "/grandes-unidades/estados/reordenar",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function importEstadosAvanceCsv(payload: {
  workspaceId: string;
  csv: string;
}) {
  return requestJson<CsvImportResult>("/grandes-unidades/estados/importar", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// --- Tarea-Unidades y Matriz ---

export function getTaskUnidades(taskId: string) {
  return requestJson<TaskUnidadesResponse>(
    `/grandes-unidades/tarea/${encodeURIComponent(taskId)}`,
  );
}

export function replaceTaskUnidades(taskId: string, granUnidadIds: string[]) {
  return requestJson<TaskUnidadesResponse>(
    `/grandes-unidades/tarea/${encodeURIComponent(taskId)}`,
    {
      method: "PUT",
      body: JSON.stringify({ granUnidadIds }),
    },
  );
}

export function upsertTaskUnidad(
  taskId: string,
  granUnidadId: string,
  payload: {
    estadoId?: string | null;
    porcentaje?: number;
    nota?: string | null;
  },
) {
  return requestJson<UpdateTaskUnidadCellResponse>(
    `/grandes-unidades/tarea/${encodeURIComponent(taskId)}/unidad/${encodeURIComponent(granUnidadId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteTaskUnidad(taskId: string, granUnidadId: string) {
  return requestJson<TaskUnidadesResponse>(
    `/grandes-unidades/tarea/${encodeURIComponent(taskId)}/unidad/${encodeURIComponent(granUnidadId)}`,
    {
      method: "DELETE",
    },
  );
}

export function updateTaskClasificacion(
  taskId: string,
  payload: {
    ejeId?: string | null;
    objetivoId?: string | null;
  },
) {
  return requestJson<{
    taskId: string;
    ejeId: string | null;
    objetivoId: string | null;
    ejeAccion: string | null;
    objetivoEstrategico: string | null;
  }>(`/grandes-unidades/tarea/${encodeURIComponent(taskId)}/clasificacion`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export type MatrizProyectoFilters = {
  onlyOrders?: boolean;
  ejeId?: string;
  granUnidadId?: string;
  search?: string;
};

export function getMatrizProyecto(
  projectId: string,
  filters: MatrizProyectoFilters = {},
) {
  const params = new URLSearchParams();
  if (filters.onlyOrders) params.set("onlyOrders", "true");
  if (filters.ejeId) params.set("ejeId", filters.ejeId);
  if (filters.granUnidadId) params.set("granUnidadId", filters.granUnidadId);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  const qs = params.toString();
  return requestJson<MatrizProyectoResponse>(
    `/grandes-unidades/matriz/${encodeURIComponent(projectId)}${qs ? `?${qs}` : ""}`,
  );
}

export type SeguimientoPorUnidadFilters = {
  workspaceId: string;
  projectId?: string;
  onlyOrders?: boolean;
  ejeId?: string;
  search?: string;
};

export function getSeguimientoPorUnidad(filters: SeguimientoPorUnidadFilters) {
  const params = new URLSearchParams({ workspaceId: filters.workspaceId });
  if (filters.projectId) params.set("projectId", filters.projectId);
  if (filters.onlyOrders) params.set("onlyOrders", "true");
  if (filters.ejeId) params.set("ejeId", filters.ejeId);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  return requestJson<SeguimientoPorUnidadResponse>(
    `/grandes-unidades/seguimiento?${params.toString()}`,
  );
}

export function getSemaforoUnidadesConfig(workspaceId: string) {
  const params = new URLSearchParams({ workspaceId });
  return requestJson<SemaforoUnidadConfigResponse>(
    `/grandes-unidades/semaforo-config?${params.toString()}`,
  );
}

export function updateSemaforoUnidadesConfig(
  payload: SemaforoUnidadUmbrales & { workspaceId: string },
) {
  return requestJson<SemaforoUnidadConfigResponse>(
    "/grandes-unidades/semaforo-config",
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}
