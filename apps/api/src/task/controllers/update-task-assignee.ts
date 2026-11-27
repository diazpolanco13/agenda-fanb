import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { withLockedTask } from "./with-locked-task";
import { taskTable } from "../../database/schema";
import { resolveTaskAssignee } from "./resolve-assignee";
import { publishTaskMutation } from "./task-mutation-effects";

async function updateTaskAssignee({
  id,
  userId,
  responsablePersonaId,
  currentUserId,
}: {
  id: string;
  userId?: string | null;
  responsablePersonaId?: string | null;
  currentUserId: string;
}) {
  let resolvedAssigneeName: string | null | undefined;
  const { before: existingTask, after: updatedTask } = await withLockedTask(
    id,
    async (tx, existingTask) => {
      const resolved = await resolveTaskAssignee({
        userId,
        responsablePersonaId,
        projectId: existingTask.projectId,
        database: tx,
      });
      resolvedAssigneeName = resolved.assigneeName;

      if (
        existingTask.userId === resolved.userId &&
        existingTask.responsablePersonaId === resolved.responsablePersonaId
      ) {
        return existingTask;
      }

      const [updatedTask] = await tx
        .update(taskTable)
        .set({
          userId: resolved.userId,
          responsablePersonaId: resolved.responsablePersonaId,
        })
        .where(eq(taskTable.id, id))
        .returning();

      if (!updatedTask) {
        throw new HTTPException(500, {
          message: "Failed to update task assignee",
        });
      }

      return updatedTask;
    },
  );

  await publishTaskMutation(existingTask, updatedTask, currentUserId, {
    fields: ["userId", "responsablePersonaId"],
    assigneeName: resolvedAssigneeName,
  });

  return updatedTask;
}

export default updateTaskAssignee;
