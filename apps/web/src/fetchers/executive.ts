import type { ExecutiveUnidadRanking } from "@/fetchers/grandes-unidades";
import { getApiUrl } from "@/fetchers/get-api-url";
import { HttpError } from "@/lib/http-error";

export type ExecutiveResponsable = {
  userId: string | null;
  personaId?: string | null;
  esExterno?: boolean;
  name: string;
  nombres?: string | null;
  apellidos?: string | null;
  grado: string | null;
  categoria?: string | null;
  componente: string | null;
  unidad: string | null;
  cedula: string | null;
  cedulaEnmascarada?: string | null;
  cargo?: string | null;
  telefono?: string | null;
  correo?: string | null;
  nacionalidad?: string | null;
  fotoUrl: string | null;
  insignia: string | null;
};

export type ExecutiveUsuario = {
  userId: string;
  name: string;
  nombres?: string | null;
  apellidos?: string | null;
  grado: string | null;
  gradoCorto: string | null;
  componente: string | null;
  unidad: string | null;
  cedula: string | null;
  cedulaEnmascarada?: string | null;
  insignia: string | null;
  fotoUrl: string | null;
  restrictedResponsable: boolean;
};

export type ExecutiveKpis = {
  vencidas: number;
  vencenHoy: number;
  vencenSemana: number;
  ordenesPendientes: number;
  cumplimientoATiempoPct: number | null;
  cumplimientoEnPlazo: number;
  cumplimientoBase: number;
  totalAbiertas: number;
  totalCompletadas: number;
};

export type ExecutiveAgendaHoyItem = {
  id: string;
  projectId: string;
  projectName: string;
  projectSlug: string;
  projectIcon: string | null;
  number: number | null;
  title: string;
  status: string;
  statusName: string | null;
  priority: string;
  completada: boolean;
  esOrden: boolean;
  startDate: string | null;
  dueDate: string | null;
  responsable: ExecutiveResponsable | null;
};

export type ExecutiveOrdenReciente = {
  id: string;
  projectId: string;
  projectName: string;
  projectSlug: string;
  number: number | null;
  title: string;
  status: string;
  statusName: string | null;
  priority: string;
  completada: boolean;
  esOrden: boolean;
  orderFolio?: string | null;
  orderClosureStatus?: string | null;
  dueDate: string | null;
  createdAt: string;
  responsable: ExecutiveResponsable | null;
};

export type ExecutiveTopResponsable = ExecutiveResponsable & {
  abiertas: number;
  vencidas: number;
  completadas: number;
};

export type ExecutiveActividadCompactaItem = {
  id: string;
  actorUserId?: string | null;
  actorNombre: string;
  actorNombres?: string | null;
  actorApellidos?: string | null;
  actorGrado: string | null;
  actorCategoria?: string | null;
  actorComponente?: string | null;
  actorUnidad?: string | null;
  actorCargo?: string | null;
  actorTelefono?: string | null;
  actorCorreo?: string | null;
  actorNacionalidad?: string | null;
  actorFotoUrl: string | null;
  actorCedula: string | null;
  dia: string;
  resumen: string;
  cantidad: number;
  ultimaHora: string;
  ultimaTarea: {
    id: string;
    number: number | null;
    title: string;
    projectId: string;
    projectSlug: string;
  };
};

export type ExecutiveSummary = {
  usuario: ExecutiveUsuario;
  kpis: ExecutiveKpis;
  agendaHoy: ExecutiveAgendaHoyItem[];
  ordenesRecientes: ExecutiveOrdenReciente[];
  topResponsables: ExecutiveTopResponsable[];
  cumplimientoPorUnidad?: ExecutiveUnidadRanking[];
  actividadCompacta: ExecutiveActividadCompactaItem[];
};

export async function getExecutiveSummary(
  workspaceId: string,
): Promise<ExecutiveSummary> {
  const response = await fetch(
    getApiUrl(
      `/executive/summary?workspaceId=${encodeURIComponent(workspaceId)}`,
    ),
    {
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as ExecutiveSummary;
}
