import { and, eq, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { recordAdminAction } from "../admin/audit/record-admin-action";
import db, { schema } from "../database";
import type { DbOrTx } from "../project-access/db-or-tx";
import { generateOpaqueInternalEmail } from "../utils/internal-email";
import { buildUserFotoUrl, resolveCedulaOrToken } from "./foto-token";
import { maskCedula } from "./military-assets";
import { obtenerPersonalPorCedula } from "./personal-query";
import { isBanActive } from "../utils/user-ban";

export type ProvisionarResponsableInput = {
  cedula?: string | null;
  personaToken?: string | null;
  workspaceId: string;
  actorUserId: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export type ProvisionedUserDto = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  fotoUrl?: string | null;
  cedula: string;
  cedulaEnmascarada?: string;
  nacionalidad: string | null;
  grado: string | null;
  componente: string | null;
  unidad: string | null;
  pendiente: boolean;
};

export type ProvisionarResponsableResult = {
  user: ProvisionedUserDto;
  created: boolean;
};

async function findLinkedUserByCedula(
  cedula: string,
  database: DbOrTx = db,
): Promise<ProvisionedUserDto | null> {
  const [row] = await database
    .select({
      id: schema.userTable.id,
      name: schema.userTable.name,
      email: schema.userTable.email,
      image: schema.userTable.image,
      banned: schema.userTable.banned,
      banExpires: schema.userTable.banExpires,
      cedula: schema.militarPerfilTable.cedula,
      nacionalidad: schema.militarPerfilTable.nacionalidad,
      grado: schema.militarPerfilTable.grado,
      componente: schema.militarPerfilTable.componente,
      unidad: schema.militarPerfilTable.unidad,
      pendiente: schema.militarPerfilTable.pendiente,
    })
    .from(schema.militarPerfilTable)
    .innerJoin(
      schema.userTable,
      eq(schema.userTable.id, schema.militarPerfilTable.userId),
    )
    .where(eq(schema.militarPerfilTable.cedula, cedula))
    .limit(1);

  if (!row) return null;
  if (isBanActive(row)) {
    throw new HTTPException(409, {
      message:
        "La cuenta vinculada a esta persona está desactivada y no puede asignarse como usuario del sistema",
    });
  }
  const masked = maskCedula(row.cedula, row.nacionalidad);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    image: row.image,
    cedula: masked,
    cedulaEnmascarada: masked,
    nacionalidad: row.nacionalidad,
    grado: row.grado,
    componente: row.componente,
    unidad: row.unidad,
    pendiente: row.pendiente,
    fotoUrl: buildUserFotoUrl(row.id),
  };
}

async function ensureWorkspaceExists(
  workspaceId: string,
  database: DbOrTx = db,
): Promise<void> {
  const [ws] = await database
    .select({ id: schema.workspaceTable.id })
    .from(schema.workspaceTable)
    .where(eq(schema.workspaceTable.id, workspaceId))
    .limit(1);

  if (!ws) {
    throw new HTTPException(404, {
      message: "Espacio de trabajo no encontrado",
    });
  }
}

async function ensureWorkspaceMember(
  workspaceId: string,
  userId: string,
  database: DbOrTx = db,
): Promise<void> {
  const [existingMember] = await database
    .select({ id: schema.workspaceUserTable.id })
    .from(schema.workspaceUserTable)
    .where(
      and(
        eq(schema.workspaceUserTable.workspaceId, workspaceId),
        eq(schema.workspaceUserTable.userId, userId),
      ),
    )
    .limit(1);

  if (!existingMember) {
    await database.insert(schema.workspaceUserTable).values({
      workspaceId,
      userId,
      role: "responsable",
      joinedAt: new Date(),
    });
  }
}

async function resolveUniqueSyntheticEmail(tx: DbOrTx): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateOpaqueInternalEmail();
    const [existing] = await tx
      .select({ id: schema.userTable.id })
      .from(schema.userTable)
      .where(eq(schema.userTable.email, candidate))
      .limit(1);
    if (!existing) return candidate;
  }
  throw new HTTPException(500, {
    message: "No se pudo generar un identificador interno único",
  });
}

/**
 * Aprovisiona de forma idempotente un responsable militar en AGENDA a partir de su cédula en SIGEFANB
 * y garantiza su membresía en el workspace indicado con el rol `responsable`.
 */
export async function provisionarResponsable({
  cedula,
  personaToken,
  workspaceId,
  actorUserId,
  ipAddress = null,
  userAgent = null,
}: ProvisionarResponsableInput): Promise<ProvisionarResponsableResult> {
  const normalizedCedula = resolveCedulaOrToken({ cedula, personaToken });

  await ensureWorkspaceExists(workspaceId);

  const existing = await findLinkedUserByCedula(normalizedCedula);
  if (existing) {
    await ensureWorkspaceMember(workspaceId, existing.id);
    return { user: existing, created: false };
  }

  const persona = await obtenerPersonalPorCedula(normalizedCedula);
  if (!persona) {
    throw new HTTPException(404, {
      message: "No se encontró personal activo con esa cédula en SIGEFANB",
    });
  }

  return db.transaction(async (tx) => {
    const existingInTx = await findLinkedUserByCedula(persona.cedula, tx);
    if (existingInTx) {
      await ensureWorkspaceMember(workspaceId, existingInTx.id, tx);
      return { user: existingInTx, created: false };
    }

    const email = await resolveUniqueSyntheticEmail(tx);
    const now = new Date();

    const [createdUser] = await tx
      .insert(schema.userTable)
      .values({
        name: persona.nombreCompleto,
        email,
        emailVerified: false,
        role: "responsable",
      })
      .returning({
        id: schema.userTable.id,
        name: schema.userTable.name,
        email: schema.userTable.email,
        image: schema.userTable.image,
      });

    if (!createdUser) {
      throw new HTTPException(500, {
        message: "No se pudo crear el usuario del responsable",
      });
    }

    await tx.insert(schema.militarPerfilTable).values({
      userId: createdUser.id,
      cedula: persona.cedula,
      nacionalidad: persona.nacionalidad,
      nombres: persona.nombres ?? null,
      apellidos: persona.apellidos ?? null,
      grado: persona.grado,
      categoria: persona.categoria ?? null,
      componente: persona.componente,
      unidad: persona.unidad,
      cargo: persona.cargo ?? null,
      sexo: persona.sexo,
      origenBd: persona.origenBd ?? null,
      pendiente: true,
      sincronizadoEn: now,
    });

    const [linkedPersona] = await tx
      .update(schema.personaSigefanbTable)
      .set({ userId: createdUser.id })
      .where(eq(schema.personaSigefanbTable.cedula, persona.cedula))
      .returning({ id: schema.personaSigefanbTable.id });

    if (linkedPersona) {
      await tx
        .update(schema.taskTable)
        .set({ userId: createdUser.id })
        .where(
          and(
            eq(schema.taskTable.responsablePersonaId, linkedPersona.id),
            isNull(schema.taskTable.userId),
          ),
        );
    }

    await tx.insert(schema.workspaceUserTable).values({
      workspaceId,
      userId: createdUser.id,
      role: "responsable",
      joinedAt: now,
    });

    await recordAdminAction(
      {
        actorUserId,
        action: "sigefanb.user_provisioned",
        targetType: "user",
        targetId: createdUser.id,
        targetLabel: maskCedula(persona.cedula, persona.nacionalidad),
        metadata: {
          workspaceId,
          nacionalidad: persona.nacionalidad,
          grado: persona.grado,
          componente: persona.componente,
        },
        ipAddress,
        userAgent,
      },
      tx,
    );

    const maskedCedula = maskCedula(persona.cedula, persona.nacionalidad);
    return {
      user: {
        id: createdUser.id,
        name: createdUser.name,
        email: createdUser.email,
        image: createdUser.image,
        fotoUrl: buildUserFotoUrl(createdUser.id),
        cedula: maskedCedula,
        cedulaEnmascarada: maskedCedula,
        nacionalidad: persona.nacionalidad,
        grado: persona.grado,
        componente: persona.componente,
        unidad: persona.unidad,
        pendiente: true,
      },
      created: true,
    };
  });
}
