import { extractAssetIds } from "../../storage/cleanup-assets";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { normalizeConfidentialityLevel } from "../../confidentiality/access";
import db from "../../database";
import {
  assetTable,
  columnTable,
  customFieldDefinitionTable,
  customFieldValueTable,
  ejeAccionTable,
  granUnidadTable,
  objetivoMinisterialTable,
  projectTable,
  tareaUnidadTable,
  taskTable,
} from "../../database/schema";
import {
  findNewHiddenPicks,
  isChoiceType,
  readHiddenOptions,
  readOptions,
} from "../../custom-field/choice-options";
import { publishEvent } from "../../events";
import {
  calcularPorcentajeOrden,
  normalizePorcentajeConEstado,
} from "../../grandes-unidades/calculo";
import {
  getDefaultEstadoInicial,
  getTaskUnidadesMap,
} from "../../grandes-unidades/helpers";
import assignLabelToTask from "../../label/controllers/assign-label-to-task";
import createLabel from "../../label/controllers/create-label";
import { allocateOrderFolio } from "../../ordenes/folio";
import type { TaskRecurrence } from "../recurrence/schema";
import {
  assertRequiredCustomFields,
  assertValidTaskStatus,
  isCustomFieldValueEmpty,
} from "../validate-task-fields";
import { claimTaskNumber } from "./claim-task-numbers";
import { nextTaskPosition } from "./next-task-position";
import { resolveTaskAssignee } from "./resolve-assignee";

type CustomFieldInput = {
  fieldId: string;
  value: string;
};

function deduplicateCustomFields(
  customFields?: CustomFieldInput[],
): CustomFieldInput[] | undefined {
  if (!customFields) {
    return undefined;
  }

  const fieldsById = new Map<string, CustomFieldInput>();

  for (const customField of customFields) {
    fieldsById.set(customField.fieldId, customField);
  }

  return Array.from(fieldsById.values());
}

async function createTask({
  projectId,
  currentUserId,
  userId,
  responsablePersonaId,
  title,
  status,
  startDate,
  dueDate,
  description,
  priority,
  recurrence,
  customFields,
  draftAssetIds,
  suppressCreatedNotification = false,
  confidentialityLevel,
  isOrder = false,
  orderFolio,
  orderOrigin,
  orderQuote,
  granUnidadIds,
  ejeId,
  objetivoId,
  ejeAccion,
  objetivoEstrategico,
}: {
  projectId: string;
  currentUserId: string;
  userId?: string;
  responsablePersonaId?: string | null;
  title: string;
  status: string;
  startDate?: Date;
  dueDate?: Date;
  description?: string;
  priority?: string;
  recurrence?: TaskRecurrence;
  customFields?: CustomFieldInput[];
  draftAssetIds?: string[];
  suppressCreatedNotification?: boolean;
  confidentialityLevel?: string;
  isOrder?: boolean;
  orderFolio?: string | null;
  orderOrigin?: string | null;
  orderQuote?: string | null;
  granUnidadIds?: string[];
  ejeId?: string | null;
  objetivoId?: string | null;
  ejeAccion?: string | null;
  objetivoEstrategico?: string | null;
}) {
  const resolvedStatus = status || "to-do";
  const resolvedPriority = priority || "no-priority";
  const normalizedCustomFields = deduplicateCustomFields(customFields);

  await assertValidTaskStatus(resolvedStatus, projectId);

  const allFields = await db
    .select()
    .from(customFieldDefinitionTable)
    .where(eq(customFieldDefinitionTable.projectId, projectId));

  for (const input of normalizedCustomFields ?? []) {
    const field = allFields.find((candidate) => candidate.id === input.fieldId);
    if (!field || !isChoiceType(field.type)) continue;
    const hidden = readHiddenOptions(
      field.hiddenOptions,
      readOptions(field.options),
    );
    if (findNewHiddenPicks(input.value, null, field.type, hidden).length > 0) {
      throw new HTTPException(400, {
        message: `Custom field "${field.name}" has a hidden option selected.`,
      });
    }
  }

  const mergedCustomFields: CustomFieldInput[] = normalizedCustomFields ?? [];
  const providedFieldIds = new Set(mergedCustomFields.map((f) => f.fieldId));

  for (const field of allFields) {
    if (
      !providedFieldIds.has(field.id) &&
      field.required &&
      field.defaultValue != null &&
      !isCustomFieldValueEmpty(
        field.defaultValue,
        field.type as
          | "number"
          | "boolean"
          | "date"
          | "dropdown"
          | "multiselect",
      )
    ) {
      mergedCustomFields.push({
        fieldId: field.id,
        value: field.defaultValue,
      });
    }
  }

  await assertRequiredCustomFields(projectId, mergedCustomFields);

  const resolvedAssignee = await resolveTaskAssignee({
    userId,
    responsablePersonaId,
    projectId,
  });

  const column = await db.query.columnTable.findFirst({
    where: and(
      eq(columnTable.projectId, projectId),
      eq(columnTable.slug, resolvedStatus),
    ),
  });
  // A rule would never fire on a task that starts out completed.
  if (recurrence && column?.isFinal)
    throw new HTTPException(400, {
      message: "Create the task in an open column to make it repeat",
    });

  const { createdTask, workspaceId: resolvedWorkspaceId } =
    await db.transaction(async (tx) => {
      const taskNumber = await claimTaskNumber(projectId, tx);
      const nextPosition = await nextTaskPosition(
        tx,
        projectId,
        resolvedStatus,
        column?.id ?? null,
      );

      // claimTaskNumber already holds the project row lock in this transaction.
      const project = await tx.query.projectTable.findFirst({
        columns: { workspaceId: true },
        where: eq(projectTable.id, projectId),
      });
      if (!project)
        throw new HTTPException(404, { message: "Project not found" });

      const resolvedOrderFolio = isOrder
        ? orderFolio?.trim() ||
          (await allocateOrderFolio(project.workspaceId, undefined, tx))
        : null;

      let resolvedEjeId: string | null = null;
      let resolvedObjetivoId: string | null = null;
      let resolvedEjeAccion: string | null = ejeAccion?.trim() || null;
      let resolvedObjetivoEstrategico: string | null =
        objetivoEstrategico?.trim() || null;

      if (objetivoId) {
        const [objetivo] = await tx
          .select()
          .from(objetivoMinisterialTable)
          .where(
            and(
              eq(objetivoMinisterialTable.id, objetivoId),
              eq(objetivoMinisterialTable.workspaceId, project.workspaceId),
            ),
          )
          .limit(1);
        if (!objetivo) {
          throw new HTTPException(404, {
            message: "Objetivo ministerial no encontrado",
          });
        }
        if (objetivo.projectId && objetivo.projectId !== projectId) {
          throw new HTTPException(400, {
            message: "El objetivo pertenece a otro proyecto",
          });
        }
        resolvedObjetivoId = objetivo.id;
        resolvedEjeId = objetivo.ejeId;
        resolvedEjeAccion = objetivo.ejeAccion;
        resolvedObjetivoEstrategico = objetivo.objetivo;
        if (objetivo.ejeId) {
          const [eje] = await tx
            .select({ nombre: ejeAccionTable.nombre })
            .from(ejeAccionTable)
            .where(eq(ejeAccionTable.id, objetivo.ejeId))
            .limit(1);
          if (eje) resolvedEjeAccion = eje.nombre;
        }
      } else if (ejeId) {
        const [eje] = await tx
          .select()
          .from(ejeAccionTable)
          .where(
            and(
              eq(ejeAccionTable.id, ejeId),
              eq(ejeAccionTable.workspaceId, project.workspaceId),
            ),
          )
          .limit(1);
        if (!eje) {
          throw new HTTPException(404, {
            message: "Eje de acción no encontrado",
          });
        }
        resolvedEjeId = eje.id;
        resolvedEjeAccion = eje.nombre;
      }

      const [task] = await tx
        .insert(taskTable)
        .values({
          projectId,
          userId: resolvedAssignee.userId,
          responsablePersonaId: resolvedAssignee.responsablePersonaId,
          createdBy: currentUserId,
          title: title || "",
          status: resolvedStatus,
          columnId: column?.id ?? null,
          startDate: startDate || null,
          dueDate: dueDate || null,
          description: description || "",
          priority: resolvedPriority,
          recurrence: recurrence ?? null,
          number: taskNumber,
          position: nextPosition,
          confidentialityLevel:
            normalizeConfidentialityLevel(confidentialityLevel),
          isOrder: Boolean(isOrder),
          orderFolio: resolvedOrderFolio,
          orderOrigin: isOrder ? (orderOrigin ?? "escrita") : null,
          orderQuote: isOrder ? orderQuote?.trim() || null : null,
          ejeId: resolvedEjeId,
          objetivoId: resolvedObjetivoId,
          ejeAccion: resolvedEjeAccion,
          objetivoEstrategico: resolvedObjetivoEstrategico,
        })
        .returning();

      const uniqueGranUnidadIds = granUnidadIds?.length
        ? [...new Set(granUnidadIds)]
        : [];
      if (task && uniqueGranUnidadIds.length > 0) {
        const [validUnits, defaultEstado] = await Promise.all([
          tx
            .select({ id: granUnidadTable.id })
            .from(granUnidadTable)
            .where(
              and(
                eq(granUnidadTable.workspaceId, project.workspaceId),
                inArray(granUnidadTable.id, uniqueGranUnidadIds),
              ),
            ),
          getDefaultEstadoInicial(project.workspaceId, tx),
        ]);
        if (validUnits.length !== uniqueGranUnidadIds.length) {
          throw new HTTPException(400, {
            message:
              "Una o más Grandes Unidades no pertenecen a este espacio de trabajo.",
          });
        }
        const defaultPct = normalizePorcentajeConEstado(defaultEstado);
        await tx.insert(tareaUnidadTable).values(
          uniqueGranUnidadIds.map((granUnidadId) => ({
            taskId: task.id,
            granUnidadId,
            estadoId: defaultEstado?.id ?? null,
            estado: defaultEstado?.nombre ?? "",
            porcentaje: defaultPct,
            actualizadoPor: currentUserId,
          })),
        );
      }

      if (task && draftAssetIds?.length) {
        const referenced = extractAssetIds(description);
        const ids = [...new Set(draftAssetIds)].filter((id) =>
          referenced.has(id),
        );
        if (ids.length) {
          const claimed = await tx
            .update(assetTable)
            .set({
              taskId: task.id,
              surface: "description",
              workspaceId: project.workspaceId,
            })
            .where(
              and(
                inArray(assetTable.id, ids),
                eq(assetTable.projectId, projectId),
                eq(assetTable.createdBy, currentUserId),
                eq(assetTable.surface, "draft"),
                isNull(assetTable.taskId),
              ),
            )
            .returning({ id: assetTable.id });
          if (claimed.length !== ids.length)
            throw new HTTPException(400, {
              message:
                "Some staged uploads are unavailable or belong to another owner/project",
            });
        }
      }

      if (task && mergedCustomFields.length) {
        await tx.insert(customFieldValueTable).values(
          mergedCustomFields.map(({ fieldId, value }) => ({
            taskId: task.id,
            fieldId,
            value: value.trim(),
          })),
        );
      }

      return { createdTask: task, workspaceId: project.workspaceId };
    });

  if (!createdTask) {
    throw new HTTPException(500, {
      message: "Failed to create task",
    });
  }

  if (createdTask.isOrder) {
    const ordenLabel = await createLabel(
      "ORDEN",
      "#4B5D3A",
      undefined,
      resolvedWorkspaceId,
      currentUserId,
    );
    await assignLabelToTask(ordenLabel.id, createdTask.id, currentUserId);
  }

  await publishEvent("task.created", {
    ...createdTask,
    taskId: createdTask.id,
    userId: createdTask.userId ?? "",
    responsablePersonaId: createdTask.responsablePersonaId ?? null,
    currentUserId: currentUserId,
    type: "created",
    content: null,
    ...(suppressCreatedNotification ? { suppressNotification: true } : {}),
  });

  const unidadesMap = granUnidadIds?.length
    ? await getTaskUnidadesMap([createdTask.id])
    : new Map();
  const unidades = unidadesMap.get(createdTask.id) ?? [];

  return {
    ...createdTask,
    assigneeName: resolvedAssignee.assigneeName ?? undefined,
    unidades,
    unidadesCompletadoPct: calcularPorcentajeOrden(unidades).completadoPct,
  };
}

export default createTask;
