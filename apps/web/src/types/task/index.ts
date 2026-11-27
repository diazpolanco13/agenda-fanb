import type { TaskUnidadSummary } from "@/fetchers/grandes-unidades";
import type { TaskRecurrence } from "./recurrence";

type TaskLabel = {
  id: string;
  name: string;
  color: string;
};

type TaskExternalLink = {
  id: string;
  taskId: string;
  integrationId: string | null;
  resourceType: string;
  externalId: string;
  url: string;
  title: string | null;
  metadata: Record<string, unknown> | null;
};

type TaskCustomFieldValue = {
  fieldId: string;
  value: string | null;
};

type Task = {
  id: string;
  title: string;
  number: number | null;
  description: string | null;
  descriptionDeferred?: boolean;
  status: string;
  priority: string | null;
  startDate: string | null;
  dueDate: string | null;
  recurrence?: TaskRecurrence | null;
  position: number | null;
  createdAt: string;
  updatedAt?: string;
  userId: string | null;
  responsablePersonaId?: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeNombres?: string | null;
  assigneeApellidos?: string | null;
  assigneeImage?: string | null;
  assigneeCedula?: string | null;
  assigneeCedulaEnmascarada?: string | null;
  assigneeFotoUrl?: string | null;
  assigneeGrado?: string | null;
  assigneeComponente?: string | null;
  assigneeUnidad?: string | null;
  assigneeEsExterno?: boolean;
  assigneeTelefono?: string | null;
  assigneeCorreo?: string | null;
  assigneeCargo?: string | null;
  assigneeCategoria?: string | null;
  assigneeNacionalidad?: string | null;
  projectId: string;
  columnId?: string | null;
  isSubtask?: boolean;
  subtaskCounts?: { completed: number; total: number };
  labels?: TaskLabel[];
  externalLinks?: TaskExternalLink[];
  customFieldValues?: TaskCustomFieldValue[];
  confidentialityLevel?: string | null;
  projectConfidentialityLevel?: string | null;
  isOrder?: boolean | null;
  orderFolio?: string | null;
  orderOrigin?: string | null;
  orderQuote?: string | null;
  orderClosureStatus?: string | null;
  orderEvidenceText?: string | null;
  orderEvidenceAssetId?: string | null;
  orderEvidenceSubmittedAt?: string | null;
  orderEvidenceSubmittedBy?: string | null;
  orderReviewedAt?: string | null;
  orderReviewedBy?: string | null;
  orderReviewComment?: string | null;
  orderSealHash?: string | null;
  ejeId?: string | null;
  objetivoId?: string | null;
  ejeAccion?: string | null;
  objetivoEstrategico?: string | null;
  unidades?: TaskUnidadSummary[];
  unidadesCompletadoPct?: number | null;
};

export default Task;
