import { and, asc, eq, exists, inArray, isNull, or } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  columnTable,
  ejeAccionTable,
  granUnidadTable,
  labelTable,
  militarPerfilTable,
  objetivoMinisterialTable,
  personaSigefanbTable,
  projectTable,
  tareaUnidadTable,
  taskTable,
  userTable,
  workspaceUserTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { normalizePorcentajeConEstado } from "../../grandes-unidades/calculo";
import { getDefaultEstadoInicial } from "../../grandes-unidades/helpers";
import createLabel from "../../label/controllers/create-label";
import { filterUsersWithProjectAccess } from "../../project-access/filter-users-with-project-access";
import { normalizeCedulaInput } from "../../sigefanb/military-assets";
import {
  NO_PROJECT_ACCESS,
  NOT_ASSIGNABLE,
} from "../../utils/assert-assignable-user";
import { instanceAdminRoleSql } from "../../utils/instance-admin-role";
import { resolveImportAssignees } from "../resolve-import-assignees";
import { resolveImportTaskStatus } from "../resolve-import-task-status";
import { coercePriority, VIRTUAL_STATUSES } from "../validate-task-fields";
import { claimTaskNumber } from "./claim-task-numbers";
import { nextTaskPosition } from "./next-task-position";

export type ImportTask = {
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
  canCreateLabels?: boolean;
};

function normalizeLookupText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const DEFAULT_IMPORT_LABEL_COLOR = "blue";

async function importTasks(
  projectId: string,
  tasksToImport: ImportTask[],
  currentUserId?: string,
  options: ImportTasksOptions = {},
) {
  const project = await db.query.projectTable.findFirst({
    where: eq(projectTable.id, projectId),
  });

  if (!project) {
    throw new HTTPException(404, {
      message: "Project not found",
    });
  }

  const allowCreateMissingLabels = Boolean(
    options.createMissingLabels && options.canCreateLabels,
  );

  const assigneeIds = [
    ...new Set(
      tasksToImport
        .map((task) => task.userId?.trim())
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const personaIds = [
    ...new Set(
      tasksToImport
        .map((task) => task.responsablePersonaId?.trim())
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const eligibleMemberPredicate = or(
    exists(
      db
        .select({ id: workspaceUserTable.id })
        .from(workspaceUserTable)
        .where(
          and(
            eq(workspaceUserTable.userId, userTable.id),
            eq(workspaceUserTable.workspaceId, project.workspaceId),
          ),
        ),
    ),
    instanceAdminRoleSql(userTable.role),
  );

  const [
    assignees,
    columns,
    workspaceLabels,
    granUnidades,
    ejes,
    objetivos,
    defaultEstado,
    workspaceMembers,
    personasByIdRows,
    allPersonasRows,
  ] = await Promise.all([
    resolveImportAssignees(assigneeIds, project.workspaceId),
    db.query.columnTable.findMany({
      where: eq(columnTable.projectId, projectId),
      orderBy: asc(columnTable.position),
    }),
    db
      .select({
        id: labelTable.id,
        name: labelTable.name,
        color: labelTable.color,
      })
      .from(labelTable)
      .where(
        and(
          eq(labelTable.workspaceId, project.workspaceId),
          isNull(labelTable.taskId),
          isNull(labelTable.deletionStartedAt),
        ),
      ),
    db
      .select({
        id: granUnidadTable.id,
        sigla: granUnidadTable.sigla,
        nombre: granUnidadTable.nombre,
      })
      .from(granUnidadTable)
      .where(
        and(
          eq(granUnidadTable.workspaceId, project.workspaceId),
          isNull(granUnidadTable.archivadaEn),
        ),
      ),
    db
      .select({
        id: ejeAccionTable.id,
        nombre: ejeAccionTable.nombre,
      })
      .from(ejeAccionTable)
      .where(
        and(
          eq(ejeAccionTable.workspaceId, project.workspaceId),
          isNull(ejeAccionTable.archivadoEn),
        ),
      ),
    db
      .select({
        id: objetivoMinisterialTable.id,
        projectId: objetivoMinisterialTable.projectId,
        ejeId: objetivoMinisterialTable.ejeId,
        ejeAccion: objetivoMinisterialTable.ejeAccion,
        objetivo: objetivoMinisterialTable.objetivo,
      })
      .from(objetivoMinisterialTable)
      .where(
        and(
          eq(objetivoMinisterialTable.workspaceId, project.workspaceId),
          isNull(objetivoMinisterialTable.archivadoEn),
          or(
            isNull(objetivoMinisterialTable.projectId),
            eq(objetivoMinisterialTable.projectId, projectId),
          ),
        ),
      ),
    getDefaultEstadoInicial(project.workspaceId),
    assigneeIds.length > 0
      ? db
          .select({
            id: userTable.id,
            name: userTable.name,
            email: userTable.email,
            cedula: militarPerfilTable.cedula,
          })
          .from(userTable)
          .leftJoin(
            militarPerfilTable,
            eq(militarPerfilTable.userId, userTable.id),
          )
          .where(eligibleMemberPredicate)
      : Promise.resolve([]),
    personaIds.length > 0
      ? db
          .select({
            id: personaSigefanbTable.id,
            userId: personaSigefanbTable.userId,
            cedula: personaSigefanbTable.cedula,
            nombreCompleto: personaSigefanbTable.nombreCompleto,
          })
          .from(personaSigefanbTable)
          .where(inArray(personaSigefanbTable.id, personaIds))
      : Promise.resolve([]),
    assigneeIds.length > 0
      ? db
          .select({
            id: personaSigefanbTable.id,
            userId: personaSigefanbTable.userId,
            cedula: personaSigefanbTable.cedula,
            nombreCompleto: personaSigefanbTable.nombreCompleto,
          })
          .from(personaSigefanbTable)
      : Promise.resolve([]),
  ]);

  const candidateUserIds = new Set<string>([
    ...assignees.values(),
    ...workspaceMembers.map((member) => member.id),
    ...personasByIdRows
      .map((persona) => persona.userId)
      .filter((id): id is string => Boolean(id)),
    ...allPersonasRows
      .map((persona) => persona.userId)
      .filter((id): id is string => Boolean(id)),
  ]);

  const assignableIds = await filterUsersWithProjectAccess(
    candidateUserIds,
    projectId,
  );

  const memberByCedula = new Map<string, string>();
  const membersByName = new Map<string, Set<string>>();
  for (const member of workspaceMembers) {
    if (member.cedula) {
      const normalizedCed = normalizeCedulaInput(member.cedula);
      if (normalizedCed) memberByCedula.set(normalizedCed, member.id);
    }
    const normalizedName = normalizeLookupText(member.name);
    if (normalizedName) {
      const set = membersByName.get(normalizedName) ?? new Set<string>();
      set.add(member.id);
      membersByName.set(normalizedName, set);
    }
  }

  const personaById = new Map(personasByIdRows.map((p) => [p.id, p]));
  const personaByCedula = new Map(
    allPersonasRows
      .map((p) => [normalizeCedulaInput(p.cedula), p] as const)
      .filter(([ced]) => Boolean(ced)),
  );
  const personasByName = new Map<string, typeof allPersonasRows>();
  for (const persona of allPersonasRows) {
    const key = normalizeLookupText(persona.nombreCompleto);
    if (!key) continue;
    const list = personasByName.get(key) ?? [];
    list.push(persona);
    personasByName.set(key, list);
  }

  const labelByName = new Map(
    workspaceLabels.map((label) => [
      normalizeLookupText(label.name),
      { id: label.id, name: label.name, color: label.color },
    ]),
  );

  const granUnidadById = new Map(granUnidades.map((u) => [u.id, u]));
  const granUnidadBySigla = new Map(
    granUnidades.map((u) => [normalizeLookupText(u.sigla), u]),
  );

  const ejeById = new Map(ejes.map((e) => [e.id, e]));
  const ejeByName = new Map(
    ejes.map((e) => [normalizeLookupText(e.nombre), e]),
  );

  const objetivoById = new Map(objetivos.map((o) => [o.id, o]));

  const defaultUnidadPct = normalizePorcentajeConEstado(defaultEstado);
  const results = [];

  for (const taskData of tasksToImport) {
    const rowErrors: string[] = [];
    const trimmedTitle = taskData.title?.trim() ?? "";
    if (!trimmedTitle) {
      rowErrors.push("El título es obligatorio.");
    }

    // 1. Responsable (userId / cédula / nombre / persona_sigefanb)
    let resolvedUserId: string | null = null;
    let resolvedPersonaId: string | null = null;
    const rawPersonaId = taskData.responsablePersonaId?.trim() || null;
    const reference = taskData.userId?.trim() || null;

    if (rawPersonaId) {
      const persona = personaById.get(rawPersonaId);
      if (!persona) {
        rowErrors.push("Persona SIGEFANB no encontrada.");
      } else if (persona.userId) {
        if (!assignableIds.has(persona.userId)) {
          rowErrors.push(NO_PROJECT_ACCESS);
        } else {
          resolvedUserId = persona.userId;
          resolvedPersonaId = persona.id;
        }
      } else {
        resolvedPersonaId = persona.id;
      }
    } else if (reference) {
      const directUserId = assignees.get(reference);
      if (directUserId) {
        if (!assignableIds.has(directUserId)) {
          rowErrors.push(NO_PROJECT_ACCESS);
        } else {
          resolvedUserId = directUserId;
        }
      } else {
        const normalizedCed = normalizeCedulaInput(reference);
        const byMemberCed = normalizedCed
          ? memberByCedula.get(normalizedCed)
          : undefined;
        if (byMemberCed) {
          if (!assignableIds.has(byMemberCed)) {
            rowErrors.push(NO_PROJECT_ACCESS);
          } else {
            resolvedUserId = byMemberCed;
          }
        } else {
          const normalizedName = normalizeLookupText(reference);
          const nameMatches = membersByName.get(normalizedName);
          if (nameMatches && nameMatches.size === 1) {
            const [matchedId] = nameMatches;
            if (matchedId && !assignableIds.has(matchedId)) {
              rowErrors.push(NO_PROJECT_ACCESS);
            } else if (matchedId) {
              resolvedUserId = matchedId;
            }
          } else if (nameMatches && nameMatches.size > 1) {
            rowErrors.push(
              `Responsable ambiguo "${reference}": especifica cédula o correo.`,
            );
          } else {
            const personaCedMatch = normalizedCed
              ? personaByCedula.get(normalizedCed)
              : undefined;
            const personaNameMatches = personasByName.get(normalizedName);
            const matchedPersona =
              personaCedMatch ??
              (personaNameMatches?.length === 1
                ? personaNameMatches[0]
                : undefined);

            if (matchedPersona) {
              if (matchedPersona.userId) {
                if (!assignableIds.has(matchedPersona.userId)) {
                  rowErrors.push(NO_PROJECT_ACCESS);
                } else {
                  resolvedUserId = matchedPersona.userId;
                  resolvedPersonaId = matchedPersona.id;
                }
              } else {
                resolvedPersonaId = matchedPersona.id;
              }
            } else {
              rowErrors.push(
                personaNameMatches && personaNameMatches.length > 1
                  ? `Responsable ambiguo "${reference}": especifica cédula.`
                  : NOT_ASSIGNABLE,
              );
            }
          }
        }
      }
    }

    // 2. Estado
    const resolvedStatusResult = resolveImportTaskStatus(
      taskData.status,
      columns,
    );
    if ("error" in resolvedStatusResult) {
      rowErrors.push(resolvedStatusResult.error);
    }

    // 3. Etiquetas
    const requestedLabels = (taskData.labels ?? [])
      .map((label) => label.trim())
      .filter(Boolean);
    const resolvedLabels: Array<{
      name: string;
      color: string;
      isNew: boolean;
    }> = [];
    const seenLabels = new Set<string>();
    for (const rawLabel of requestedLabels) {
      const key = normalizeLookupText(rawLabel);
      if (!key || seenLabels.has(key)) continue;
      seenLabels.add(key);
      const existing = labelByName.get(key);
      if (existing) {
        resolvedLabels.push({
          name: existing.name,
          color: existing.color,
          isNew: false,
        });
      } else if (allowCreateMissingLabels) {
        resolvedLabels.push({
          name: rawLabel,
          color: DEFAULT_IMPORT_LABEL_COLOR,
          isNew: true,
        });
      } else {
        rowErrors.push(`Etiqueta no existe en el catálogo: "${rawLabel}".`);
      }
    }

    // 4. Grandes Unidades
    const resolvedUnitIds = new Set<string>();
    for (const unitId of taskData.granUnidadIds ?? []) {
      const trimmed = unitId.trim();
      if (!trimmed) continue;
      if (!granUnidadById.has(trimmed)) {
        rowErrors.push(`Unidad no existe en el catálogo: "${trimmed}".`);
      } else {
        resolvedUnitIds.add(trimmed);
      }
    }
    for (const sigla of taskData.granUnidadSiglas ?? []) {
      const trimmed = sigla.trim();
      if (!trimmed) continue;
      const found = granUnidadBySigla.get(normalizeLookupText(trimmed));
      if (!found) {
        rowErrors.push(`Unidad no existe en el catálogo: "${trimmed}".`);
      } else {
        resolvedUnitIds.add(found.id);
      }
    }

    // 5. Eje y Objetivo
    let resolvedEje: { id: string; nombre: string } | null = null;
    if (taskData.ejeId?.trim()) {
      const found = ejeById.get(taskData.ejeId.trim());
      if (!found) {
        rowErrors.push(`Eje de acción no encontrado: "${taskData.ejeId}".`);
      } else {
        resolvedEje = found;
      }
    } else if (taskData.ejeName?.trim()) {
      const found = ejeByName.get(normalizeLookupText(taskData.ejeName));
      if (!found) {
        rowErrors.push(
          `Eje de acción no existe en el catálogo: "${taskData.ejeName.trim()}".`,
        );
      } else {
        resolvedEje = found;
      }
    }

    let resolvedObjetivo: (typeof objetivos)[number] | null = null;
    if (taskData.objetivoId?.trim()) {
      const found = objetivoById.get(taskData.objetivoId.trim());
      if (!found) {
        rowErrors.push(`Objetivo no encontrado: "${taskData.objetivoId}".`);
      } else if (resolvedEje && found.ejeId && found.ejeId !== resolvedEje.id) {
        rowErrors.push(
          `El objetivo "${found.objetivo}" no pertenece al eje "${resolvedEje.nombre}".`,
        );
      } else {
        resolvedObjetivo = found;
      }
    } else if (taskData.objetivoName?.trim()) {
      const needle = normalizeLookupText(taskData.objetivoName);
      const candidates = objetivos.filter(
        (obj) =>
          normalizeLookupText(obj.objetivo) === needle &&
          (!resolvedEje || obj.ejeId === resolvedEje.id),
      );
      if (candidates.length === 1 && candidates[0]) {
        resolvedObjetivo = candidates[0];
      } else if (candidates.length > 1) {
        rowErrors.push(
          `Objetivo ambiguo "${taskData.objetivoName.trim()}": indica el eje correspondiente.`,
        );
      } else {
        rowErrors.push(
          `Objetivo no existe en el catálogo: "${taskData.objetivoName.trim()}".`,
        );
      }
    }

    if (resolvedObjetivo && !resolvedEje && resolvedObjetivo.ejeId) {
      resolvedEje = ejeById.get(resolvedObjetivo.ejeId) ?? null;
    }

    if (rowErrors.length > 0 || "error" in resolvedStatusResult) {
      results.push({
        success: false,
        error: rowErrors.join(" "),
        task: taskData,
      });
      continue;
    }

    try {
      const { status: resolvedStatus, warning: statusWarning } =
        resolvedStatusResult;
      const { priority, warning: priorityWarning } = coercePriority(
        taskData.priority || "low",
      );
      const warnings = [statusWarning, priorityWarning].filter(Boolean);

      for (const labelSpec of resolvedLabels) {
        if (!labelSpec.isNew) continue;
        const key = normalizeLookupText(labelSpec.name);
        if (!labelByName.has(key)) {
          const created = await createLabel(
            labelSpec.name,
            labelSpec.color,
            undefined,
            project.workspaceId,
            currentUserId ?? "",
          );
          labelByName.set(key, {
            id: created.id,
            name: created.name,
            color: created.color,
          });
        }
      }

      const createdTask = await db.transaction(async (tx) => {
        const taskNumber = await claimTaskNumber(projectId, tx);
        // Recheck the snapshot's column and retain it until the insert commits.
        const [column] = await tx
          .select({ id: columnTable.id })
          .from(columnTable)
          .where(
            and(
              eq(columnTable.projectId, projectId),
              eq(columnTable.slug, resolvedStatus),
            ),
          )
          .limit(1)
          .for("key share");
        const status =
          column ||
          VIRTUAL_STATUSES.some((virtual) => virtual === resolvedStatus)
            ? resolvedStatus
            : "planned";
        if (status !== resolvedStatus) {
          warnings.push(
            `Status "${resolvedStatus}" no longer has a column. Mapped to "planned".`,
          );
        }
        const position = await nextTaskPosition(
          tx,
          projectId,
          status,
          column?.id ?? null,
        );

        const [task] = await tx
          .insert(taskTable)
          .values({
            projectId,
            userId: resolvedUserId,
            responsablePersonaId: resolvedPersonaId,
            createdBy: currentUserId ?? null,
            title: trimmedTitle,
            status,
            columnId: column?.id ?? null,
            startDate: taskData.startDate ? new Date(taskData.startDate) : null,
            dueDate: taskData.dueDate ? new Date(taskData.dueDate) : null,
            description: taskData.description || "",
            priority,
            number: taskNumber,
            position,
            ejeId: resolvedEje?.id ?? resolvedObjetivo?.ejeId ?? null,
            objetivoId: resolvedObjetivo?.id ?? null,
            ejeAccion:
              resolvedEje?.nombre ?? resolvedObjetivo?.ejeAccion ?? null,
            objetivoEstrategico: resolvedObjetivo?.objetivo ?? null,
          })
          .returning();

        if (task && resolvedUnitIds.size > 0) {
          await tx.insert(tareaUnidadTable).values(
            Array.from(resolvedUnitIds).map((granUnidadId) => ({
              taskId: task.id,
              granUnidadId,
              estadoId: defaultEstado?.id ?? null,
              estado: defaultEstado?.nombre ?? "",
              porcentaje: defaultUnidadPct,
              actualizadoPor: currentUserId ?? null,
            })),
          );
        }

        if (task && resolvedLabels.length > 0) {
          for (const labelSpec of resolvedLabels) {
            const cached = labelByName.get(normalizeLookupText(labelSpec.name));
            const labelName = cached?.name ?? labelSpec.name;
            const labelColor = cached?.color ?? labelSpec.color;
            await tx
              .insert(labelTable)
              .values({
                name: labelName,
                color: labelColor,
                taskId: task.id,
                workspaceId: project.workspaceId,
              })
              .onConflictDoNothing({
                target: [labelTable.taskId, labelTable.name],
              });
          }
        }

        return task;
      });

      if (createdTask) {
        await publishEvent("task.created", {
          ...createdTask,
          taskId: createdTask.id,
          userId: createdTask.userId ?? "",
          currentUserId: currentUserId ?? "",
          type: "create",
          content: "imported the task",
        });

        results.push({
          success: true,
          task: createdTask,
          ...(warnings.length > 0 && { warnings }),
        });
      } else {
        results.push({
          success: false,
          error: "Failed to create task",
          task: taskData,
        });
      }
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      results.push({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        task: taskData,
      });
    }
  }

  return {
    importedAt: new Date().toISOString(),
    project: {
      id: project.id,
      name: project.name,
      slug: project.slug,
    },
    results: {
      total: tasksToImport.length,
      successful: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
      tasks: results,
    },
  };
}

export default importTasks;
