import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  militarPerfilTable,
  userTable,
  workspaceUserTable,
} from "../../database/schema";
import { assertProjectAccess } from "../../project-access/assert-project-access";
import { findWorkspaceProjectIds } from "../../project-access/find-workspace-project-ids";
import { projectAccessCondition } from "../../project-access/project-access-condition";
import { buildUserFotoUrl } from "../../sigefanb/foto-token";
import { maskCedula } from "../../sigefanb/military-assets";
import { notBannedCondition } from "../../utils/user-ban";

async function getWorkspaceMembers(request: {
  workspaceId: string;
  userId: string;
  projectId?: string;
}) {
  const { workspaceId, projectId } = request;

  if (projectId) {
    const [known] = await findWorkspaceProjectIds(workspaceId, [projectId]);
    if (!known) {
      throw new HTTPException(404, { message: "Project not found" });
    }
    await assertProjectAccess(request.userId, projectId);
  }

  const members = await db
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      image: userTable.image,
      role: workspaceUserTable.role,
      cedula: militarPerfilTable.cedula,
      nacionalidad: militarPerfilTable.nacionalidad,
      nombres: militarPerfilTable.nombres,
      apellidos: militarPerfilTable.apellidos,
      grado: militarPerfilTable.grado,
      categoria: militarPerfilTable.categoria,
      componente: militarPerfilTable.componente,
      unidad: militarPerfilTable.unidad,
      cargo: militarPerfilTable.cargo,
      telefono: militarPerfilTable.telefono,
      correo: militarPerfilTable.correo,
      pendiente: militarPerfilTable.pendiente,
    })
    .from(workspaceUserTable)
    .innerJoin(userTable, eq(workspaceUserTable.userId, userTable.id))
    .leftJoin(militarPerfilTable, eq(userTable.id, militarPerfilTable.userId))
    .where(
      and(
        eq(workspaceUserTable.workspaceId, workspaceId),
        notBannedCondition(),
        projectId
          ? projectAccessCondition(workspaceUserTable.userId, projectId)
          : undefined,
      ),
    );

  return members.map((member) => {
    const maskedCedula = member.cedula
      ? maskCedula(member.cedula, member.nacionalidad)
      : null;
    return {
      ...member,
      cedula: maskedCedula,
      cedulaEnmascarada: maskedCedula,
      fotoUrl: member.cedula
        ? buildUserFotoUrl(member.id)
        : (member.image ?? null),
    };
  });
}

export default getWorkspaceMembers;
