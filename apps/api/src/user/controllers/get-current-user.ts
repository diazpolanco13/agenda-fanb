import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { militarPerfilTable, userTable } from "../../database/schema";
import { buildUserFotoUrl } from "../../sigefanb/foto-token";
import { maskCedula, rankInsignia } from "../../sigefanb/military-assets";
import getManagedProfile from "./get-managed-profile";

export async function getCurrentUser(userId: string) {
  const [row] = await db
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      image: userTable.image,
      role: userTable.role,
      debeCambiarContrasena: userTable.debeCambiarContrasena,
      cedula: militarPerfilTable.cedula,
      nacionalidad: militarPerfilTable.nacionalidad,
      nombres: militarPerfilTable.nombres,
      apellidos: militarPerfilTable.apellidos,
      grado: militarPerfilTable.grado,
      componente: militarPerfilTable.componente,
      unidad: militarPerfilTable.unidad,
      sexo: militarPerfilTable.sexo,
      pendiente: militarPerfilTable.pendiente,
      sincronizadoEn: militarPerfilTable.sincronizadoEn,
    })
    .from(userTable)
    .leftJoin(militarPerfilTable, eq(userTable.id, militarPerfilTable.userId))
    .where(eq(userTable.id, userId))
    .limit(1);

  if (!row) {
    throw new HTTPException(404, { message: "User not found" });
  }

  const managed = await getManagedProfile(userId);
  const maskedCedula = row.cedula
    ? maskCedula(row.cedula, row.nacionalidad)
    : null;
  const militar = maskedCedula
    ? {
        cedula: maskedCedula,
        cedulaEnmascarada: maskedCedula,
        nacionalidad: row.nacionalidad,
        nombres: row.nombres,
        apellidos: row.apellidos,
        grado: row.grado,
        componente: row.componente,
        unidad: row.unidad,
        sexo: row.sexo,
        insignia:
          rankInsignia(row.grado, row.componente, row.unidad)?.src ?? null,
        fotoUrl: buildUserFotoUrl(row.id),
        pendiente: row.pendiente ?? false,
        sincronizadoEn: row.sincronizadoEn ?? null,
      }
    : null;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    image: row.image,
    role: row.role,
    debeCambiarContrasena: row.debeCambiarContrasena ?? false,
    managedProfileFields: managed?.fields ?? [],
    militar,
  };
}

export default getCurrentUser;
