import { eq } from "drizzle-orm";
import db, { schema } from "../database";

export const ACTIVITY_THROTTLE_MS = 5 * 60 * 1000;
const MAX_TRACKED_USERS = 5000;

const lastTouchedByUser = new Map<string, number>();

function rememberTouch(userId: string, timestampMs: number): void {
  if (
    lastTouchedByUser.size >= MAX_TRACKED_USERS &&
    !lastTouchedByUser.has(userId)
  ) {
    const oldestKey = lastTouchedByUser.keys().next().value;
    if (oldestKey !== undefined) {
      lastTouchedByUser.delete(oldestKey);
    }
  }
  lastTouchedByUser.delete(userId);
  lastTouchedByUser.set(userId, timestampMs);
}

async function persistActivity(
  userId: string,
  sessionId: string | null | undefined,
  now: Date,
): Promise<void> {
  await db
    .update(schema.userTable)
    .set({ lastActiveAt: now })
    .where(eq(schema.userTable.id, userId));

  if (sessionId) {
    await db
      .update(schema.sessionTable)
      .set({ updatedAt: now })
      .where(eq(schema.sessionTable.id, sessionId));
  }
}

/**
 * Registra de inmediato la actividad del usuario al iniciar sesión
 * actualizando `user.last_active_at` y `session.updated_at`.
 */
export async function recordUserSignInActivity(
  userId: string,
  sessionId?: string | null,
  now: Date = new Date(),
): Promise<void> {
  if (!userId) return;
  rememberTouch(userId, now.getTime());
  try {
    await persistActivity(userId, sessionId, now);
  } catch (error) {
    console.error(
      "Failed to record sign-in activity:",
      error instanceof Error ? error.message : String(error),
    );
  }
}

/**
 * Actualiza `user.last_active_at` (y `session.updated_at`) como máximo una vez
 * cada 5 minutos por usuario en segundo plano, sin bloquear la petición.
 */
export function touchUserActivityThrottled(
  userId: string,
  sessionId?: string | null,
  sessionUpdatedAt?: Date | string | null,
  now: Date = new Date(),
): void {
  if (!userId) return;

  const nowMs = now.getTime();
  const cachedMs = lastTouchedByUser.get(userId);
  if (cachedMs !== undefined && nowMs - cachedMs < ACTIVITY_THROTTLE_MS) {
    return;
  }

  if (sessionUpdatedAt) {
    const sessionMs =
      sessionUpdatedAt instanceof Date
        ? sessionUpdatedAt.getTime()
        : new Date(sessionUpdatedAt).getTime();
    if (
      Number.isFinite(sessionMs) &&
      nowMs - sessionMs >= 0 &&
      nowMs - sessionMs < ACTIVITY_THROTTLE_MS
    ) {
      rememberTouch(userId, sessionMs);
      return;
    }
  }

  rememberTouch(userId, nowMs);
  void persistActivity(userId, sessionId, now).catch((error) => {
    console.error(
      "Failed to update throttled user activity:",
      error instanceof Error ? error.message : String(error),
    );
  });
}

export function resetUserActivityThrottleCache(): void {
  lastTouchedByUser.clear();
}
