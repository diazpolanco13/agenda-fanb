import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { personaSigefanbTable, userTable } from "../../database/schema";
import type { DbOrTx } from "../../project-access/db-or-tx";
import {
  assertAssignableUser,
  getProjectWorkspaceId,
} from "../../utils/assert-assignable-user";

export type ResolvedTaskAssignee = {
  userId: string | null;
  responsablePersonaId: string | null;
  assigneeName: string | null;
};

/**
 * Resuelve la asignación de una tarea combinando `userId` y `responsablePersonaId`.
 * Si la persona SIGEFANB tiene cuenta AGENDA (`persona.userId`), asigna ambos campos.
 * Si es externa (`persona.userId === null`), asigna `userId: null` y `responsablePersonaId`.
 */
export async function resolveTaskAssignee(input: {
  userId?: string | null;
  responsablePersonaId?: string | null;
  projectId: string;
  database?: DbOrTx;
}): Promise<ResolvedTaskAssignee> {
  const database = input.database ?? db;
  const personaId = input.responsablePersonaId?.trim() || null;
  const rawUserId = input.userId?.trim() || null;

  if (personaId) {
    const [persona] = await database
      .select({
        id: personaSigefanbTable.id,
        userId: personaSigefanbTable.userId,
        nombreCompleto: personaSigefanbTable.nombreCompleto,
      })
      .from(personaSigefanbTable)
      .where(eq(personaSigefanbTable.id, personaId))
      .limit(1);

    if (!persona) {
      throw new HTTPException(404, {
        message: "Persona SIGEFANB no encontrada",
      });
    }

    if (persona.userId) {
      await assertAssignableUser(
        persona.userId,
        await getProjectWorkspaceId(input.projectId, database),
        input.projectId,
        database,
      );
      return {
        userId: persona.userId,
        responsablePersonaId: persona.id,
        assigneeName: persona.nombreCompleto,
      };
    }

    return {
      userId: null,
      responsablePersonaId: persona.id,
      assigneeName: persona.nombreCompleto,
    };
  }

  if (rawUserId) {
    await assertAssignableUser(
      rawUserId,
      await getProjectWorkspaceId(input.projectId, database),
      input.projectId,
      database,
    );
    const [user] = await database
      .select({ name: userTable.name })
      .from(userTable)
      .where(eq(userTable.id, rawUserId))
      .limit(1);

    return {
      userId: rawUserId,
      responsablePersonaId: null,
      assigneeName: user?.name ?? null,
    };
  }

  return {
    userId: null,
    responsablePersonaId: null,
    assigneeName: null,
  };
}
