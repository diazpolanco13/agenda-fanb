export type AjusteTipo = "texto" | "numero" | "booleano" | "json" | "imagen";

export type EscalationLevelConfig = {
  id: string;
  clave: string;
  nombre: string;
  horasTrasVencimiento: number;
  rolesDestinatarios: string[];
  orden: number;
  activo: boolean;
};

export type PublicGradoCatalogoItem = {
  nombre: string;
  nombreNormalizado: string;
  abreviatura: string;
};

export type PublicInstitucionConfig = {
  nombreInstitucion: string;
  nombreApp: string;
  marcaCorta: string;
  subtitulo: string;
  pie: string;
  logoUrl: string;
  zonaHoraria: string;
  parteDiarioHora: string;
  parteDiarioZonaHoraria: string;
  parteDiarioActivo: boolean;
  altoContrastePorDefecto: boolean;
  grados?: PublicGradoCatalogoItem[];
};

export type ActaMembreteConfig = {
  linea1: string;
  linea2: string;
  linea3: string;
  pie: string;
  nombreInstitucion: string;
  nombreApp: string;
  logoUrl: string;
  logoObjectKey: string;
};

export type DailyBriefScheduleConfig = {
  activo: boolean;
  hora: string;
  zonaHoraria: string;
};

export type SigefanbSyncScheduleConfig = {
  activo: boolean;
  hora: string;
  zonaHoraria: string;
};

export type DiscursoPromptConfig = {
  promptSistema: string;
  ejemplos: string;
};

export type AjusteInstitucionalItem = {
  id: string;
  workspaceId: string | null;
  clave: string;
  tipo: AjusteTipo;
  valor: unknown;
  descripcion: string | null;
  orden: number;
  activo: boolean;
  updatedAt: string;
};

export type GradoCatalogoItem = {
  id: string;
  nombre: string;
  nombreNormalizado: string;
  abreviatura: string;
  categoria: string | null;
  familia: string | null;
  orden: number;
  activo: boolean;
};

export type RoleOptionItem = {
  name: string;
  veConfidencial: boolean;
  apruebaOrdenes: boolean;
  recibeEscalamiento: boolean;
  restringidoAAsignadas: boolean;
};

export type WorkspaceOptionItem = {
  id: string;
  name: string;
  slug: string;
};

export type AltaUsuariosConfig = {
  espacioPorDefectoId: string | null;
  rolEspacioPorDefecto: string;
};

export type InstitucionAdminPayload = {
  identidad: {
    nombreInstitucion: string;
    nombreApp: string;
    marcaCorta: string;
    subtitulo: string;
    pie: string;
    logoUrl: string;
    logoObjectKey: string;
    zonaHoraria: string;
  };
  membrete: {
    linea1: string;
    linea2: string;
    linea3: string;
    pie: string;
  };
  escalamiento: {
    umbralAmarilloHoras: number;
    niveles: EscalationLevelConfig[];
  };
  parteDiario: DailyBriefScheduleConfig;
  sigefanbSync: SigefanbSyncScheduleConfig;
  discurso: DiscursoPromptConfig;
  altaUsuarios: AltaUsuariosConfig;
  espaciosDisponibles: WorkspaceOptionItem[];
  ajustes: AjusteInstitucionalItem[];
  rolesDisponibles: RoleOptionItem[];
  grados: GradoCatalogoItem[];
};

export const DEFAULT_APP_NOMBRE = "Agenda";
export const DEFAULT_MARCA_CORTA = "Agenda";
export const DEFAULT_NOMBRE_INSTITUCION = "";
export const DEFAULT_SUBTITULO = "";
export const DEFAULT_PIE = "Uso oficial";
export const DEFAULT_LOGO_URL = "";
export const DEFAULT_LOGO_OBJECT_KEY = "";
export const DEFAULT_INSTITUCION_TZ = "UTC";

export const DEFAULT_MEMBRETE_LINEA1 = "";
export const DEFAULT_MEMBRETE_LINEA2 = "Agenda";
export const DEFAULT_MEMBRETE_LINEA3 = "ACTA DE ACUERDOS Y ÓRDENES";
export const DEFAULT_MEMBRETE_PIE = "Uso oficial · Agenda";

export const DEFAULT_YELLOW_THRESHOLD_HOURS = 48;
export const DEFAULT_ESCALATION_LEVELS: EscalationLevelConfig[] = [];

export const DEFAULT_DAILY_BRIEF_ACTIVO = true;
export const DEFAULT_DAILY_BRIEF_HORA = "07:00";
export const DEFAULT_DAILY_BRIEF_TZ = "UTC";

export const DEFAULT_SIGEFANB_SYNC_ACTIVO = true;
export const DEFAULT_SIGEFANB_SYNC_HORA = "02:30";
export const DEFAULT_SIGEFANB_SYNC_TZ = "UTC";

export const DEFAULT_NUEVO_USUARIO_ROL_ESPACIO = "member";
export const SAFE_DEFAULT_WORKSPACE_ROLES = [
  "member",
  "viewer",
  "responsable",
  "consulta",
  "secretaria",
] as const;

export type SafeDefaultWorkspaceRole =
  (typeof SAFE_DEFAULT_WORKSPACE_ROLES)[number];

export function isSafeDefaultWorkspaceRole(
  role: string,
): role is SafeDefaultWorkspaceRole {
  return (SAFE_DEFAULT_WORKSPACE_ROLES as readonly string[]).includes(role);
}

export const DEFAULT_DISCURSO_PROMPT_SISTEMA = `Eres un asistente institucional encargado de analizar transcripciones de discursos, reuniones y minutas.
Tu tarea es extraer TODAS las órdenes, instrucciones, asignaciones o compromisos concretos presentes en el texto.

Reglas estrictas:
1. Devuelve únicamente JSON válido que cumpla el esquema solicitado.
2. No inventes nombres, identificadores, cargos ni dependencias que no figuren explícitamente en el texto.
3. Si el texto menciona un cargo/grado o una unidad/componente reconocido en los catálogos disponibles, normalízalo en los campos correspondientes; si no se menciona, devuelve null.
4. En "titulo", redacta una acción breve y clara (máx. 100 caracteres).
5. En "plazo_texto", copia literalmente la expresión de fecha o plazo del texto (ej. "de inmediato", "para el viernes", "en 15 días", "antes de fin de mes") o null si no se indica plazo.
6. En "cita_textual", copia el fragmento exacto del texto original que respalda la orden.`;

export const DEFAULT_DISCURSO_EJEMPLOS = `Ejemplo 1:
Texto: "Se solicita a la Dirección de Planificación remitir el informe trimestral actualizado antes del viernes."
Salida: {"ordenes":[{"titulo":"Remitir informe trimestral actualizado","descripcion":"Preparar y remitir el informe trimestral actualizado según lo solicitado.","responsable_mencionado":"Dirección de Planificación","grado":null,"componente":null,"nombre":null,"apellido":null,"plazo_texto":"antes del viernes","prioridad":"high","cita_textual":"Se solicita a la Dirección de Planificación remitir el informe trimestral actualizado antes del viernes.","confianza":0.92}]}

Ejemplo 2:
Texto: "Encargo al coordinador de operaciones verificar de inmediato el cronograma de mantenimiento preventivo."
Salida: {"ordenes":[{"titulo":"Verificar cronograma de mantenimiento preventivo","descripcion":"Revisar y confirmar el cumplimiento del cronograma de mantenimiento preventivo.","responsable_mencionado":"Coordinador de operaciones","grado":null,"componente":null,"nombre":null,"apellido":null,"plazo_texto":"de inmediato","prioridad":"urgent","cita_textual":"Encargo al coordinador de operaciones verificar de inmediato el cronograma de mantenimiento preventivo.","confianza":0.9}]}`;

export const AJUSTE_CLAVES = {
  INSTITUCION_NOMBRE: "institucion.nombre",
  INSTITUCION_APP_NOMBRE: "institucion.app_nombre",
  INSTITUCION_MARCA_CORTA: "institucion.marca_corta",
  INSTITUCION_SUBTITULO: "institucion.subtitulo",
  INSTITUCION_PIE: "institucion.pie",
  INSTITUCION_LOGO_URL: "institucion.logo_url",
  INSTITUCION_LOGO_OBJECT_KEY: "institucion.logo_object_key",
  INSTITUCION_ZONA_HORARIA: "institucion.zona_horaria",
  MEMBRETE_LINEA1: "institucion.membrete_linea1",
  MEMBRETE_LINEA2: "institucion.membrete_linea2",
  MEMBRETE_LINEA3: "institucion.membrete_linea3",
  MEMBRETE_PIE: "institucion.membrete_pie",
  ESCALAMIENTO_UMBRAL_AMARILLO_HORAS: "escalamiento.umbral_amarillo_horas",
  ESCALAMIENTO_NIVELES: "escalamiento.niveles",
  PARTE_DIARIO_ACTIVO: "parte_diario.activo",
  PARTE_DIARIO_HORA: "parte_diario.hora",
  PARTE_DIARIO_ZONA_HORARIA: "parte_diario.zona_horaria",
  SIGEFANB_SYNC_ACTIVO: "sigefanb_sync.activo",
  SIGEFANB_SYNC_HORA: "sigefanb_sync.hora",
  SIGEFANB_SYNC_ZONA_HORARIA: "sigefanb_sync.zona_horaria",
  DISCURSO_PROMPT_SISTEMA: "discurso.prompt_sistema",
  DISCURSO_EJEMPLOS: "discurso.ejemplos",
  USUARIOS_ESPACIO_POR_DEFECTO_ID: "usuarios.espacio_por_defecto_id",
  USUARIOS_ROL_ESPACIO_POR_DEFECTO: "usuarios.rol_espacio_por_defecto",
  ACCESIBILIDAD_ALTO_CONTRASTE_POR_DEFECTO:
    "accesibilidad.alto_contraste_por_defecto",
} as const;

export const DEFAULT_PUBLIC_INSTITUCION: PublicInstitucionConfig = {
  nombreInstitucion: DEFAULT_NOMBRE_INSTITUCION,
  nombreApp: DEFAULT_APP_NOMBRE,
  marcaCorta: DEFAULT_MARCA_CORTA,
  subtitulo: DEFAULT_SUBTITULO,
  pie: DEFAULT_PIE,
  logoUrl: DEFAULT_LOGO_URL,
  zonaHoraria: DEFAULT_INSTITUCION_TZ,
  parteDiarioHora: DEFAULT_DAILY_BRIEF_HORA,
  parteDiarioZonaHoraria: DEFAULT_DAILY_BRIEF_TZ,
  parteDiarioActivo: DEFAULT_DAILY_BRIEF_ACTIVO,
  altoContrastePorDefecto: false,
  grados: [],
};

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isValidHoraHHmm(hora: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(hora.trim());
}
