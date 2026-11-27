import { and, asc, eq, isNotNull, notInArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import createActivities from "../../activity/controllers/create-activities";
import {
  canAccessConfidentialTask,
  canViewConfidentialInWorkspace,
} from "../../confidentiality/access";
import db from "../../database";
import {
  assetTable,
  columnTable,
  externalLinkTable,
  integrationTable,
  projectTable,
  taskTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { assertProjectAccess } from "../../project-access/assert-project-access";
import { filterUsersWithProjectAccess } from "../../project-access/filter-users-with-project-access";
import { resolveMoveDestinationColumn } from "../resolve-move-destination-column";
import { claimTaskNumber } from "./claim-task-numbers";
import { nextTaskPosition } from "./next-task-position";

function isSameProjectMove(
  sourceProjectId: string,
  destinationProjectId: string,
) {
  return sourceProjectId === destinationProjectId;
}

async function resolveDestinationStatus(
  destinationProjectId: string,
  currentStatus: string,
  sourceColumnId: string | null,
  requestedStatus?: string,
) {
  const [destinationColumns, sourceColumn] = await Promise.all([
    db
      .select({
        id: columnTable.id,
        slug: columnTable.slug,
        name: columnTable.name,
        position: columnTable.position,
      })
      .from(columnTable)
      .where(eq(columnTable.projectId, destinationProjectId))
      .orderBy(asc(columnTable.position)),
    sourceColumnId
      ? db.query.columnTable.findFirst({
          columns: { name: true },
          where: eq(columnTable.id, sourceColumnId),
        })
      : Promise.resolve(undefined),
  ]);

  const resolved = resolveMoveDestinationColumn({
    destinationColumns,
    sourceStatus: currentStatus,
    sourceColumnName: sourceColumn?.name ?? null,
    requestedStatus,
  });

  if ("error" in resolved) {
    throw new HTTPException(400, {
      message: resolved.error,
    });
  }

  return resolved.column;
}

async function moveTask({
  taskId,
  destinationProjectId,
  destinationStatus,
  currentUserId,
}: {
  taskId: string;
  destinationProjectId: string;
  destinationStatus?: string;
  currentUserId: string;
}) {
  const existingTask = await db.query.taskTable.findFirst({
    where: eq(taskTable.id, taskId),
  });

  if (!existingTask) {
    throw new HTTPException(404, {
      message: "Task not found",
    });
  }

  if (isSameProjectMove(existingTask.projectId, destinationProjectId)) {
    throw new HTTPException(400, {
      message: "Task is already in that project",
    });
  }

  const sourceProject = await db.query.projectTable.findFirst({
    where: eq(projectTable.id, existingTask.projectId),
  });
  if (!sourceProject) {
    throw new HTTPException(404, {
      message: "Project not found",
    });
  }

  const destinationProject = await db.query.projectTable.findFirst({
    where: and(
      eq(projectTable.id, destinationProjectId),
      eq(projectTable.workspaceId, sourceProject.workspaceId),
    ),
  });
  if (!destinationProject) {
    throw new HTTPException(404, {
      message: "Project not found",
    });
  }

  if (destinationProject.archivedAt) {
    throw new HTTPException(400, {
      message: "No se puede mover una tarea a un proyecto archivado",
    });
  }

  await assertProjectAccess(currentUserId, destinationProjectId);

  const hasConfidentialAccess = await canViewConfidentialInWorkspace(
    currentUserId,
    sourceProject.workspaceId,
  );

  if (
    !canAccessConfidentialTask({
      userId: currentUserId,
      taskConfidentiality: existingTask.confidentialityLevel,
      projectConfidentiality: sourceProject.confidentialityLevel,
      assigneeId: existingTask.userId,
      createdBy: existingTask.createdBy,
      hasRoleAccess: hasConfidentialAccess,
    })
  ) {
    throw new HTTPException(403, {
      message: "No tienes acceso a esta tarea confidencial",
    });
  }

  if (
    destinationProject.confidentialityLevel === "confidencial" &&
    !hasConfidentialAccess
  ) {
    throw new HTTPException(403, {
      message: "No tienes acceso al proyecto de destino confidencial",
    });
  }

  // Preservar confidencialidad si la tarea sale de un proyecto confidencial
  // hacia uno que no lo es, evitando desclasificación silenciosa.
  const preservedConfidentiality =
    sourceProject.confidentialityLevel === "confidencial" &&
    destinationProject.confidentialityLevel !== "confidencial" &&
    existingTask.confidentialityLevel !== "confidencial"
      ? "confidencial"
      : existingTask.confidentialityLevel;

  const resolvedColumn = await resolveDestinationStatus(
    destinationProjectId,
    existingTask.status,
    existingTask.columnId ?? null,
    destinationStatus,
  );

  const movedTask = await db.transaction(async (tx) => {
    for (const projectId of [sourceProject.id, destinationProjectId].sort()) {
      const [project] = await tx
        .select({ id: projectTable.id })
        .from(projectTable)
        .where(
          and(
            eq(projectTable.id, projectId),
            eq(projectTable.workspaceId, sourceProject.workspaceId),
          ),
        )
        .for("key share");
      if (!project)
        throw new HTTPException(409, {
          message: "Project was moved to another workspace, please try again",
        });
    }
    const nextTaskNumber = await claimTaskNumber(destinationProjectId, tx);
    const nextPosition = await nextTaskPosition(
      tx,
      destinationProjectId,
      resolvedColumn.slug,
      resolvedColumn.id,
    );

    const [updatedTask] = await tx
      .update(taskTable)
      .set({
        projectId: destinationProjectId,
        status: resolvedColumn.slug,
        columnId: resolvedColumn.id,
        number: nextTaskNumber,
        position: nextPosition,
        confidentialityLevel: preservedConfidentiality,
      })
      .where(
        and(
          eq(taskTable.id, taskId),
          eq(taskTable.projectId, sourceProject.id),
        ),
      )
      .returning();

    if (!updatedTask) {
      throw new HTTPException(409, {
        message: "Task was moved concurrently, please try again",
      });
    }

    let movedTask = updatedTask;
    const assigneeId = updatedTask.userId;
    if (
      assigneeId &&
      !(
        await filterUsersWithProjectAccess(
          [assigneeId],
          destinationProjectId,
          tx,
        )
      ).has(assigneeId)
    ) {
      const [unassignedTask] = await tx
        .update(taskTable)
        .set({ userId: null })
        .where(eq(taskTable.id, taskId))
        .returning();
      movedTask = unassignedTask ?? { ...updatedTask, userId: null };
      await createActivities(
        [
          {
            taskId,
            type: "unassigned",
            userId: currentUserId,
            content: null,
            eventData: {},
          },
        ],
        tx,
      );
    }

    await tx
      .delete(externalLinkTable)
      .where(
        and(
          eq(externalLinkTable.taskId, taskId),
          isNotNull(externalLinkTable.integrationId),
          notInArray(
            externalLinkTable.integrationId,
            tx
              .select({ id: integrationTable.id })
              .from(integrationTable)
              .where(eq(integrationTable.projectId, destinationProjectId)),
          ),
        ),
      );

    await tx
      .update(assetTable)
      .set({ projectId: destinationProjectId })
      .where(eq(assetTable.taskId, taskId));

    // Registrar actividad de movimiento de forma atómica dentro de la transacción.
    await createActivities(
      [
        {
          taskId,
          type: "moved",
          userId: currentUserId,
          content: null,
          eventData: {
            fromProjectId: sourceProject.id,
            fromProjectName: sourceProject.name,
            toProjectId: destinationProject.id,
            toProjectName: destinationProject.name,
            oldStatus: existingTask.status,
            newStatus: resolvedColumn.slug,
          },
        },
      ],
      tx,
    );

    return movedTask;
  });

  await publishEvent("task.moved", {
    taskId,
    type: "moved",
    userId: currentUserId,
    fromProjectId: sourceProject.id,
    fromProjectName: sourceProject.name,
    toProjectId: destinationProject.id,
    toProjectName: destinationProject.name,
    oldStatus: existingTask.status,
    newStatus: resolvedColumn.slug,
    activityRecorded: true,
  });

  return {
    task: movedTask,
    sourceProjectId: sourceProject.id,
    destinationProjectId: destinationProject.id,
  };
}

export default moveTask;
