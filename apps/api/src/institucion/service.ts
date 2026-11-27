import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type { AdminAuditRequest } from "../admin/audit/admin-audit-request";
import { recordAdminAction } from "../admin/audit/record-admin-action";
import db from "../database";
import {
  ajusteInstitucionalTable,
  gradoCatalogoTable,
  instanceRoleTable,
  workspaceTable,
} from "../database/schema";
import {
  invalidateGradoCatalogoCache,
  normalizeRankText,
  refreshGradoCatalogoCache,
} from "../executive/rank-abbrev";
import type { DbOrTx } from "../project-access/db-or-tx";
import {
  AJUSTE_CLAVES,
  type ActaMembreteConfig,
  type AjusteInstitucionalItem,
  type AjusteTipo,
  DEFAULT_APP_NOMBRE,
  DEFAULT_DAILY_BRIEF_ACTIVO,
  DEFAULT_DAILY_BRIEF_HORA,
  DEFAULT_DAILY_BRIEF_TZ,
  DEFAULT_DISCURSO_EJEMPLOS,
  DEFAULT_DISCURSO_PROMPT_SISTEMA,
  DEFAULT_ESCALATION_LEVELS,
  DEFAULT_LOGO_OBJECT_KEY,
  DEFAULT_LOGO_URL,
  DEFAULT_MARCA_CORTA,
  DEFAULT_MEMBRETE_LINEA1,
  DEFAULT_MEMBRETE_LINEA2,
  DEFAULT_MEMBRETE_LINEA3,
  DEFAULT_MEMBRETE_PIE,
  DEFAULT_NOMBRE_INSTITUCION,
  DEFAULT_NUEVO_USUARIO_ROL_ESPACIO,
  DEFAULT_PIE,
  DEFAULT_SIGEFANB_SYNC_ACTIVO,
  DEFAULT_SIGEFANB_SYNC_HORA,
  DEFAULT_SUBTITULO,
  DEFAULT_YELLOW_THRESHOLD_HOURS,
  type AltaUsuariosConfig,
  type DailyBriefScheduleConfig,
  type DiscursoPromptConfig,
  type EscalationLevelConfig,
  type GradoCatalogoItem,
  type InstitucionAdminPayload,
  type PublicInstitucionConfig,
  type RoleOptionItem,
  type SigefanbSyncScheduleConfig,
  type WorkspaceOptionItem,
  isSafeDefaultWorkspaceRole,
  isValidHoraHHmm,
  isValidTimeZone,
} from "./defaults";
import {
  removeLogoFromS3,
  streamLogoFromS3,
  uploadLogoToS3,
} from "./logo-storage";
import {
  invalidateDefaultTimeZoneCache,
  resolveTimeZoneFromMap,
} from "./zona-horaria";

const CACHE_TTL_MS = 5_000;

type AjusteRow = typeof ajusteInstitucionalTable.$inferSelect;

let cachedInstanceRows: {
  expiresAt: number;
  value: Promise<AjusteRow[]>;
} | null = null;

export function invalidateInstitutionalSettings(): void {
  cachedInstanceRows = null;
  invalidateDefaultTimeZoneCache();
}

async function readActiveInstanceRows(): Promise<AjusteRow[]> {
  try {
    return await db
      .select()
      .from(ajusteInstitucionalTable)
      .where(
        and(
          isNull(ajusteInstitucionalTable.workspaceId),
          eq(ajusteInstitucionalTable.activo, true),
        ),
      )
      .orderBy(
        asc(ajusteInstitucionalTable.orden),
        asc(ajusteInstitucionalTable.clave),
      );
  } catch (error) {
    console.warn(
      "[institucion] No se pudo consultar ajuste_institucional; usando fallbacks neutros:",
      error instanceof Error ? error.message : String(error),
    );
    return [];
  }
}

async function getInstanceRowsCached(): Promise<AjusteRow[]> {
  const now = Date.now();
  if (!cachedInstanceRows || cachedInstanceRows.expiresAt <= now) {
    const value = readActiveInstanceRows();
    cachedInstanceRows = { expiresAt: now + CACHE_TTL_MS, value };
    value.catch(() => {
      if (cachedInstanceRows?.value === value) cachedInstanceRows = null;
    });
  }
  return cachedInstanceRows.value;
}

export async function getRawAjustesMap(
  workspaceId?: string | null,
): Promise<Map<string, unknown>> {
  const instanceRows = await getInstanceRowsCached();
  const map = new Map<string, unknown>();
  for (const row of instanceRows) {
    map.set(row.clave, row.valor);
  }

  if (workspaceId) {
    try {
      const wsRows = await db
        .select()
        .from(ajusteInstitucionalTable)
        .where(
          and(
            eq(ajusteInstitucionalTable.workspaceId, workspaceId),
            eq(ajusteInstitucionalTable.activo, true),
          ),
        );
      for (const row of wsRows) {
        map.set(row.clave, row.valor);
      }
    } catch {
      // Ignorar si falla lectura de override por espacio
    }
  }

  return map;
}

function readStringValue(
  map: ReadonlyMap<string, unknown>,
  key: string,
  fallback: string,
): string {
  if (!map.has(key)) return fallback;
  const val = map.get(key);
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  return fallback;
}

function readBooleanValue(
  map: ReadonlyMap<string, unknown>,
  key: string,
  fallback: boolean,
): boolean {
  if (!map.has(key)) return fallback;
  const val = map.get(key);
  if (typeof val === "boolean") return val;
  if (val === "true") return true;
  if (val === "false") return false;
  return fallback;
}

function readNumberValue(
  map: ReadonlyMap<string, unknown>,
  key: string,
  fallback: number,
  min = 0,
): number {
  if (!map.has(key)) return fallback;
  const val = map.get(key);
  const num =
    typeof val === "number"
      ? val
      : typeof val === "string"
        ? Number(val)
        : Number.NaN;
  if (!Number.isFinite(num) || num < min) return fallback;
  return num;
}

export function parseEscalationLevelsValue(
  raw: unknown,
): EscalationLevelConfig[] {
  if (!Array.isArray(raw)) return [...DEFAULT_ESCALATION_LEVELS];
  const parsed: EscalationLevelConfig[] = [];

  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const clave =
      typeof rec.clave === "string" && rec.clave.trim()
        ? rec.clave.trim()
        : typeof rec.id === "string" && rec.id.trim()
          ? rec.id.trim()
          : "";
    if (!clave) continue;
    const id =
      typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : clave;
    const nombre =
      typeof rec.nombre === "string" && rec.nombre.trim()
        ? rec.nombre.trim()
        : clave;
    const horasRaw =
      typeof rec.horasTrasVencimiento === "number"
        ? rec.horasTrasVencimiento
        : Number(rec.horasTrasVencimiento);
    const horasTrasVencimiento =
      Number.isFinite(horasRaw) && horasRaw >= 0 ? Math.floor(horasRaw) : 0;
    const rolesDestinatarios = Array.isArray(rec.rolesDestinatarios)
      ? rec.rolesDestinatarios
          .filter((r): r is string => typeof r === "string" && r.trim() !== "")
          .map((r) => r.trim())
      : [];
    const ordenRaw =
      typeof rec.orden === "number" ? rec.orden : Number(rec.orden);
    const orden = Number.isFinite(ordenRaw) ? Math.floor(ordenRaw) : i + 1;
    const activo = typeof rec.activo === "boolean" ? rec.activo : true;

    parsed.push({
      id,
      clave,
      nombre,
      horasTrasVencimiento,
      rolesDestinatarios: [...new Set(rolesDestinatarios)],
      orden,
      activo,
    });
  }

  return parsed.sort((a, b) => {
    if (a.horasTrasVencimiento !== b.horasTrasVencimiento) {
      return a.horasTrasVencimiento - b.horasTrasVencimiento;
    }
    return a.orden - b.orden;
  });
}

export async function getPublicInstitucionConfig(): Promise<PublicInstitucionConfig> {
  const [map, grados] = await Promise.all([
    getRawAjustesMap(),
    db
      .select({
        nombre: gradoCatalogoTable.nombre,
        nombreNormalizado: gradoCatalogoTable.nombreNormalizado,
        abreviatura: gradoCatalogoTable.abreviatura,
      })
      .from(gradoCatalogoTable)
      .where(eq(gradoCatalogoTable.activo, true))
      .orderBy(asc(gradoCatalogoTable.orden), asc(gradoCatalogoTable.nombre)),
  ]);
  const zonaHoraria = resolveTimeZoneFromMap(map);
  const schedule = parseDailyBriefScheduleFromMap(map);
  return {
    nombreInstitucion: readStringValue(
      map,
      AJUSTE_CLAVES.INSTITUCION_NOMBRE,
      DEFAULT_NOMBRE_INSTITUCION,
    ),
    nombreApp:
      readStringValue(
        map,
        AJUSTE_CLAVES.INSTITUCION_APP_NOMBRE,
        DEFAULT_APP_NOMBRE,
      ) || DEFAULT_APP_NOMBRE,
    marcaCorta:
      readStringValue(
        map,
        AJUSTE_CLAVES.INSTITUCION_MARCA_CORTA,
        DEFAULT_MARCA_CORTA,
      ) || DEFAULT_MARCA_CORTA,
    subtitulo: readStringValue(
      map,
      AJUSTE_CLAVES.INSTITUCION_SUBTITULO,
      DEFAULT_SUBTITULO,
    ),
    pie:
      readStringValue(map, AJUSTE_CLAVES.INSTITUCION_PIE, DEFAULT_PIE) ||
      DEFAULT_PIE,
    logoUrl: readStringValue(
      map,
      AJUSTE_CLAVES.INSTITUCION_LOGO_URL,
      DEFAULT_LOGO_URL,
    ),
    zonaHoraria,
    parteDiarioHora: schedule.hora,
    parteDiarioZonaHoraria: schedule.zonaHoraria,
    parteDiarioActivo: schedule.activo,
    // Valor real en BD (ajuste_institucional); false solo si la fila no existe.
    altoContrastePorDefecto: readBooleanValue(
      map,
      AJUSTE_CLAVES.ACCESIBILIDAD_ALTO_CONTRASTE_POR_DEFECTO,
      false,
    ),
    grados,
  };
}

export async function getActaMembreteConfig(): Promise<ActaMembreteConfig> {
  const map = await getRawAjustesMap();
  const nombreApp =
    readStringValue(
      map,
      AJUSTE_CLAVES.INSTITUCION_APP_NOMBRE,
      DEFAULT_APP_NOMBRE,
    ) || DEFAULT_APP_NOMBRE;
  const nombreInstitucion = readStringValue(
    map,
    AJUSTE_CLAVES.INSTITUCION_NOMBRE,
    DEFAULT_NOMBRE_INSTITUCION,
  );
  return {
    linea1: readStringValue(
      map,
      AJUSTE_CLAVES.MEMBRETE_LINEA1,
      DEFAULT_MEMBRETE_LINEA1,
    ),
    linea2:
      readStringValue(
        map,
        AJUSTE_CLAVES.MEMBRETE_LINEA2,
        nombreInstitucion || DEFAULT_MEMBRETE_LINEA2,
      ) ||
      nombreInstitucion ||
      DEFAULT_MEMBRETE_LINEA2,
    linea3:
      readStringValue(
        map,
        AJUSTE_CLAVES.MEMBRETE_LINEA3,
        DEFAULT_MEMBRETE_LINEA3,
      ) || DEFAULT_MEMBRETE_LINEA3,
    pie:
      readStringValue(map, AJUSTE_CLAVES.MEMBRETE_PIE, DEFAULT_MEMBRETE_PIE) ||
      DEFAULT_MEMBRETE_PIE,
    nombreInstitucion,
    nombreApp,
    logoUrl: readStringValue(
      map,
      AJUSTE_CLAVES.INSTITUCION_LOGO_URL,
      DEFAULT_LOGO_URL,
    ),
    logoObjectKey: readStringValue(
      map,
      AJUSTE_CLAVES.INSTITUCION_LOGO_OBJECT_KEY,
      DEFAULT_LOGO_OBJECT_KEY,
    ),
  };
}

export async function getEscalationLevels(
  workspaceId?: string | null,
): Promise<EscalationLevelConfig[]> {
  const map = await getRawAjustesMap(workspaceId);
  const all = parseEscalationLevelsValue(
    map.get(AJUSTE_CLAVES.ESCALAMIENTO_NIVELES),
  );
  return all.filter((item) => item.activo);
}

export async function getYellowThresholdHours(
  workspaceId?: string | null,
): Promise<number> {
  const map = await getRawAjustesMap(workspaceId);
  return readNumberValue(
    map,
    AJUSTE_CLAVES.ESCALAMIENTO_UMBRAL_AMARILLO_HORAS,
    DEFAULT_YELLOW_THRESHOLD_HOURS,
    1,
  );
}

function parseDailyBriefScheduleFromMap(
  map: ReadonlyMap<string, unknown>,
): DailyBriefScheduleConfig {
  const defaultTz = resolveTimeZoneFromMap(map);
  const activo = readBooleanValue(
    map,
    AJUSTE_CLAVES.PARTE_DIARIO_ACTIVO,
    DEFAULT_DAILY_BRIEF_ACTIVO,
  );
  const rawHora = readStringValue(
    map,
    AJUSTE_CLAVES.PARTE_DIARIO_HORA,
    DEFAULT_DAILY_BRIEF_HORA,
  );
  const hora = isValidHoraHHmm(rawHora) ? rawHora : DEFAULT_DAILY_BRIEF_HORA;
  const rawTz = readStringValue(
    map,
    AJUSTE_CLAVES.PARTE_DIARIO_ZONA_HORARIA,
    defaultTz || DEFAULT_DAILY_BRIEF_TZ,
  );
  const zonaHoraria = isValidTimeZone(rawTz)
    ? rawTz
    : defaultTz || DEFAULT_DAILY_BRIEF_TZ;

  return { activo, hora, zonaHoraria };
}

export async function getDailyBriefSchedule(): Promise<DailyBriefScheduleConfig> {
  const map = await getRawAjustesMap();
  return parseDailyBriefScheduleFromMap(map);
}

function parseSigefanbSyncScheduleFromMap(
  map: ReadonlyMap<string, unknown>,
): SigefanbSyncScheduleConfig {
  const defaultTz = resolveTimeZoneFromMap(map);
  const activo = readBooleanValue(
    map,
    AJUSTE_CLAVES.SIGEFANB_SYNC_ACTIVO,
    DEFAULT_SIGEFANB_SYNC_ACTIVO,
  );
  const rawHora = readStringValue(
    map,
    AJUSTE_CLAVES.SIGEFANB_SYNC_HORA,
    DEFAULT_SIGEFANB_SYNC_HORA,
  );
  const hora = isValidHoraHHmm(rawHora) ? rawHora : DEFAULT_SIGEFANB_SYNC_HORA;
  const rawTz = readStringValue(
    map,
    AJUSTE_CLAVES.SIGEFANB_SYNC_ZONA_HORARIA,
    defaultTz,
  );
  const zonaHoraria = isValidTimeZone(rawTz) ? rawTz : defaultTz;

  return { activo, hora, zonaHoraria };
}

export async function getSigefanbSyncSchedule(): Promise<SigefanbSyncScheduleConfig> {
  const map = await getRawAjustesMap();
  return parseSigefanbSyncScheduleFromMap(map);
}

function parseDiscursoPromptFromMap(
  map: ReadonlyMap<string, unknown>,
): DiscursoPromptConfig {
  const promptSistema =
    readStringValue(
      map,
      AJUSTE_CLAVES.DISCURSO_PROMPT_SISTEMA,
      DEFAULT_DISCURSO_PROMPT_SISTEMA,
    ) || DEFAULT_DISCURSO_PROMPT_SISTEMA;
  const ejemplos =
    readStringValue(
      map,
      AJUSTE_CLAVES.DISCURSO_EJEMPLOS,
      DEFAULT_DISCURSO_EJEMPLOS,
    ) || DEFAULT_DISCURSO_EJEMPLOS;
  return { promptSistema, ejemplos };
}

export async function getDiscursoPromptConfig(
  workspaceId?: string | null,
): Promise<DiscursoPromptConfig> {
  const map = await getRawAjustesMap(workspaceId);
  return parseDiscursoPromptFromMap(map);
}

export function resolveSafeDefaultWorkspaceRole(
  raw: string | null | undefined,
): string {
  const normalized = raw?.trim() ?? "";
  return isSafeDefaultWorkspaceRole(normalized)
    ? normalized
    : DEFAULT_NUEVO_USUARIO_ROL_ESPACIO;
}

export async function getDefaultNewUserWorkspaceConfig(
  tx?: DbOrTx,
): Promise<AltaUsuariosConfig> {
  let map: Map<string, unknown>;
  if (tx) {
    const rows = await tx
      .select({
        clave: ajusteInstitucionalTable.clave,
        valor: ajusteInstitucionalTable.valor,
      })
      .from(ajusteInstitucionalTable)
      .where(
        and(
          isNull(ajusteInstitucionalTable.workspaceId),
          eq(ajusteInstitucionalTable.activo, true),
          inArray(ajusteInstitucionalTable.clave, [
            AJUSTE_CLAVES.USUARIOS_ESPACIO_POR_DEFECTO_ID,
            AJUSTE_CLAVES.USUARIOS_ROL_ESPACIO_POR_DEFECTO,
          ]),
        ),
      );
    map = new Map(rows.map((row) => [row.clave, row.valor]));
  } else {
    map = await getRawAjustesMap();
  }

  const rawWorkspaceId =
    readStringValue(map, AJUSTE_CLAVES.USUARIOS_ESPACIO_POR_DEFECTO_ID, "") ||
    null;
  const rolEspacioPorDefecto = resolveSafeDefaultWorkspaceRole(
    readStringValue(
      map,
      AJUSTE_CLAVES.USUARIOS_ROL_ESPACIO_POR_DEFECTO,
      DEFAULT_NUEVO_USUARIO_ROL_ESPACIO,
    ),
  );

  if (!rawWorkspaceId) {
    return { espacioPorDefectoId: null, rolEspacioPorDefecto };
  }

  const database = tx ?? db;
  const [ws] = await database
    .select({ id: workspaceTable.id })
    .from(workspaceTable)
    .where(
      and(
        eq(workspaceTable.id, rawWorkspaceId),
        isNull(workspaceTable.archivedAt),
      ),
    )
    .limit(1);

  return {
    espacioPorDefectoId: ws?.id ?? null,
    rolEspacioPorDefecto,
  };
}

async function upsertGlobalAjuste(
  tx: DbOrTx,
  input: {
    clave: string;
    tipo: AjusteTipo;
    valor: unknown;
    descripcion: string;
    orden: number;
    userId: string;
    activo?: boolean;
  },
) {
  const [existing] = await tx
    .select({ id: ajusteInstitucionalTable.id })
    .from(ajusteInstitucionalTable)
    .where(
      and(
        isNull(ajusteInstitucionalTable.workspaceId),
        eq(ajusteInstitucionalTable.clave, input.clave),
      ),
    )
    .limit(1);

  if (existing) {
    await tx
      .update(ajusteInstitucionalTable)
      .set({
        tipo: input.tipo,
        valor: input.valor,
        activo: input.activo ?? true,
        updatedBy: input.userId,
        updatedAt: new Date(),
      })
      .where(eq(ajusteInstitucionalTable.id, existing.id));
    return existing.id;
  }

  const [created] = await tx
    .insert(ajusteInstitucionalTable)
    .values({
      workspaceId: null,
      clave: input.clave,
      tipo: input.tipo,
      valor: input.valor,
      descripcion: input.descripcion,
      orden: input.orden,
      activo: input.activo ?? true,
      updatedBy: input.userId,
    })
    .returning({ id: ajusteInstitucionalTable.id });

  return created?.id ?? "";
}

export async function getAdminInstitucionPayload(): Promise<InstitucionAdminPayload> {
  const [allAjustes, roleRows, gradoRows, workspaceRows] = await Promise.all([
    db
      .select()
      .from(ajusteInstitucionalTable)
      .orderBy(
        asc(ajusteInstitucionalTable.orden),
        asc(ajusteInstitucionalTable.clave),
      ),
    db
      .select({
        name: instanceRoleTable.name,
        veConfidencial: instanceRoleTable.veConfidencial,
        apruebaOrdenes: instanceRoleTable.apruebaOrdenes,
        recibeEscalamiento: instanceRoleTable.recibeEscalamiento,
        restringidoAAsignadas: instanceRoleTable.restringidoAAsignadas,
      })
      .from(instanceRoleTable)
      .orderBy(asc(instanceRoleTable.name)),
    db
      .select()
      .from(gradoCatalogoTable)
      .orderBy(asc(gradoCatalogoTable.orden), asc(gradoCatalogoTable.nombre)),
    db
      .select({
        id: workspaceTable.id,
        name: workspaceTable.name,
        slug: workspaceTable.slug,
      })
      .from(workspaceTable)
      .where(isNull(workspaceTable.archivedAt))
      .orderBy(asc(workspaceTable.name)),
  ]);

  const activeMap = new Map<string, unknown>();
  for (const row of allAjustes) {
    if (!row.workspaceId && row.activo) {
      activeMap.set(row.clave, row.valor);
    }
  }

  const zonaHorariaInstitucion = resolveTimeZoneFromMap(activeMap);
  const schedule = parseDailyBriefScheduleFromMap(activeMap);
  const sigefanbSync = parseSigefanbSyncScheduleFromMap(activeMap);
  const discurso = parseDiscursoPromptFromMap(activeMap);
  const allLevels = parseEscalationLevelsValue(
    activeMap.get(AJUSTE_CLAVES.ESCALAMIENTO_NIVELES),
  );
  const storedDefaultWorkspaceId =
    readStringValue(
      activeMap,
      AJUSTE_CLAVES.USUARIOS_ESPACIO_POR_DEFECTO_ID,
      "",
    ) || null;
  const espaciosDisponibles: WorkspaceOptionItem[] = workspaceRows;
  const espacioPorDefectoId =
    storedDefaultWorkspaceId &&
    espaciosDisponibles.some((ws) => ws.id === storedDefaultWorkspaceId)
      ? storedDefaultWorkspaceId
      : null;
  const rolEspacioPorDefecto = resolveSafeDefaultWorkspaceRole(
    readStringValue(
      activeMap,
      AJUSTE_CLAVES.USUARIOS_ROL_ESPACIO_POR_DEFECTO,
      DEFAULT_NUEVO_USUARIO_ROL_ESPACIO,
    ),
  );

  const rolesDisponibles: RoleOptionItem[] = [
    {
      name: "admin",
      veConfidencial: true,
      apruebaOrdenes: true,
      recibeEscalamiento: false,
      restringidoAAsignadas: false,
    },
    ...roleRows.map((r) => ({
      name: r.name,
      veConfidencial: r.veConfidencial,
      apruebaOrdenes: r.apruebaOrdenes,
      recibeEscalamiento: r.recibeEscalamiento,
      restringidoAAsignadas: r.restringidoAAsignadas,
    })),
  ];

  return {
    identidad: {
      nombreInstitucion: readStringValue(
        activeMap,
        AJUSTE_CLAVES.INSTITUCION_NOMBRE,
        DEFAULT_NOMBRE_INSTITUCION,
      ),
      nombreApp:
        readStringValue(
          activeMap,
          AJUSTE_CLAVES.INSTITUCION_APP_NOMBRE,
          DEFAULT_APP_NOMBRE,
        ) || DEFAULT_APP_NOMBRE,
      marcaCorta:
        readStringValue(
          activeMap,
          AJUSTE_CLAVES.INSTITUCION_MARCA_CORTA,
          DEFAULT_MARCA_CORTA,
        ) || DEFAULT_MARCA_CORTA,
      subtitulo: readStringValue(
        activeMap,
        AJUSTE_CLAVES.INSTITUCION_SUBTITULO,
        DEFAULT_SUBTITULO,
      ),
      pie:
        readStringValue(
          activeMap,
          AJUSTE_CLAVES.INSTITUCION_PIE,
          DEFAULT_PIE,
        ) || DEFAULT_PIE,
      logoUrl: readStringValue(
        activeMap,
        AJUSTE_CLAVES.INSTITUCION_LOGO_URL,
        DEFAULT_LOGO_URL,
      ),
      logoObjectKey: readStringValue(
        activeMap,
        AJUSTE_CLAVES.INSTITUCION_LOGO_OBJECT_KEY,
        DEFAULT_LOGO_OBJECT_KEY,
      ),
      zonaHoraria: zonaHorariaInstitucion,
    },
    membrete: {
      linea1: readStringValue(
        activeMap,
        AJUSTE_CLAVES.MEMBRETE_LINEA1,
        DEFAULT_MEMBRETE_LINEA1,
      ),
      linea2: readStringValue(
        activeMap,
        AJUSTE_CLAVES.MEMBRETE_LINEA2,
        DEFAULT_MEMBRETE_LINEA2,
      ),
      linea3: readStringValue(
        activeMap,
        AJUSTE_CLAVES.MEMBRETE_LINEA3,
        DEFAULT_MEMBRETE_LINEA3,
      ),
      pie: readStringValue(
        activeMap,
        AJUSTE_CLAVES.MEMBRETE_PIE,
        DEFAULT_MEMBRETE_PIE,
      ),
    },
    escalamiento: {
      umbralAmarilloHoras: readNumberValue(
        activeMap,
        AJUSTE_CLAVES.ESCALAMIENTO_UMBRAL_AMARILLO_HORAS,
        DEFAULT_YELLOW_THRESHOLD_HOURS,
        1,
      ),
      niveles: allLevels,
    },
    parteDiario: schedule,
    sigefanbSync,
    discurso,
    altaUsuarios: {
      espacioPorDefectoId,
      rolEspacioPorDefecto,
    },
    espaciosDisponibles,
    ajustes: allAjustes.map((row) => ({
      id: row.id,
      workspaceId: row.workspaceId,
      clave: row.clave,
      tipo: row.tipo as AjusteTipo,
      valor: row.valor,
      descripcion: row.descripcion,
      orden: row.orden,
      activo: row.activo,
      updatedAt: row.updatedAt.toISOString(),
    })),
    rolesDisponibles,
    grados: gradoRows.map((g) => ({
      id: g.id,
      nombre: g.nombre,
      nombreNormalizado: g.nombreNormalizado,
      abreviatura: g.abreviatura,
      categoria: g.categoria,
      familia: g.familia,
      orden: g.orden,
      activo: g.activo,
    })),
  };
}

export type UpdateInstitucionStructuredInput = {
  identidad?: {
    nombreInstitucion?: string;
    nombreApp?: string;
    marcaCorta?: string;
    subtitulo?: string;
    pie?: string;
    logoUrl?: string;
    zonaHoraria?: string;
  };
  membrete?: {
    linea1?: string;
    linea2?: string;
    linea3?: string;
    pie?: string;
  };
  escalamiento?: {
    umbralAmarilloHoras?: number;
    niveles?: EscalationLevelConfig[];
  };
  parteDiario?: {
    activo?: boolean;
    hora?: string;
    zonaHoraria?: string;
  };
  sigefanbSync?: {
    activo?: boolean;
    hora?: string;
    zonaHoraria?: string;
  };
  discurso?: {
    promptSistema?: string;
    ejemplos?: string;
  };
  altaUsuarios?: {
    espacioPorDefectoId?: string | null;
    rolEspacioPorDefecto?: string;
  };
};

export async function updateAdminInstitucionStructured(
  input: UpdateInstitucionStructuredInput,
  userId: string,
  audit: AdminAuditRequest,
): Promise<InstitucionAdminPayload> {
  if (input.identidad?.zonaHoraria !== undefined) {
    if (!isValidTimeZone(input.identidad.zonaHoraria.trim())) {
      throw new HTTPException(400, {
        message:
          "La zona horaria institucional IANA especificada no es válida.",
      });
    }
  }
  if (input.parteDiario?.hora !== undefined) {
    if (!isValidHoraHHmm(input.parteDiario.hora)) {
      throw new HTTPException(400, {
        message: "La hora del parte diario debe tener formato HH:mm (24h).",
      });
    }
  }
  if (input.parteDiario?.zonaHoraria !== undefined) {
    if (!isValidTimeZone(input.parteDiario.zonaHoraria)) {
      throw new HTTPException(400, {
        message: "La zona horaria IANA especificada no es válida.",
      });
    }
  }
  if (input.sigefanbSync?.hora !== undefined) {
    if (!isValidHoraHHmm(input.sigefanbSync.hora)) {
      throw new HTTPException(400, {
        message:
          "La hora de sincronización SIGEFANB debe tener formato HH:mm (24h).",
      });
    }
  }
  if (input.sigefanbSync?.zonaHoraria !== undefined) {
    if (!isValidTimeZone(input.sigefanbSync.zonaHoraria.trim())) {
      throw new HTTPException(400, {
        message:
          "La zona horaria IANA de sincronización SIGEFANB no es válida.",
      });
    }
  }
  if (input.altaUsuarios?.espacioPorDefectoId) {
    const cleanWsId = input.altaUsuarios.espacioPorDefectoId.trim();
    if (cleanWsId) {
      const [ws] = await db
        .select({ id: workspaceTable.id })
        .from(workspaceTable)
        .where(
          and(
            eq(workspaceTable.id, cleanWsId),
            isNull(workspaceTable.archivedAt),
          ),
        )
        .limit(1);
      if (!ws) {
        throw new HTTPException(400, {
          message:
            "El espacio de trabajo por defecto seleccionado no existe o está archivado.",
        });
      }
    }
  }
  if (input.altaUsuarios?.rolEspacioPorDefecto !== undefined) {
    const rol = input.altaUsuarios.rolEspacioPorDefecto.trim();
    if (!isSafeDefaultWorkspaceRole(rol)) {
      throw new HTTPException(400, {
        message:
          "El rol por defecto para usuarios nuevos no puede ser administrador, propietario ni cargo directivo.",
      });
    }
  }

  await db.transaction(async (tx) => {
    if (input.identidad) {
      if (input.identidad.nombreInstitucion !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.INSTITUCION_NOMBRE,
          tipo: "texto",
          valor: input.identidad.nombreInstitucion.trim(),
          descripcion: "Nombre oficial de la institución",
          orden: 10,
          userId,
        });
      }
      if (input.identidad.nombreApp !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.INSTITUCION_APP_NOMBRE,
          tipo: "texto",
          valor: input.identidad.nombreApp.trim() || DEFAULT_APP_NOMBRE,
          descripcion: "Nombre principal de la aplicación",
          orden: 20,
          userId,
        });
      }
      if (input.identidad.marcaCorta !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.INSTITUCION_MARCA_CORTA,
          tipo: "texto",
          valor: input.identidad.marcaCorta.trim() || DEFAULT_MARCA_CORTA,
          descripcion: "Etiqueta corta del sistema o plataforma",
          orden: 30,
          userId,
        });
      }
      if (input.identidad.subtitulo !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.INSTITUCION_SUBTITULO,
          tipo: "texto",
          valor: input.identidad.subtitulo.trim(),
          descripcion: "Subtítulo mostrado en el panel de acceso",
          orden: 40,
          userId,
        });
      }
      if (input.identidad.pie !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.INSTITUCION_PIE,
          tipo: "texto",
          valor: input.identidad.pie.trim() || DEFAULT_PIE,
          descripcion: "Pie de página en la pantalla de acceso",
          orden: 50,
          userId,
        });
      }
      if (input.identidad.logoUrl !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.INSTITUCION_LOGO_URL,
          tipo: "imagen",
          valor: input.identidad.logoUrl.trim(),
          descripcion: "URL o ruta pública del escudo o logo institucional",
          orden: 60,
          userId,
        });
      }
      if (input.identidad.zonaHoraria !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.INSTITUCION_ZONA_HORARIA,
          tipo: "texto",
          valor: input.identidad.zonaHoraria.trim(),
          descripcion: "Zona horaria IANA por defecto de la instancia",
          orden: 68,
          userId,
        });
      }
    }

    if (input.membrete) {
      if (input.membrete.linea1 !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.MEMBRETE_LINEA1,
          tipo: "texto",
          valor: input.membrete.linea1.trim(),
          descripcion: "Primera línea del membrete en actas PDF",
          orden: 70,
          userId,
        });
      }
      if (input.membrete.linea2 !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.MEMBRETE_LINEA2,
          tipo: "texto",
          valor: input.membrete.linea2.trim(),
          descripcion: "Segunda línea del membrete en actas PDF",
          orden: 80,
          userId,
        });
      }
      if (input.membrete.linea3 !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.MEMBRETE_LINEA3,
          tipo: "texto",
          valor: input.membrete.linea3.trim(),
          descripcion: "Tercera línea del membrete en actas PDF",
          orden: 90,
          userId,
        });
      }
      if (input.membrete.pie !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.MEMBRETE_PIE,
          tipo: "texto",
          valor: input.membrete.pie.trim(),
          descripcion: "Texto del pie de página en actas PDF",
          orden: 100,
          userId,
        });
      }
    }

    if (input.escalamiento) {
      if (input.escalamiento.umbralAmarilloHoras !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.ESCALAMIENTO_UMBRAL_AMARILLO_HORAS,
          tipo: "numero",
          valor: Math.max(
            1,
            Math.floor(input.escalamiento.umbralAmarilloHoras),
          ),
          descripcion:
            "Horas previas al vencimiento para semáforo amarillo en órdenes",
          orden: 110,
          userId,
        });
      }
      if (input.escalamiento.niveles !== undefined) {
        const sanitizedLevels = parseEscalationLevelsValue(
          input.escalamiento.niveles,
        );
        const claves = new Set<string>();
        for (const lvl of sanitizedLevels) {
          if (claves.has(lvl.clave)) {
            throw new HTTPException(400, {
              message: `Clave de nivel de escalamiento duplicada: ${lvl.clave}`,
            });
          }
          claves.add(lvl.clave);
        }
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.ESCALAMIENTO_NIVELES,
          tipo: "json",
          valor: sanitizedLevels,
          descripcion:
            "Niveles ordenados de escalamiento tras vencimiento de órdenes",
          orden: 120,
          userId,
        });
      }
    }

    if (input.parteDiario) {
      if (input.parteDiario.activo !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.PARTE_DIARIO_ACTIVO,
          tipo: "booleano",
          valor: Boolean(input.parteDiario.activo),
          descripcion: "Habilita el envío automático del parte diario",
          orden: 130,
          userId,
        });
      }
      if (input.parteDiario.hora !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.PARTE_DIARIO_HORA,
          tipo: "texto",
          valor: input.parteDiario.hora.trim(),
          descripcion: "Hora programada (HH:mm) del parte diario",
          orden: 140,
          userId,
        });
      }
      if (input.parteDiario.zonaHoraria !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.PARTE_DIARIO_ZONA_HORARIA,
          tipo: "texto",
          valor: input.parteDiario.zonaHoraria.trim(),
          descripcion: "Zona horaria IANA para parte diario y cortes del día",
          orden: 150,
          userId,
        });
      }
    }

    if (input.sigefanbSync) {
      if (input.sigefanbSync.activo !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.SIGEFANB_SYNC_ACTIVO,
          tipo: "booleano",
          valor: Boolean(input.sigefanbSync.activo),
          descripcion:
            "Habilita la sincronización nocturna automática con SIGEFANB",
          orden: 160,
          userId,
        });
      }
      if (input.sigefanbSync.hora !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.SIGEFANB_SYNC_HORA,
          tipo: "texto",
          valor: input.sigefanbSync.hora.trim(),
          descripcion:
            "Hora programada (HH:mm) de la sincronización nocturna SIGEFANB",
          orden: 170,
          userId,
        });
      }
      if (input.sigefanbSync.zonaHoraria !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.SIGEFANB_SYNC_ZONA_HORARIA,
          tipo: "texto",
          valor: input.sigefanbSync.zonaHoraria.trim(),
          descripcion:
            "Zona horaria IANA para la sincronización nocturna SIGEFANB",
          orden: 180,
          userId,
        });
      }
    }

    if (input.discurso) {
      if (input.discurso.promptSistema !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.DISCURSO_PROMPT_SISTEMA,
          tipo: "texto",
          valor: input.discurso.promptSistema.trim(),
          descripcion:
            "Prompt de sistema para extracción de órdenes desde discursos/minutas",
          orden: 190,
          userId,
        });
      }
      if (input.discurso.ejemplos !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.DISCURSO_EJEMPLOS,
          tipo: "texto",
          valor: input.discurso.ejemplos.trim(),
          descripcion:
            "Ejemplos few-shot para extracción de órdenes desde discursos/minutas",
          orden: 200,
          userId,
        });
      }
    }

    if (input.altaUsuarios) {
      if (input.altaUsuarios.espacioPorDefectoId !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.USUARIOS_ESPACIO_POR_DEFECTO_ID,
          tipo: "texto",
          valor: input.altaUsuarios.espacioPorDefectoId?.trim() || "",
          descripcion:
            "ID del espacio de trabajo preseleccionado por defecto al crear usuarios",
          orden: 210,
          userId,
        });
      }
      if (input.altaUsuarios.rolEspacioPorDefecto !== undefined) {
        await upsertGlobalAjuste(tx, {
          clave: AJUSTE_CLAVES.USUARIOS_ROL_ESPACIO_POR_DEFECTO,
          tipo: "texto",
          valor: input.altaUsuarios.rolEspacioPorDefecto.trim(),
          descripcion:
            "Rol de miembro asignado por defecto en el espacio de trabajo para usuarios nuevos",
          orden: 220,
          userId,
        });
      }
    }

    await recordAdminAction(
      {
        ...audit,
        action: "instance.settings_updated",
        targetType: "instance",
        targetId: "institucion",
        targetLabel: "Configuración institucional",
        metadata: { sections: Object.keys(input) },
      },
      tx,
    );
  });

  invalidateInstitutionalSettings();
  return getAdminInstitucionPayload();
}

export async function uploadInstitutionLogo(
  file: File,
  userId: string,
  audit: AdminAuditRequest,
): Promise<{ logoUrl: string }> {
  const map = await getRawAjustesMap();
  const previousKey = readStringValue(
    map,
    AJUSTE_CLAVES.INSTITUCION_LOGO_OBJECT_KEY,
    "",
  );

  const uploaded = await uploadLogoToS3(file);

  await db.transaction(async (tx) => {
    await upsertGlobalAjuste(tx, {
      clave: AJUSTE_CLAVES.INSTITUCION_LOGO_OBJECT_KEY,
      tipo: "texto",
      valor: uploaded.objectKey,
      descripcion:
        "Clave del objeto en almacenamiento S3 para el logo institucional",
      orden: 65,
      userId,
    });
    await upsertGlobalAjuste(tx, {
      clave: AJUSTE_CLAVES.INSTITUCION_LOGO_URL,
      tipo: "imagen",
      valor: uploaded.publicUrl,
      descripcion: "URL o ruta pública del escudo o logo institucional",
      orden: 60,
      userId,
    });

    await recordAdminAction(
      {
        ...audit,
        action: "instance.settings_updated",
        targetType: "instance",
        targetId: "institucion.logo",
        targetLabel: "Logo institucional",
        metadata: { mimeType: uploaded.mimeType, size: uploaded.size },
      },
      tx,
    );
  });

  if (previousKey && previousKey !== uploaded.objectKey) {
    await removeLogoFromS3(previousKey);
  }

  invalidateInstitutionalSettings();
  return { logoUrl: uploaded.publicUrl };
}

export async function deleteInstitutionLogo(
  userId: string,
  audit: AdminAuditRequest,
): Promise<{ logoUrl: string }> {
  const map = await getRawAjustesMap();
  const previousKey = readStringValue(
    map,
    AJUSTE_CLAVES.INSTITUCION_LOGO_OBJECT_KEY,
    "",
  );

  await db.transaction(async (tx) => {
    await upsertGlobalAjuste(tx, {
      clave: AJUSTE_CLAVES.INSTITUCION_LOGO_OBJECT_KEY,
      tipo: "texto",
      valor: "",
      descripcion:
        "Clave del objeto en almacenamiento S3 para el logo institucional",
      orden: 65,
      userId,
    });
    await upsertGlobalAjuste(tx, {
      clave: AJUSTE_CLAVES.INSTITUCION_LOGO_URL,
      tipo: "imagen",
      valor: "",
      descripcion: "URL o ruta pública del escudo o logo institucional",
      orden: 60,
      userId,
    });

    await recordAdminAction(
      {
        ...audit,
        action: "instance.settings_updated",
        targetType: "instance",
        targetId: "institucion.logo",
        targetLabel: "Logo institucional eliminado",
      },
      tx,
    );
  });

  if (previousKey) {
    await removeLogoFromS3(previousKey);
  }

  invalidateInstitutionalSettings();
  return { logoUrl: "" };
}

export async function getInstitutionLogoBytes(): Promise<{
  bytes: Uint8Array;
  contentType: string;
  etag?: string;
} | null> {
  const map = await getRawAjustesMap();
  const objectKey = readStringValue(
    map,
    AJUSTE_CLAVES.INSTITUCION_LOGO_OBJECT_KEY,
    "",
  );
  if (!objectKey) return null;
  return streamLogoFromS3(objectKey);
}

export async function createAjusteInstitucional(
  input: {
    workspaceId?: string | null;
    clave: string;
    tipo: AjusteTipo;
    valor: unknown;
    descripcion?: string | null;
    orden?: number;
    activo?: boolean;
  },
  userId: string,
  audit: AdminAuditRequest,
): Promise<AjusteInstitucionalItem> {
  const clave = input.clave.trim();
  const wsId = input.workspaceId?.trim() || null;

  const [existing] = await db
    .select({ id: ajusteInstitucionalTable.id })
    .from(ajusteInstitucionalTable)
    .where(
      and(
        eq(ajusteInstitucionalTable.clave, clave),
        wsId
          ? eq(ajusteInstitucionalTable.workspaceId, wsId)
          : isNull(ajusteInstitucionalTable.workspaceId),
      ),
    )
    .limit(1);

  if (existing) {
    throw new HTTPException(409, {
      message: `Ya existe un ajuste con la clave '${clave}'.`,
    });
  }

  const [created] = await db
    .insert(ajusteInstitucionalTable)
    .values({
      workspaceId: wsId,
      clave,
      tipo: input.tipo,
      valor: input.valor,
      descripcion: input.descripcion?.trim() || null,
      orden: input.orden ?? 100,
      activo: input.activo ?? true,
      updatedBy: userId,
    })
    .returning();

  if (!created) {
    throw new HTTPException(500, { message: "No se pudo crear el ajuste." });
  }

  await recordAdminAction({
    ...audit,
    action: "instance.settings_updated",
    targetType: "instance",
    targetId: created.id,
    targetLabel: created.clave,
  });

  invalidateInstitutionalSettings();

  return {
    id: created.id,
    workspaceId: created.workspaceId,
    clave: created.clave,
    tipo: created.tipo as AjusteTipo,
    valor: created.valor,
    descripcion: created.descripcion,
    orden: created.orden,
    activo: created.activo,
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateAjusteInstitucional(
  id: string,
  input: {
    tipo?: AjusteTipo;
    valor?: unknown;
    descripcion?: string | null;
    orden?: number;
    activo?: boolean;
  },
  userId: string,
  audit: AdminAuditRequest,
): Promise<AjusteInstitucionalItem> {
  const [existing] = await db
    .select()
    .from(ajusteInstitucionalTable)
    .where(eq(ajusteInstitucionalTable.id, id))
    .limit(1);

  if (!existing) {
    throw new HTTPException(404, { message: "Ajuste no encontrado." });
  }

  const [updated] = await db
    .update(ajusteInstitucionalTable)
    .set({
      ...(input.tipo !== undefined ? { tipo: input.tipo } : {}),
      ...(input.valor !== undefined ? { valor: input.valor } : {}),
      ...(input.descripcion !== undefined
        ? { descripcion: input.descripcion?.trim() || null }
        : {}),
      ...(input.orden !== undefined ? { orden: input.orden } : {}),
      ...(input.activo !== undefined ? { activo: input.activo } : {}),
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(eq(ajusteInstitucionalTable.id, id))
    .returning();

  if (!updated) {
    throw new HTTPException(404, { message: "Ajuste no encontrado." });
  }

  await recordAdminAction({
    ...audit,
    action: "instance.settings_updated",
    targetType: "instance",
    targetId: updated.id,
    targetLabel: updated.clave,
  });

  invalidateInstitutionalSettings();

  return {
    id: updated.id,
    workspaceId: updated.workspaceId,
    clave: updated.clave,
    tipo: updated.tipo as AjusteTipo,
    valor: updated.valor,
    descripcion: updated.descripcion,
    orden: updated.orden,
    activo: updated.activo,
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteAjusteInstitucional(
  id: string,
  audit: AdminAuditRequest,
): Promise<{ id: string }> {
  const [existing] = await db
    .select()
    .from(ajusteInstitucionalTable)
    .where(eq(ajusteInstitucionalTable.id, id))
    .limit(1);

  if (!existing) {
    throw new HTTPException(404, { message: "Ajuste no encontrado." });
  }

  await db
    .delete(ajusteInstitucionalTable)
    .where(eq(ajusteInstitucionalTable.id, id));

  await recordAdminAction({
    ...audit,
    action: "instance.settings_updated",
    targetType: "instance",
    targetId: id,
    targetLabel: `Eliminado ajuste ${existing.clave}`,
  });

  invalidateInstitutionalSettings();
  return { id };
}

export async function listGradosCatalogo(): Promise<GradoCatalogoItem[]> {
  const rows = await db
    .select()
    .from(gradoCatalogoTable)
    .orderBy(asc(gradoCatalogoTable.orden), asc(gradoCatalogoTable.nombre));

  return rows.map((g) => ({
    id: g.id,
    nombre: g.nombre,
    nombreNormalizado: g.nombreNormalizado,
    abreviatura: g.abreviatura,
    categoria: g.categoria,
    familia: g.familia,
    orden: g.orden,
    activo: g.activo,
  }));
}

export async function createGradoCatalogo(input: {
  nombre: string;
  abreviatura: string;
  categoria?: string | null;
  familia?: string | null;
  orden?: number;
  activo?: boolean;
}): Promise<GradoCatalogoItem> {
  const nombre = input.nombre.trim();
  const nombreNormalizado = normalizeRankText(nombre);
  const abreviatura = input.abreviatura.trim();

  if (!nombre || !nombreNormalizado || !abreviatura) {
    throw new HTTPException(400, {
      message: "Nombre y abreviatura son obligatorios.",
    });
  }

  const [existing] = await db
    .select({ id: gradoCatalogoTable.id })
    .from(gradoCatalogoTable)
    .where(
      or(
        eq(gradoCatalogoTable.nombreNormalizado, nombreNormalizado),
        eq(gradoCatalogoTable.nombre, nombre),
      ),
    )
    .limit(1);

  if (existing) {
    throw new HTTPException(409, {
      message: `Ya existe el grado '${nombre}' en el catálogo.`,
    });
  }

  const [created] = await db
    .insert(gradoCatalogoTable)
    .values({
      nombre,
      nombreNormalizado,
      abreviatura,
      categoria: input.categoria?.trim() || null,
      familia: input.familia?.trim() || null,
      orden: input.orden ?? 100,
      activo: input.activo ?? true,
    })
    .returning();

  if (!created) {
    throw new HTTPException(500, { message: "No se pudo crear el grado." });
  }

  invalidateGradoCatalogoCache();
  await refreshGradoCatalogoCache();

  return {
    id: created.id,
    nombre: created.nombre,
    nombreNormalizado: created.nombreNormalizado,
    abreviatura: created.abreviatura,
    categoria: created.categoria,
    familia: created.familia,
    orden: created.orden,
    activo: created.activo,
  };
}

export async function updateGradoCatalogo(
  id: string,
  input: {
    nombre?: string;
    abreviatura?: string;
    categoria?: string | null;
    familia?: string | null;
    orden?: number;
    activo?: boolean;
  },
): Promise<GradoCatalogoItem> {
  const [existing] = await db
    .select()
    .from(gradoCatalogoTable)
    .where(eq(gradoCatalogoTable.id, id))
    .limit(1);

  if (!existing) {
    throw new HTTPException(404, { message: "Grado no encontrado." });
  }

  const nextNombre =
    input.nombre !== undefined ? input.nombre.trim() : existing.nombre;
  const nextNorm = normalizeRankText(nextNombre);

  const [updated] = await db
    .update(gradoCatalogoTable)
    .set({
      nombre: nextNombre,
      nombreNormalizado: nextNorm,
      ...(input.abreviatura !== undefined
        ? { abreviatura: input.abreviatura.trim() }
        : {}),
      ...(input.categoria !== undefined
        ? { categoria: input.categoria?.trim() || null }
        : {}),
      ...(input.familia !== undefined
        ? { familia: input.familia?.trim() || null }
        : {}),
      ...(input.orden !== undefined ? { orden: input.orden } : {}),
      ...(input.activo !== undefined ? { activo: input.activo } : {}),
      updatedAt: new Date(),
    })
    .where(eq(gradoCatalogoTable.id, id))
    .returning();

  if (!updated) {
    throw new HTTPException(404, { message: "Grado no encontrado." });
  }

  invalidateGradoCatalogoCache();
  await refreshGradoCatalogoCache();

  return {
    id: updated.id,
    nombre: updated.nombre,
    nombreNormalizado: updated.nombreNormalizado,
    abreviatura: updated.abreviatura,
    categoria: updated.categoria,
    familia: updated.familia,
    orden: updated.orden,
    activo: updated.activo,
  };
}

export async function deleteGradoCatalogo(id: string): Promise<{ id: string }> {
  const [existing] = await db
    .select({ id: gradoCatalogoTable.id })
    .from(gradoCatalogoTable)
    .where(eq(gradoCatalogoTable.id, id))
    .limit(1);

  if (!existing) {
    throw new HTTPException(404, { message: "Grado no encontrado." });
  }

  await db.delete(gradoCatalogoTable).where(eq(gradoCatalogoTable.id, id));
  invalidateGradoCatalogoCache();
  await refreshGradoCatalogoCache();
  return { id };
}
