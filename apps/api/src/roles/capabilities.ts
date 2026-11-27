import { asc } from "drizzle-orm";
import db from "../database";
import { instanceRoleTable } from "../database/schema";
import { splitRoles } from "../utils/split-roles";

export type RoleCapabilities = {
  veConfidencial: boolean;
  apruebaOrdenes: boolean;
  recibeEscalamiento: boolean;
  restringidoAAsignadas: boolean;
};

export type RoleCapabilityFlag =
  | "veConfidencial"
  | "apruebaOrdenes"
  | "recibeEscalamiento";

const BUILT_IN_FULL_CAPABILITIES: RoleCapabilities = {
  veConfidencial: true,
  apruebaOrdenes: true,
  recibeEscalamiento: false,
  restringidoAAsignadas: false,
};

const CACHE_TTL_MS = 5_000;

let cachedMap: {
  expiresAt: number;
  value: Promise<Map<string, RoleCapabilities>>;
} | null = null;

async function readRoleCapabilitiesFromDb(): Promise<
  Map<string, RoleCapabilities>
> {
  const rows = await db
    .select({
      name: instanceRoleTable.name,
      veConfidencial: instanceRoleTable.veConfidencial,
      apruebaOrdenes: instanceRoleTable.apruebaOrdenes,
      recibeEscalamiento: instanceRoleTable.recibeEscalamiento,
      restringidoAAsignadas: instanceRoleTable.restringidoAAsignadas,
    })
    .from(instanceRoleTable)
    .orderBy(asc(instanceRoleTable.name));

  const map = new Map<string, RoleCapabilities>();
  map.set("owner", BUILT_IN_FULL_CAPABILITIES);
  map.set("admin", BUILT_IN_FULL_CAPABILITIES);

  for (const row of rows) {
    map.set(row.name, {
      veConfidencial: Boolean(row.veConfidencial),
      apruebaOrdenes: Boolean(row.apruebaOrdenes),
      recibeEscalamiento: Boolean(row.recibeEscalamiento),
      restringidoAAsignadas: Boolean(row.restringidoAAsignadas),
    });
  }

  return map;
}

/**
 * Devuelve un mapa `nombreRol -> capacidades` leído desde `instance_role`
 * (más roles integrados `owner` y `admin`) con caché breve de 5 s.
 */
export async function getRoleCapabilitiesMap(): Promise<
  Map<string, RoleCapabilities>
> {
  const now = Date.now();
  if (!cachedMap || cachedMap.expiresAt <= now) {
    const value = readRoleCapabilitiesFromDb();
    cachedMap = { expiresAt: now + CACHE_TTL_MS, value };
    value.catch(() => {
      if (cachedMap?.value === value) cachedMap = null;
    });
  }
  return cachedMap.value;
}

export function invalidateRoleCapabilitiesCache(): void {
  cachedMap = null;
}

/**
 * Evalúa si alguno de los roles otorgados posee la capacidad solicitada.
 * Los roles integrados `owner` y `admin` conservan acceso para `veConfidencial` y `apruebaOrdenes`.
 */
export function resolveRolesHaveCapability(
  roles: readonly string[],
  capability: RoleCapabilityFlag,
  map?: ReadonlyMap<string, RoleCapabilities>,
): boolean {
  for (const role of roles) {
    if (
      (capability === "veConfidencial" || capability === "apruebaOrdenes") &&
      (role === "owner" || role === "admin")
    ) {
      return true;
    }
    const caps = map?.get(role);
    if (caps?.[capability] === true) {
      return true;
    }
  }
  return false;
}

/**
 * Determina si la combinación de roles queda restringida únicamente a tareas asignadas.
 * Retorna `true` solo si hay al menos un rol con `restringidoAAsignadas = true`
 * y ningún rol con `restringidoAAsignadas = false` (ni `owner`/`admin`).
 */
export function resolveIsRestrictedByCapabilities(
  roles: readonly string[],
  map?: ReadonlyMap<string, RoleCapabilities>,
): boolean {
  if (roles.length === 0) return false;
  if (roles.includes("owner") || roles.includes("admin")) {
    return false;
  }

  let hasRestricted = false;
  for (const role of roles) {
    const caps = map?.get(role);
    if (!caps) continue;
    if (!caps.restringidoAAsignadas) {
      return false;
    }
    hasRestricted = true;
  }

  return hasRestricted;
}

export async function memberRolesHaveCapability(
  roleString: string | null | undefined,
  capability: RoleCapabilityFlag,
): Promise<boolean> {
  const roles = splitRoles(roleString);
  if (roles.length === 0) return false;
  const map = await getRoleCapabilitiesMap();
  return resolveRolesHaveCapability(roles, capability, map);
}
