import { client } from "@kaneo/libs";

import { HttpError } from "@/lib/http-error";

export type TaskToImport = {
  title: string;
  description?: string;
  status: string;
  priority?: string;
  startDate?: string | null;
  dueDate?: string | null;
  userId?: string | null;
  responsablePersonaId?: string | null;
  labels?: string[];
  granUnidadIds?: string[];
  granUnidadSiglas?: string[];
  ejeId?: string | null;
  ejeName?: string | null;
  objetivoId?: string | null;
  objetivoName?: string | null;
};

export type ImportTasksOptions = {
  createMissingLabels?: boolean;
};

async function importTasks(
  projectId: string,
  tasks: TaskToImport[],
  options?: ImportTasksOptions,
) {
  const response = await client.task.import[":projectId"].$post({
    param: { projectId },
    json: {
      tasks,
      ...(options?.createMissingLabels ? { createMissingLabels: true } : {}),
    },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  const data = await response.json();
  return data;
}

export default importTasks;
