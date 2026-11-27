import { and, eq } from "drizzle-orm";
import type { Context } from "hono";
import db from "../database";
import { userTable, workspaceUserTable } from "../database/schema";
import {
  getRoleCapabilitiesMap,
  resolveIsRestrictedByCapabilities,
} from "../roles/capabilities";
import { hasInstanceAdminRole } from "./instance-admin-role";
import { isInstanceAdmin } from "./is-instance-admin";
import { splitRoles } from "./split-roles";

/**
 * Determina si el usuario tiene únicamente roles marcados con
 * `restringido_a_asignadas = true` en la BD (y no es administrador de instancia ni `owner`).
 */
export async function isRestrictedResponsable(
  cOrUserId: Context | string,
  workspaceId: string,
): Promise<boolean> {
  if (!workspaceId) return false;

  let userId: string | undefined;
  if (typeof cOrUserId === "string") {
    userId = cOrUserId;
    if (!userId) return false;

    const [user] = await db
      .select({ role: userTable.role })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .limit(1);

    if (hasInstanceAdminRole(user?.role)) {
      return false;
    }
  } else {
    userId = cOrUserId.get("userId") as string | undefined;
    if (!userId) return false;
    if (await isInstanceAdmin(cOrUserId)) {
      return false;
    }
  }

  const [[member], capabilitiesMap] = await Promise.all([
    db
      .select({ role: workspaceUserTable.role })
      .from(workspaceUserTable)
      .where(
        and(
          eq(workspaceUserTable.workspaceId, workspaceId),
          eq(workspaceUserTable.userId, userId),
        ),
      )
      .limit(1),
    getRoleCapabilitiesMap(),
  ]);

  if (!member) return false;
  return resolveIsRestrictedByCapabilities(
    splitRoles(member.role),
    capabilitiesMap,
  );
}
