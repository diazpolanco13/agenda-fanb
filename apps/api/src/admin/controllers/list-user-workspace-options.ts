import { DEFAULT_ROLE_NAMES } from "@kaneo/permissions";
import { asc, inArray, isNull } from "drizzle-orm";
import db from "../../database";
import { workspaceRoleTable, workspaceTable } from "../../database/schema";
import { getDefaultNewUserWorkspaceConfig } from "../../institucion/service";

export async function listUserWorkspaceOptions() {
  const [workspaces, defaultConfig] = await Promise.all([
    db
      .select({
        id: workspaceTable.id,
        name: workspaceTable.name,
        slug: workspaceTable.slug,
      })
      .from(workspaceTable)
      .where(isNull(workspaceTable.archivedAt))
      .orderBy(asc(workspaceTable.name)),
    getDefaultNewUserWorkspaceConfig(),
  ]);

  const workspaceIds = workspaces.map((ws) => ws.id);
  const customRoles =
    workspaceIds.length > 0
      ? await db
          .select({
            workspaceId: workspaceRoleTable.workspaceId,
            role: workspaceRoleTable.role,
          })
          .from(workspaceRoleTable)
          .where(inArray(workspaceRoleTable.workspaceId, workspaceIds))
          .orderBy(asc(workspaceRoleTable.role))
      : [];

  const rolesByWorkspace = new Map<string, string[]>();
  for (const row of customRoles) {
    if (row.role === "owner") continue;
    const list = rolesByWorkspace.get(row.workspaceId) ?? [];
    list.push(row.role);
    rolesByWorkspace.set(row.workspaceId, list);
  }

  return {
    defaultWorkspaceId: defaultConfig.espacioPorDefectoId,
    defaultWorkspaceRole: defaultConfig.rolEspacioPorDefecto,
    workspaces: workspaces.map((ws) => ({
      ...ws,
      roles: [
        ...new Set([
          ...DEFAULT_ROLE_NAMES,
          ...(rolesByWorkspace.get(ws.id) ?? []),
        ]),
      ],
    })),
  };
}

export default listUserWorkspaceOptions;
