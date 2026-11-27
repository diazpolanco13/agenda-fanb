import bcrypt from "bcryptjs";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { recordAdminAction } from "../admin/audit/record-admin-action";
import { generateReadableTemporaryPassword } from "../admin/controllers/generate-temporary-password";
import db from "../database";
import {
  accountTable,
  militarPerfilTable,
  personaSigefanbTable,
  taskTable,
  userTable,
  workspaceTable,
  workspaceUserTable,
} from "../database/schema";
import { z } from "../openapi";
import type { DbOrTx } from "../project-access/db-or-tx";
import { isBanActive, notBannedCondition } from "../utils/user-ban";
import { generateOpaqueInternalEmail } from "../utils/internal-email";
import {
  maskCedula,
  normalizeCedulaInput,
  rankInsignia,
} from "./military-assets";
import {
  buildOpaqueFotoUrl,
  buildPersonaFotoUrl,
  buildUserFotoUrl,
  resolveCedulaOrToken,
  signFotoToken,
} from "./foto-token";
import {
  obtenerPersonalPorCedula,
  type SigefanbPersonalItem,
} from "./personal-query";
import { SigefanbUnavailableError } from "./pools";

export type PersonaSigefanbDto = {
  id: string;
  cedula: string;
  cedulaEnmascarada: string;
  nacionalidad: string;
  nombreCompleto: string;
  nombres: string | null;
  apellidos: string | null;
  grado: string | null;
  categoria: string | null;
  componente: string | null;
  unidad: string | null;
  cargo: string | null;
  sexo: string | null;
  fotoUrl: string | null;
  insignia: string | null;
  telefono: string | null;
  correo: string | null;
  origenBd: string | null;
  userId: string | null;
  sincronizadoEn: string | null;
  createdAt: string;
  updatedAt: string;
};

const emailValidator = z.email().max(254);

function normalizeTelefono(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCorreo(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  if (!emailValidator.safeParse(trimmed).success) {
    throw new HTTPException(400, {
      message: "El correo electrónico ingresado no es válido",
    });
  }
  return trimmed;
}

export function toPersonaSigefanbDto(
  row: typeof personaSigefanbTable.$inferSelect,
): PersonaSigefanbDto {
  const maskedCedula = maskCedula(row.cedula, row.nacionalidad);
  return {
    id: row.id,
    cedula: maskedCedula,
    cedulaEnmascarada: maskedCedula,
    nacionalidad: row.nacionalidad,
    nombreCompleto: row.nombreCompleto,
    nombres: row.nombres ?? null,
    apellidos: row.apellidos ?? null,
    grado: row.grado,
    categoria: row.categoria,
    componente: row.componente,
    unidad: row.unidad,
    cargo: row.cargo,
    sexo: row.sexo,
    fotoUrl: row.userId
      ? buildUserFotoUrl(row.userId)
      : buildPersonaFotoUrl(row.id),
    insignia:
      rankInsignia(row.grado ?? row.cargo, row.componente, row.unidad)?.src ??
      null,
    telefono: row.telefono,
    correo: row.correo,
    origenBd: row.origenBd,
    userId: row.userId,
    sincronizadoEn: row.sincronizadoEn
      ? row.sincronizadoEn.toISOString()
      : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toExternalPersonaDto(
  row: typeof personaSigefanbTable.$inferSelect,
): PersonaSigefanbDto {
  const dto = toPersonaSigefanbDto(row);
  return {
    ...dto,
    userId: null,
    fotoUrl: buildPersonaFotoUrl(row.id),
  };
}

/**
 * Sanea un resultado de búsqueda SIGEFANB para respuesta HTTP:
 * sustituye `fotoUrl` por una ruta opaca (`/u/`, `/p/` o `/t/`), añade `personaToken`
 * y enmascara `cedula` salvo que `preserveRawCedula` sea true (consulta directa por cédula).
 */
export function sanitizePersonalItemForResponse<T extends SigefanbPersonalItem>(
  item: T,
  options?: { preserveRawCedula?: boolean },
): T {
  const rawCedula = normalizeCedulaInput(item.cedula);
  const masked = maskCedula(rawCedula ?? item.cedula, item.nacionalidad);
  const personaToken = rawCedula
    ? (item.personaToken ?? signFotoToken(rawCedula))
    : item.personaToken;
  const fotoUrl =
    buildOpaqueFotoUrl({
      userId: item.agendaUserId,
      personaId: item.agendaPersonaId,
      cedula: rawCedula,
    }) ?? item.fotoUrl;

  return {
    ...item,
    cedula: options?.preserveRawCedula ? (rawCedula ?? item.cedula) : masked,
    cedulaEnmascarada: masked,
    ...(personaToken ? { personaToken } : {}),
    fotoUrl,
  };
}

/**
 * Enriquece resultados de SIGEFANB con su vínculo actual en AGENDA
 * (`userId`, `persona_sigefanb.id`, teléfono y correo) en 2 consultas batch.
 */
export async function enrichSigefanbItemsWithAgenda<
  T extends SigefanbPersonalItem,
>(items: T[]): Promise<T[]> {
  if (items.length === 0) return items;

  const cedulas = [
    ...new Set(items.map((item) => item.cedula).filter(Boolean)),
  ];
  if (cedulas.length === 0) return items;

  const [perfiles, personas] = await Promise.all([
    db
      .select({
        userId: militarPerfilTable.userId,
        cedula: militarPerfilTable.cedula,
        telefono: militarPerfilTable.telefono,
        correo: militarPerfilTable.correo,
        banned: userTable.banned,
        banExpires: userTable.banExpires,
      })
      .from(militarPerfilTable)
      .innerJoin(userTable, eq(userTable.id, militarPerfilTable.userId))
      .where(inArray(militarPerfilTable.cedula, cedulas)),
    db
      .select({
        id: personaSigefanbTable.id,
        cedula: personaSigefanbTable.cedula,
        userId: personaSigefanbTable.userId,
        telefono: personaSigefanbTable.telefono,
        correo: personaSigefanbTable.correo,
        banned: userTable.banned,
        banExpires: userTable.banExpires,
      })
      .from(personaSigefanbTable)
      .leftJoin(userTable, eq(userTable.id, personaSigefanbTable.userId))
      .where(inArray(personaSigefanbTable.cedula, cedulas)),
  ]);

  const perfilByCedula = new Map(perfiles.map((p) => [p.cedula, p]));
  const personaByCedula = new Map(personas.map((p) => [p.cedula, p]));

  return items.map((item) => {
    const perfil = perfilByCedula.get(item.cedula);
    const persona = personaByCedula.get(item.cedula);
    const rawUserId = perfil?.userId ?? persona?.userId ?? null;
    const banState = perfil
      ? { banned: perfil.banned, banExpires: perfil.banExpires }
      : persona?.userId
        ? { banned: persona.banned, banExpires: persona.banExpires }
        : null;
    const cuentaInactiva = Boolean(rawUserId && isBanActive(banState));
    const agendaUserId = cuentaInactiva ? null : rawUserId;

    return {
      ...item,
      agendaUserId,
      agendaPersonaId: persona?.id ?? null,
      tieneCuentaAgenda: Boolean(agendaUserId),
      cuentaInactiva,
      telefono: perfil?.telefono ?? persona?.telefono ?? null,
      correo: perfil?.correo ?? persona?.correo ?? null,
    };
  });
}

async function ensureWorkspaceExists(
  workspaceId: string,
  database: DbOrTx = db,
): Promise<void> {
  const [ws] = await database
    .select({ id: schemaWorkspaceId })
    .from(workspaceTable)
    .where(eq(workspaceTable.id, workspaceId))
    .limit(1);

  if (!ws) {
    throw new HTTPException(404, {
      message: "Espacio de trabajo no encontrado",
    });
  }
}

const schemaWorkspaceId = workspaceTable.id;

async function ensureWorkspaceMember(
  workspaceId: string,
  userId: string,
  database: DbOrTx = db,
): Promise<void> {
  const [existing] = await database
    .select({ id: workspaceUserTable.id })
    .from(workspaceUserTable)
    .where(
      and(
        eq(workspaceUserTable.workspaceId, workspaceId),
        eq(workspaceUserTable.userId, userId),
      ),
    )
    .limit(1);

  if (!existing) {
    await database.insert(workspaceUserTable).values({
      workspaceId,
      userId,
      role: "responsable",
      joinedAt: new Date(),
    });
  }
}

async function findUserByCedula(
  cedula: string,
  database: DbOrTx = db,
  options?: { includeBanned?: boolean },
) {
  const [row] = await database
    .select({
      userId: userTable.id,
      name: userTable.name,
      email: userTable.email,
      image: userTable.image,
      banned: userTable.banned,
      banExpires: userTable.banExpires,
      cedula: militarPerfilTable.cedula,
      nacionalidad: militarPerfilTable.nacionalidad,
      grado: militarPerfilTable.grado,
      categoria: militarPerfilTable.categoria,
      componente: militarPerfilTable.componente,
      unidad: militarPerfilTable.unidad,
      cargo: militarPerfilTable.cargo,
      sexo: militarPerfilTable.sexo,
      telefono: militarPerfilTable.telefono,
      correo: militarPerfilTable.correo,
      origenBd: militarPerfilTable.origenBd,
      pendiente: militarPerfilTable.pendiente,
      sincronizadoEn: militarPerfilTable.sincronizadoEn,
    })
    .from(militarPerfilTable)
    .innerJoin(userTable, eq(userTable.id, militarPerfilTable.userId))
    .where(
      options?.includeBanned
        ? eq(militarPerfilTable.cedula, cedula)
        : and(eq(militarPerfilTable.cedula, cedula), notBannedCondition()),
    )
    .limit(1);

  return row ?? null;
}

async function upsertPersonaSnapshot(
  input: {
    cedula: string;
    nacionalidad: string;
    nombreCompleto: string;
    nombres?: string | null;
    apellidos?: string | null;
    grado: string | null;
    categoria: string | null;
    componente: string | null;
    unidad: string | null;
    cargo: string | null;
    sexo: string | null;
    fotoUrl: string | null;
    origenBd: string | null;
    userId: string | null;
    telefono?: string | null;
    correo?: string | null;
    sincronizadoEn: Date | null;
  },
  database: DbOrTx = db,
) {
  const [existing] = await database
    .select()
    .from(personaSigefanbTable)
    .where(eq(personaSigefanbTable.cedula, input.cedula))
    .limit(1);

  if (existing) {
    const [updated] = await database
      .update(personaSigefanbTable)
      .set({
        nacionalidad: input.nacionalidad,
        nombreCompleto: input.nombreCompleto,
        ...(input.nombres !== undefined ? { nombres: input.nombres } : {}),
        ...(input.apellidos !== undefined
          ? { apellidos: input.apellidos }
          : {}),
        grado: input.grado,
        categoria: input.categoria,
        componente: input.componente,
        unidad: input.unidad,
        cargo: input.cargo,
        sexo: input.sexo,
        fotoUrl: input.fotoUrl,
        origenBd: input.origenBd,
        userId: input.userId ?? existing.userId,
        ...(input.telefono !== undefined ? { telefono: input.telefono } : {}),
        ...(input.correo !== undefined ? { correo: input.correo } : {}),
        sincronizadoEn: input.sincronizadoEn ?? existing.sincronizadoEn,
      })
      .where(eq(personaSigefanbTable.id, existing.id))
      .returning();

    if (!updated) {
      throw new HTTPException(500, {
        message: "No se pudo actualizar la persona SIGEFANB",
      });
    }
    return updated;
  }

  const [created] = await database
    .insert(personaSigefanbTable)
    .values({
      cedula: input.cedula,
      nacionalidad: input.nacionalidad,
      nombreCompleto: input.nombreCompleto,
      nombres: input.nombres ?? null,
      apellidos: input.apellidos ?? null,
      grado: input.grado,
      categoria: input.categoria,
      componente: input.componente,
      unidad: input.unidad,
      cargo: input.cargo,
      sexo: input.sexo,
      fotoUrl: input.fotoUrl,
      origenBd: input.origenBd,
      userId: input.userId,
      telefono: input.telefono ?? null,
      correo: input.correo ?? null,
      sincronizadoEn: input.sincronizadoEn,
    })
    .returning();

  if (!created) {
    throw new HTTPException(500, {
      message: "No se pudo registrar la persona SIGEFANB",
    });
  }
  return created;
}

/**
 * Registra o sincroniza una persona SIGEFANB para asignarla como responsable.
 * Si ya posee cuenta AGENDA (`militar_perfil`), garantiza su membresía en el workspace
 * y vincula `persona_sigefanb`. Si no posee cuenta, la guarda en `persona_sigefanb` sin crear `user`.
 */
export async function upsertPersonaSigefanb(input: {
  cedula?: string | null;
  personaToken?: string | null;
  workspaceId: string;
  telefono?: string | null;
  correo?: string | null;
  actorUserId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{
  tipo: "usuario" | "externo";
  userId: string | null;
  persona: PersonaSigefanbDto;
}> {
  const normalizedCedula = resolveCedulaOrToken({
    cedula: input.cedula,
    personaToken: input.personaToken,
  });

  const telefono = normalizeTelefono(input.telefono);
  const correo = normalizeCorreo(input.correo);

  await ensureWorkspaceExists(input.workspaceId);

  const existingUser = await findUserByCedula(normalizedCedula);

  let sigefanbItem: SigefanbPersonalItem | null = null;
  try {
    sigefanbItem = await obtenerPersonalPorCedula(normalizedCedula);
  } catch (error) {
    if (!(error instanceof SigefanbUnavailableError)) {
      throw error;
    }
    if (!existingUser) {
      const [cachedPersona] = await db
        .select()
        .from(personaSigefanbTable)
        .where(eq(personaSigefanbTable.cedula, normalizedCedula))
        .limit(1);

      if (!cachedPersona) {
        throw error;
      }

      const [updated] =
        telefono !== undefined || correo !== undefined
          ? await db
              .update(personaSigefanbTable)
              .set({
                ...(telefono !== undefined ? { telefono } : {}),
                ...(correo !== undefined ? { correo } : {}),
              })
              .where(eq(personaSigefanbTable.id, cachedPersona.id))
              .returning()
          : [cachedPersona];

      const finalRow = updated ?? cachedPersona;
      let isBannedUser = false;
      if (finalRow.userId) {
        const [linked] = await db
          .select({
            banned: userTable.banned,
            banExpires: userTable.banExpires,
          })
          .from(userTable)
          .where(eq(userTable.id, finalRow.userId))
          .limit(1);
        isBannedUser = isBanActive(linked);
      }

      if (finalRow.userId && !isBannedUser) {
        return {
          tipo: "usuario",
          userId: finalRow.userId,
          persona: toPersonaSigefanbDto(finalRow),
        };
      }

      return {
        tipo: "externo",
        userId: null,
        persona: toExternalPersonaDto(finalRow),
      };
    }
  }

  const now = new Date();

  if (existingUser) {
    await ensureWorkspaceMember(input.workspaceId, existingUser.userId);

    if (telefono !== undefined || correo !== undefined) {
      await db
        .update(militarPerfilTable)
        .set({
          ...(telefono !== undefined ? { telefono } : {}),
          ...(correo !== undefined ? { correo } : {}),
        })
        .where(eq(militarPerfilTable.userId, existingUser.userId));
    }

    const personaRow = await upsertPersonaSnapshot({
      cedula: normalizedCedula,
      nacionalidad:
        sigefanbItem?.nacionalidad ?? existingUser.nacionalidad ?? "V",
      nombreCompleto: sigefanbItem?.nombreCompleto ?? existingUser.name,
      nombres: sigefanbItem?.nombres,
      apellidos: sigefanbItem?.apellidos,
      grado: sigefanbItem?.grado ?? existingUser.grado ?? null,
      categoria: sigefanbItem?.categoria ?? existingUser.categoria ?? null,
      componente: sigefanbItem?.componente ?? existingUser.componente ?? null,
      unidad: sigefanbItem?.unidad ?? existingUser.unidad ?? null,
      cargo: sigefanbItem?.cargo ?? existingUser.cargo ?? null,
      sexo: sigefanbItem?.sexo ?? existingUser.sexo ?? null,
      fotoUrl: null,
      origenBd: sigefanbItem?.origenBd ?? existingUser.origenBd ?? null,
      userId: existingUser.userId,
      telefono: telefono !== undefined ? telefono : existingUser.telefono,
      correo: correo !== undefined ? correo : existingUser.correo,
      sincronizadoEn: sigefanbItem ? now : existingUser.sincronizadoEn,
    });

    return {
      tipo: "usuario",
      userId: existingUser.userId,
      persona: toPersonaSigefanbDto(personaRow),
    };
  }

  if (!sigefanbItem) {
    throw new HTTPException(404, {
      message: "No se encontró personal activo con esa cédula en SIGEFANB",
    });
  }

  const personaRow = await upsertPersonaSnapshot({
    cedula: sigefanbItem.cedula,
    nacionalidad: sigefanbItem.nacionalidad,
    nombreCompleto: sigefanbItem.nombreCompleto,
    nombres: sigefanbItem.nombres ?? null,
    apellidos: sigefanbItem.apellidos ?? null,
    grado: sigefanbItem.grado || null,
    categoria: sigefanbItem.categoria ?? null,
    componente: sigefanbItem.componente,
    unidad: sigefanbItem.unidad,
    cargo: sigefanbItem.cargo ?? null,
    sexo: sigefanbItem.sexo,
    fotoUrl: null,
    origenBd: sigefanbItem.origenBd ?? null,
    userId: null,
    telefono,
    correo,
    sincronizadoEn: now,
  });

  if (input.actorUserId) {
    void recordAdminAction({
      actorUserId: input.actorUserId,
      action: "sigefanb.persona_upserted",
      targetType: "persona_sigefanb",
      targetId: personaRow.id,
      targetLabel: maskCedula(personaRow.cedula, personaRow.nacionalidad),
      metadata: {
        workspaceId: input.workspaceId,
        componente: personaRow.componente,
        grado: personaRow.grado,
      },
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    }).catch(() => {});
  }

  return {
    tipo: "externo",
    userId: null,
    persona: toExternalPersonaDto(personaRow),
  };
}

/**
 * Actualiza teléfono y/o correo de contacto de una persona SIGEFANB y los sincroniza
 * con `militar_perfil` si tiene cuenta AGENDA vinculada.
 */
export async function updatePersonaSigefanbContacto(input: {
  id: string;
  telefono?: string | null;
  correo?: string | null;
}): Promise<PersonaSigefanbDto> {
  const telefono = normalizeTelefono(input.telefono);
  const correo = normalizeCorreo(input.correo);

  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(personaSigefanbTable)
      .where(eq(personaSigefanbTable.id, input.id))
      .limit(1);

    if (!existing) {
      throw new HTTPException(404, {
        message: "Persona SIGEFANB no encontrada",
      });
    }

    const patch: Partial<typeof personaSigefanbTable.$inferInsert> = {};
    if (telefono !== undefined) patch.telefono = telefono;
    if (correo !== undefined) patch.correo = correo;

    let resultRow = existing;
    if (Object.keys(patch).length > 0) {
      const [saved] = await tx
        .update(personaSigefanbTable)
        .set(patch)
        .where(eq(personaSigefanbTable.id, existing.id))
        .returning();
      if (saved) resultRow = saved;

      if (existing.userId) {
        await tx
          .update(militarPerfilTable)
          .set({
            ...(telefono !== undefined ? { telefono } : {}),
            ...(correo !== undefined ? { correo } : {}),
          })
          .where(eq(militarPerfilTable.userId, existing.userId));
      }
    }

    return resultRow;
  });

  return toPersonaSigefanbDto(updated);
}

async function resolveInviteEmail(
  persona: typeof personaSigefanbTable.$inferSelect,
  tx: DbOrTx,
): Promise<string> {
  const candidate = persona.correo?.trim().toLowerCase();
  if (candidate && emailValidator.safeParse(candidate).success) {
    const [taken] = await tx
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(sql`lower(${userTable.email})`, candidate))
      .limit(1);
    if (!taken) return candidate;
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidateEmail = generateOpaqueInternalEmail();
    const [existing] = await tx
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(sql`lower(${userTable.email})`, candidateEmail))
      .limit(1);
    if (!existing) return candidateEmail;
  }
  throw new HTTPException(500, {
    message: "No se pudo generar un identificador interno único",
  });
}

/**
 * Convierte una persona SIGEFANB externa en usuario AGENDA con rol `responsable`,
 * vincula sus tareas pendientes (`responsable_persona_id` -> `assignee_id`) y opcionalmente
 * genera una contraseña temporal de un solo uso.
 */
export async function invitarPersonaSigefanb(input: {
  id: string;
  workspaceId: string;
  generarContrasenaTemporal?: boolean;
  actorUserId: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{
  created: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    fotoUrl?: string | null;
    role: string | null;
    cedula: string;
    cedulaEnmascarada?: string;
    nacionalidad: string | null;
    grado: string | null;
    componente: string | null;
    unidad: string | null;
    pendiente: boolean;
  };
  persona: PersonaSigefanbDto;
  temporaryPassword?: string;
}> {
  await ensureWorkspaceExists(input.workspaceId);

  const generarTemporal = input.generarContrasenaTemporal !== false;
  const temporaryPassword = generarTemporal
    ? generateReadableTemporaryPassword(12)
    : undefined;
  const passwordHash = temporaryPassword
    ? await bcrypt.hash(temporaryPassword, 10)
    : null;

  return db.transaction(async (tx) => {
    const [persona] = await tx
      .select()
      .from(personaSigefanbTable)
      .where(eq(personaSigefanbTable.id, input.id))
      .for("update")
      .limit(1);

    if (!persona) {
      throw new HTTPException(404, {
        message: "Persona SIGEFANB no encontrada",
      });
    }

    const linkedUser =
      (persona.userId
        ? await tx
            .select({
              id: userTable.id,
              name: userTable.name,
              email: userTable.email,
              image: userTable.image,
              role: userTable.role,
              banned: userTable.banned,
              banExpires: userTable.banExpires,
              cedula: militarPerfilTable.cedula,
              nacionalidad: militarPerfilTable.nacionalidad,
              grado: militarPerfilTable.grado,
              componente: militarPerfilTable.componente,
              unidad: militarPerfilTable.unidad,
              pendiente: militarPerfilTable.pendiente,
            })
            .from(userTable)
            .leftJoin(
              militarPerfilTable,
              eq(militarPerfilTable.userId, userTable.id),
            )
            .where(eq(userTable.id, persona.userId))
            .limit(1)
            .then((rows) => rows[0] ?? null)
        : null) ??
      (await findUserByCedula(persona.cedula, tx, { includeBanned: true }).then(
        (found) =>
          found
            ? {
                id: found.userId,
                name: found.name,
                email: found.email,
                image: found.image,
                role: "responsable" as string | null,
                banned: found.banned,
                banExpires: found.banExpires,
                cedula: found.cedula,
                nacionalidad: found.nacionalidad,
                grado: found.grado,
                componente: found.componente,
                unidad: found.unidad,
                pendiente: found.pendiente,
              }
            : null,
      ));

    if (linkedUser && isBanActive(linkedUser)) {
      throw new HTTPException(409, {
        message:
          "Esta persona ya tiene una cuenta desactivada en AGENDA. Reactívala desde Administración de usuarios.",
      });
    }

    if (linkedUser) {
      await ensureWorkspaceMember(input.workspaceId, linkedUser.id, tx);

      let updatedPersona = persona;
      if (persona.userId !== linkedUser.id) {
        const [saved] = await tx
          .update(personaSigefanbTable)
          .set({ userId: linkedUser.id })
          .where(eq(personaSigefanbTable.id, persona.id))
          .returning();
        if (saved) updatedPersona = saved;
      }

      await tx
        .update(taskTable)
        .set({ userId: linkedUser.id })
        .where(
          and(
            eq(taskTable.responsablePersonaId, persona.id),
            isNull(taskTable.userId),
          ),
        );

      const linkedMaskedCedula = maskCedula(
        linkedUser.cedula ?? persona.cedula,
        linkedUser.nacionalidad ?? persona.nacionalidad,
      );
      return {
        created: false,
        user: {
          id: linkedUser.id,
          name: linkedUser.name,
          email: linkedUser.email,
          image: linkedUser.image,
          fotoUrl: buildUserFotoUrl(linkedUser.id),
          role: linkedUser.role,
          cedula: linkedMaskedCedula,
          cedulaEnmascarada: linkedMaskedCedula,
          nacionalidad: linkedUser.nacionalidad ?? persona.nacionalidad,
          grado: linkedUser.grado ?? persona.grado,
          componente: linkedUser.componente ?? persona.componente,
          unidad: linkedUser.unidad ?? persona.unidad,
          pendiente: linkedUser.pendiente ?? false,
        },
        persona: toPersonaSigefanbDto(updatedPersona),
      };
    }

    const email = await resolveInviteEmail(persona, tx);
    const now = new Date();

    const [createdUser] = await tx
      .insert(userTable)
      .values({
        name: persona.nombreCompleto,
        email,
        role: "responsable",
        emailVerified: Boolean(passwordHash),
      })
      .returning({
        id: userTable.id,
        name: userTable.name,
        email: userTable.email,
        image: userTable.image,
        role: userTable.role,
      });

    if (!createdUser) {
      throw new HTTPException(500, {
        message: "No se pudo crear la cuenta de usuario",
      });
    }

    if (passwordHash) {
      await tx.insert(accountTable).values({
        accountId: createdUser.id,
        providerId: "credential",
        userId: createdUser.id,
        password: passwordHash,
      });
    }

    await tx.insert(militarPerfilTable).values({
      userId: createdUser.id,
      cedula: persona.cedula,
      nacionalidad: persona.nacionalidad,
      grado: persona.grado,
      categoria: persona.categoria,
      componente: persona.componente,
      unidad: persona.unidad,
      cargo: persona.cargo,
      sexo: persona.sexo,
      telefono: persona.telefono,
      correo: persona.correo,
      origenBd: persona.origenBd,
      pendiente: !passwordHash,
      sincronizadoEn: persona.sincronizadoEn ?? now,
    });

    await ensureWorkspaceMember(input.workspaceId, createdUser.id, tx);

    const [updatedPersona] = await tx
      .update(personaSigefanbTable)
      .set({ userId: createdUser.id })
      .where(eq(personaSigefanbTable.id, persona.id))
      .returning();

    await tx
      .update(taskTable)
      .set({ userId: createdUser.id })
      .where(
        and(
          eq(taskTable.responsablePersonaId, persona.id),
          isNull(taskTable.userId),
        ),
      );

    await recordAdminAction(
      {
        actorUserId: input.actorUserId,
        action: "sigefanb.persona_invited",
        targetType: "user",
        targetId: createdUser.id,
        targetLabel: maskCedula(persona.cedula, persona.nacionalidad),
        metadata: {
          personaId: persona.id,
          workspaceId: input.workspaceId,
          grado: persona.grado,
          componente: persona.componente,
          withTemporaryPassword: Boolean(temporaryPassword),
        },
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
      tx,
    );

    const invitedMaskedCedula = maskCedula(
      persona.cedula,
      persona.nacionalidad,
    );
    return {
      created: true,
      user: {
        id: createdUser.id,
        name: createdUser.name,
        email: createdUser.email,
        image: createdUser.image,
        fotoUrl: buildUserFotoUrl(createdUser.id),
        role: createdUser.role,
        cedula: invitedMaskedCedula,
        cedulaEnmascarada: invitedMaskedCedula,
        nacionalidad: persona.nacionalidad,
        grado: persona.grado,
        componente: persona.componente,
        unidad: persona.unidad,
        pendiente: !passwordHash,
      },
      persona: toPersonaSigefanbDto(updatedPersona ?? persona),
      ...(temporaryPassword ? { temporaryPassword } : {}),
    };
  });
}
