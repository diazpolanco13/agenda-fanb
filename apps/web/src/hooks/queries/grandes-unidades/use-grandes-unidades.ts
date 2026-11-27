import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  archiveGranUnidad,
  createEjeAccion,
  createEstadoAvanceUnidad,
  createGranUnidad,
  createObjetivoMinisterial,
  deleteTaskUnidad,
  getEjesAccion,
  getEstadosAvanceUnidad,
  getGrandesUnidades,
  getMatrizProyecto,
  getObjetivosMinisteriales,
  getSeguimientoPorUnidad,
  getSemaforoUnidadesConfig,
  getTaskUnidades,
  importEjesAccionCsv,
  importEstadosAvanceCsv,
  importGrandesUnidadesCsv,
  importObjetivosMinisterialesCsv,
  type MatrizProyectoFilters,
  reorderEjesAccion,
  reorderEstadosAvanceUnidad,
  reorderGrandesUnidades,
  reorderObjetivosMinisteriales,
  replaceTaskUnidades,
  type SeguimientoPorUnidadFilters,
  updateEjeAccion,
  updateEstadoAvanceUnidad,
  updateGranUnidad,
  updateObjetivoMinisterial,
  updateSemaforoUnidadesConfig,
  updateTaskClasificacion,
  upsertTaskUnidad,
} from "@/fetchers/grandes-unidades";

export function invalidateGrandesUnidadesQueries(
  queryClient: QueryClient,
  opts?: { taskId?: string; projectId?: string; workspaceId?: string },
) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["grandes-unidades"] }),
    queryClient.invalidateQueries({ queryKey: ["ejes-accion"] }),
    queryClient.invalidateQueries({ queryKey: ["estados-avance-unidad"] }),
    queryClient.invalidateQueries({ queryKey: ["objetivos-ministeriales"] }),
    queryClient.invalidateQueries({ queryKey: ["matriz-proyecto"] }),
    queryClient.invalidateQueries({ queryKey: ["seguimiento-por-unidad"] }),
    queryClient.invalidateQueries({ queryKey: ["semaforo-unidades-config"] }),
    queryClient.invalidateQueries({ queryKey: ["ordenes"] }),
    queryClient.invalidateQueries({ queryKey: ["executive-summary"] }),
    queryClient.invalidateQueries({ queryKey: ["assigned-tasks"] }),
    queryClient.invalidateQueries({ queryKey: ["delegated-tasks"] }),
    queryClient.invalidateQueries({ queryKey: ["tasks"] }),
    queryClient.invalidateQueries({ queryKey: ["task"] }),
    queryClient.invalidateQueries({ queryKey: ["task-detail"] }),
    ...(opts?.taskId
      ? [
          queryClient.invalidateQueries({
            queryKey: ["task-unidades", opts.taskId],
          }),
        ]
      : [queryClient.invalidateQueries({ queryKey: ["task-unidades"] })]),
  ]);
}

export function useGrandesUnidades(
  workspaceId: string | undefined,
  includeArchived = false,
) {
  return useQuery({
    queryKey: ["grandes-unidades", workspaceId ?? "", includeArchived],
    queryFn: () => getGrandesUnidades(workspaceId ?? "", includeArchived),
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
  });
}

export function useEjesAccion(
  workspaceId: string | undefined,
  includeArchived = false,
) {
  return useQuery({
    queryKey: ["ejes-accion", workspaceId ?? "", includeArchived],
    queryFn: () => getEjesAccion(workspaceId ?? "", includeArchived),
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
  });
}

export function useEstadosAvanceUnidad(
  workspaceId: string | undefined,
  includeArchived = false,
) {
  return useQuery({
    queryKey: ["estados-avance-unidad", workspaceId ?? "", includeArchived],
    queryFn: () => getEstadosAvanceUnidad(workspaceId ?? "", includeArchived),
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
  });
}

export function useObjetivosMinisteriales(
  workspaceId: string | undefined,
  projectId?: string,
  includeArchived = false,
) {
  return useQuery({
    queryKey: [
      "objetivos-ministeriales",
      workspaceId ?? "",
      projectId ?? "",
      includeArchived,
    ],
    queryFn: () =>
      getObjetivosMinisteriales({
        workspaceId: workspaceId ?? "",
        projectId: projectId || undefined,
        includeArchived,
      }),
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
  });
}

export function useTaskUnidades(taskId: string | undefined) {
  return useQuery({
    queryKey: ["task-unidades", taskId ?? ""],
    queryFn: () => getTaskUnidades(taskId ?? ""),
    enabled: Boolean(taskId),
    staleTime: 15_000,
  });
}

export function useMatrizProyecto(
  projectId: string | undefined,
  filters: MatrizProyectoFilters = {},
) {
  return useQuery({
    queryKey: [
      "matriz-proyecto",
      projectId ?? "",
      Boolean(filters.onlyOrders),
      filters.ejeId ?? "",
      filters.granUnidadId ?? "",
      filters.search?.trim() ?? "",
    ],
    queryFn: () => getMatrizProyecto(projectId ?? "", filters),
    enabled: Boolean(projectId),
    staleTime: 15_000,
  });
}

export function useSeguimientoPorUnidad(
  filters: Omit<SeguimientoPorUnidadFilters, "workspaceId"> & {
    workspaceId?: string;
  },
) {
  return useQuery({
    queryKey: [
      "seguimiento-por-unidad",
      filters.workspaceId ?? "",
      filters.projectId ?? "",
      Boolean(filters.onlyOrders),
      filters.ejeId ?? "",
      filters.search?.trim() ?? "",
    ],
    queryFn: () =>
      getSeguimientoPorUnidad({
        workspaceId: filters.workspaceId ?? "",
        projectId: filters.projectId,
        onlyOrders: filters.onlyOrders,
        ejeId: filters.ejeId,
        search: filters.search,
      }),
    enabled: Boolean(filters.workspaceId),
    staleTime: 15_000,
  });
}

export function useSemaforoUnidadesConfig(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["semaforo-unidades-config", workspaceId ?? ""],
    queryFn: () => getSemaforoUnidadesConfig(workspaceId ?? ""),
    enabled: Boolean(workspaceId),
    staleTime: 30_000,
  });
}

export function useUpdateSemaforoUnidadesConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateSemaforoUnidadesConfig,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
      });
    },
  });
}

// --- Mutations: Grandes Unidades ---

export function useCreateGranUnidad() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createGranUnidad,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
      });
    },
  });
}

export function useUpdateGranUnidad() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      nombre?: string;
      sigla?: string;
      color?: string;
      insignia?: string | null;
      orden?: number;
    }) => updateGranUnidad(id, payload),
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useReorderGrandesUnidades() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: reorderGrandesUnidades,
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useArchiveGranUnidad() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, archivada }: { id: string; archivada: boolean }) =>
      archiveGranUnidad(id, archivada),
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useImportGrandesUnidadesCsv() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importGrandesUnidadesCsv,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
      });
    },
  });
}

// --- Mutations: Ejes de Acción ---

export function useCreateEjeAccion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createEjeAccion,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
      });
    },
  });
}

export function useUpdateEjeAccion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      nombre?: string;
      descripcion?: string | null;
      color?: string;
      orden?: number;
      archivado?: boolean;
    }) => updateEjeAccion(id, payload),
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useReorderEjesAccion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: reorderEjesAccion,
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useImportEjesAccionCsv() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importEjesAccionCsv,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
      });
    },
  });
}

// --- Mutations: Objetivos Estratégicos ---

export function useCreateObjetivoMinisterial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createObjetivoMinisterial,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
        projectId: variables.projectId ?? undefined,
      });
    },
  });
}

export function useUpdateObjetivoMinisterial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      projectId?: string | null;
      ejeId?: string;
      objetivo?: string;
      orden?: number;
      archivado?: boolean;
    }) => updateObjetivoMinisterial(id, payload),
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useReorderObjetivosMinisteriales() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: reorderObjetivosMinisteriales,
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useImportObjetivosMinisterialesCsv() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importObjetivosMinisterialesCsv,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
      });
    },
  });
}

// --- Mutations: Estados de Avance ---

export function useCreateEstadoAvanceUnidad() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createEstadoAvanceUnidad,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
      });
    },
  });
}

export function useUpdateEstadoAvanceUnidad() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      nombre?: string;
      color?: string;
      cuentaComoCumplido?: boolean;
      excluirDePromedio?: boolean;
      porcentajePorDefecto?: number | null;
      orden?: number;
      archivado?: boolean;
    }) => updateEstadoAvanceUnidad(id, payload),
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useReorderEstadosAvanceUnidad() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: reorderEstadosAvanceUnidad,
    onSuccess: async () => {
      await invalidateGrandesUnidadesQueries(queryClient);
    },
  });
}

export function useImportEstadosAvanceCsv() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importEstadosAvanceCsv,
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        workspaceId: variables.workspaceId,
      });
    },
  });
}

// --- Mutations: Tarea-Unidades & Clasificación ---

export function useReplaceTaskUnidades() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      granUnidadIds,
    }: {
      taskId: string;
      granUnidadIds: string[];
    }) => replaceTaskUnidades(taskId, granUnidadIds),
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        taskId: variables.taskId,
      });
    },
  });
}

export function useUpsertTaskUnidad() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      granUnidadId,
      estadoId,
      porcentaje,
      nota,
    }: {
      taskId: string;
      granUnidadId: string;
      estadoId?: string | null;
      porcentaje?: number;
      nota?: string | null;
    }) =>
      upsertTaskUnidad(taskId, granUnidadId, { estadoId, porcentaje, nota }),
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        taskId: variables.taskId,
      });
    },
  });
}

export function useDeleteTaskUnidad() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      granUnidadId,
    }: {
      taskId: string;
      granUnidadId: string;
    }) => deleteTaskUnidad(taskId, granUnidadId),
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        taskId: variables.taskId,
      });
    },
  });
}

export function useUpdateTaskClasificacion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      ejeId,
      objetivoId,
    }: {
      taskId: string;
      ejeId?: string | null;
      objetivoId?: string | null;
    }) =>
      updateTaskClasificacion(taskId, {
        ejeId,
        objetivoId,
      }),
    onSuccess: async (_data, variables) => {
      await invalidateGrandesUnidadesQueries(queryClient, {
        taskId: variables.taskId,
      });
    },
  });
}
