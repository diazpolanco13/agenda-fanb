import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import db from "../../database";
import { militarPerfilTable, userTable } from "../../database/schema";
import { escapeLikePattern } from "../../search/like-pattern";
import { instanceAdminRoleSql } from "../../utils/instance-admin-role";
import { notBannedCondition } from "../../utils/user-ban";
import { adminUserColumns, toAdminUser } from "../users/admin-user-columns";

type ListUsersInput = {
  search?: string;
  status?: "active" | "deactivated";
  role?: string;
  emailVerified?: boolean;
  componente?: "EJB" | "ARB" | "AMB" | "GNB" | "MIL" | "sin_vinculo";
  grado?: string;
  page: number;
  limit: number;
};

// Qualified by hand: Drizzle leaves columns bare in one-table selects.
const userRoles = sql`string_to_array("user"."role", ',')`;

/** `user` means no admin or custom role: the roles that grant nothing. */
function roleCondition(role: string, isAdmin: SQL) {
  if (role === "admin") return isAdmin;
  if (role !== "user") return sql`${role} = ANY(${userRoles})`;
  return sql`NOT ${isAdmin} AND NOT EXISTS (
    SELECT 1 FROM "instance_role" r WHERE r."name" = ANY(${userRoles})
  )`;
}

function filters({
  search,
  status,
  role,
  emailVerified,
  componente,
  grado,
}: ListUsersInput) {
  const term = search?.trim() ?? "";
  const pattern = `%${escapeLikePattern(term)}%`;
  const digitsTerm = term
    .replace(/^[VvEe]-?/, "")
    .replace(/\./g, "")
    .trim();
  const cedulaPattern = `%${escapeLikePattern(digitsTerm || term)}%`;
  const gradoTrimmed = grado?.trim() ?? "";
  const gradoPattern = `%${escapeLikePattern(gradoTrimmed)}%`;
  const active = notBannedCondition();
  const isAdmin = sql`coalesce(${instanceAdminRoleSql(userTable.role)}, false)`;
  return and(
    term
      ? or(
          ilike(userTable.name, pattern),
          ilike(userTable.email, pattern),
          sql`EXISTS (
            SELECT 1 FROM "militar_perfil" mp
            WHERE mp."user_id" = "user"."id"
              AND (mp."cedula" ILIKE ${pattern} OR mp."cedula" ILIKE ${cedulaPattern})
          )`,
        )
      : undefined,
    status === undefined
      ? undefined
      : status === "deactivated"
        ? sql`NOT (${active})`
        : active,
    role === undefined ? undefined : roleCondition(role, isAdmin),
    emailVerified === undefined
      ? undefined
      : eq(userTable.emailVerified, emailVerified),
    componente === undefined
      ? undefined
      : componente === "sin_vinculo"
        ? sql`NOT EXISTS (
            SELECT 1 FROM "militar_perfil" mp
            WHERE mp."user_id" = "user"."id"
              AND mp."sincronizado_en" IS NOT NULL
          )`
        : sql`EXISTS (
            SELECT 1 FROM "militar_perfil" mp
            WHERE mp."user_id" = "user"."id"
              AND mp."componente" = ${componente}
              AND mp."sincronizado_en" IS NOT NULL
          )`,
    gradoTrimmed
      ? sql`EXISTS (
          SELECT 1 FROM "militar_perfil" mp
          WHERE mp."user_id" = "user"."id"
            AND mp."grado" ILIKE ${gradoPattern}
        )`
      : undefined,
  );
}

export async function listUsers(input: ListUsersInput) {
  const where = filters(input);
  const { page, limit } = input;

  const [rows, [totalRow], gradosRows] = await Promise.all([
    db
      .select(adminUserColumns)
      .from(userTable)
      .where(where)
      .orderBy(desc(userTable.createdAt), desc(userTable.id))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ value: count() }).from(userTable).where(where),
    db
      .selectDistinct({ grado: militarPerfilTable.grado })
      .from(militarPerfilTable)
      .where(
        and(
          isNotNull(militarPerfilTable.grado),
          isNotNull(militarPerfilTable.sincronizadoEn),
        ),
      )
      .orderBy(asc(militarPerfilTable.grado)),
  ]);

  return {
    users: rows.map(toAdminUser),
    total: totalRow?.value ?? 0,
    gradosDisponibles: gradosRows
      .map((r) => r.grado)
      .filter((g): g is string => Boolean(g)),
  };
}

export default listUsers;
