import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { adminAuditRequest } from "../admin/audit/admin-audit-request";
import { recordAdminAction } from "../admin/audit/record-admin-action";
import { getUserAccess, holdsAll } from "../admin/roles/get-instance-access";
import db from "../database";
import { militarPerfilTable, personaSigefanbTable } from "../database/schema";
import { ApiError } from "../errors/api-error";
import {
  apiRouter,
  createRoute,
  errorResponse,
  jsonResponse,
  pagingNumber,
  z,
} from "../openapi";
import { hasWorkspacePermission } from "../utils/require-workspace-permission";
import { requireUserSession } from "../utils/require-user-session";
import { workspacePermissionGrants } from "../utils/workspace-permission-grants";
import {
  buildOpaqueFotoEtag,
  maskQueryForAudit,
  verifyFotoToken,
} from "./foto-token";
import { obtenerFotoSigefanb } from "./fotos";
import { maskCedula, normalizeCedulaInput } from "./military-assets";
import { buscarPersonal, obtenerPersonalPorCedula } from "./personal-query";
import {
  enrichSigefanbItemsWithAgenda,
  invitarPersonaSigefanb,
  sanitizePersonalItemForResponse,
  updatePersonaSigefanbContacto,
  upsertPersonaSigefanb,
} from "./personas";
import { SigefanbUnavailableError } from "./pools";
import { provisionarResponsable } from "./provisionar-responsable";
import {
  enforceSigefanbPhotoRateLimit,
  enforceSigefanbRateLimit,
} from "./rate-limit";
import { buscarPersonalInteligente } from "./smart-search";

const componenteSchema = z.enum(["EJB", "ARB", "AMB", "GNB", "MIL"]);

const sigefanbPersonalItemSchema = z
  .object({
    cedula: z.string(),
    cedulaEnmascarada: z.string().optional(),
    personaToken: z.string().optional(),
    nacionalidad: z.enum(["V", "E"]),
    nombreCompleto: z.string(),
    nombres: z.string().nullable().optional(),
    apellidos: z.string().nullable().optional(),
    grado: z.string(),
    categoria: z.string().nullable().optional(),
    componente: componenteSchema.nullable(),
    unidad: z.string().nullable(),
    cargo: z.string().nullable().optional(),
    sexo: z.string().nullable(),
    insignia: z.string().nullable(),
    fotoUrl: z.string(),
    origenBd: z.string().nullable().optional(),
    agendaUserId: z.string().nullable().optional(),
    agendaPersonaId: z.string().nullable().optional(),
    tieneCuentaAgenda: z.boolean().optional(),
    cuentaInactiva: z.boolean().optional(),
    telefono: z.string().nullable().optional(),
    correo: z.string().nullable().optional(),
  })
  .openapi("SigefanbPersonalItem");

const personaSigefanbSchema = z
  .object({
    id: z.string(),
    cedula: z.string(),
    cedulaEnmascarada: z.string().optional(),
    nacionalidad: z.string(),
    nombreCompleto: z.string(),
    nombres: z.string().nullable().optional(),
    apellidos: z.string().nullable().optional(),
    grado: z.string().nullable(),
    categoria: z.string().nullable(),
    componente: z.string().nullable(),
    unidad: z.string().nullable(),
    cargo: z.string().nullable(),
    sexo: z.string().nullable(),
    fotoUrl: z.string().nullable(),
    insignia: z.string().nullable(),
    telefono: z.string().nullable(),
    correo: z.string().nullable(),
    origenBd: z.string().nullable(),
    userId: z.string().nullable(),
    sincronizadoEn: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("PersonaSigefanb");

const upsertPersonaResponseSchema = z
  .object({
    tipo: z.enum(["usuario", "externo"]),
    userId: z.string().nullable(),
    persona: personaSigefanbSchema,
  })
  .openapi("UpsertPersonaSigefanbResponse");

const invitarPersonaResponseSchema = z
  .object({
    created: z.boolean(),
    user: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      image: z.string().nullable(),
      fotoUrl: z.string().nullable().optional(),
      role: z.string().nullable(),
      cedula: z.string(),
      cedulaEnmascarada: z.string().optional(),
      nacionalidad: z.string().nullable(),
      grado: z.string().nullable(),
      componente: z.string().nullable(),
      unidad: z.string().nullable(),
      pendiente: z.boolean(),
    }),
    persona: personaSigefanbSchema,
    temporaryPassword: z.string().optional(),
  })
  .openapi("InvitarPersonaSigefanbResponse");

const sigefanbSmartCandidateSchema = sigefanbPersonalItemSchema
  .extend({
    score: z.number(),
    motivo: z.string(),
  })
  .openapi("SigefanbSmartCandidate");

const provisionedUserSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    image: z.string().nullable(),
    fotoUrl: z.string().nullable().optional(),
    cedula: z.string(),
    cedulaEnmascarada: z.string().optional(),
    nacionalidad: z.string().nullable(),
    grado: z.string().nullable(),
    componente: z.string().nullable(),
    unidad: z.string().nullable(),
    pendiente: z.boolean(),
  })
  .openapi("SigefanbProvisionedUser");

const provisionarResponseSchema = z
  .object({
    user: provisionedUserSchema,
    created: z.boolean(),
  })
  .openapi("SigefanbProvisionarResponse");

function rethrowSigefanbError(error: unknown): never {
  if (error instanceof SigefanbUnavailableError) {
    throw new HTTPException(503, {
      message: "Servicio SIGEFANB temporalmente no disponible",
    });
  }
  throw error;
}

function recordAuditNonBlocking(
  input: Parameters<typeof recordAdminAction>[0],
): void {
  void recordAdminAction(input).catch((error) => {
    console.error(
      "No se pudo registrar auditoría SIGEFANB:",
      error instanceof Error ? error.message : "Error desconocido",
    );
  });
}

const buscarPersonalRoute = createRoute({
  method: "get",
  operationId: "buscarPersonalSigefanb",
  path: "/personal/buscar",
  tags: ["SIGEFANB"],
  summary: "Buscar personal militar en SIGEFANB",
  description:
    "Consulta personal activo en SIGEFANB por cédula o nombre/apellido (mínimo 3 caracteres, máximo 20 resultados).",
  middleware: [requireUserSession] as const,
  request: {
    query: z.object({
      q: z.string().trim().min(3).max(100),
    }),
  },
  responses: {
    200: jsonResponse(
      "Listado de personal activo encontrado",
      z.array(sigefanbPersonalItemSchema),
    ),
    400: errorResponse("Término de búsqueda inválido"),
    401: errorResponse("No autenticado"),
    403: errorResponse("Se requiere sesión de usuario"),
    429: errorResponse("Límite de consultas excedido"),
    503: errorResponse("Servicio SIGEFANB temporalmente no disponible"),
  },
});

const buscarPersonalInteligenteRoute = createRoute({
  method: "get",
  operationId: "buscarPersonalInteligenteSigefanb",
  path: "/personal/inteligente",
  tags: ["SIGEFANB"],
  summary: "Búsqueda inteligente de personal militar en SIGEFANB",
  description:
    "Búsqueda difusa con apodos venezolanos, detección de grados, componentes FANB y tolerancia a errores ortográficos.",
  middleware: [requireUserSession] as const,
  request: {
    query: z.object({
      q: z.string().trim().min(2).max(120),
      grado: z.string().trim().max(60).optional(),
      componente: componenteSchema.optional(),
      limit: pagingNumber(1, 25).optional(),
    }),
  },
  responses: {
    200: jsonResponse(
      "Candidatos ordenados por relevancia",
      z.array(sigefanbSmartCandidateSchema),
    ),
    400: errorResponse("Parámetros de búsqueda inválidos"),
    401: errorResponse("No autenticado"),
    403: errorResponse("Se requiere sesión de usuario"),
    429: errorResponse("Límite de consultas excedido"),
    503: errorResponse("Servicio SIGEFANB temporalmente no disponible"),
  },
});

const obtenerPersonalRoute = createRoute({
  method: "get",
  operationId: "obtenerPersonalSigefanb",
  path: "/personal/{cedula}",
  tags: ["SIGEFANB"],
  summary: "Consultar personal militar por cédula",
  description:
    "Obtiene los datos de una persona activa en SIGEFANB a partir de su número de cédula.",
  middleware: [requireUserSession] as const,
  request: {
    params: z.object({
      cedula: z.string().min(5).max(20),
    }),
  },
  responses: {
    200: jsonResponse(
      "Datos del personal encontrado",
      sigefanbPersonalItemSchema,
    ),
    400: errorResponse("Cédula inválida"),
    401: errorResponse("No autenticado"),
    403: errorResponse("Se requiere sesión de usuario"),
    404: errorResponse("No se encontró personal activo con esa cédula"),
    429: errorResponse("Límite de consultas excedido"),
    503: errorResponse("Servicio SIGEFANB temporalmente no disponible"),
  },
});

const fotoResponses = {
  200: {
    description: "Fotografía oficial",
    content: {
      "image/*": { schema: { type: "string", format: "binary" } },
    },
  },
  204: { description: "Sin fotografía disponible" },
  304: { description: "No modificado" },
  400: errorResponse("Identificador o token inválido"),
  401: errorResponse("No autenticado"),
  403: errorResponse("Se requiere sesión de usuario o token válido"),
  404: errorResponse("Fotografía o persona no encontrada"),
  429: errorResponse("Límite de descargas excedido"),
  503: errorResponse("Servicio SIGEFANB temporalmente no disponible"),
} as const;

const obtenerFotoPorPersonaRoute = createRoute({
  method: "get",
  operationId: "obtenerFotoSigefanbPorPersona",
  path: "/foto/p/{personaId}",
  tags: ["SIGEFANB"],
  summary: "Obtener fotografía oficial por ID interno de persona_sigefanb",
  description:
    "Descarga la fotografía oficial usando el identificador interno opaco `persona_sigefanb.id`.",
  middleware: [requireUserSession] as const,
  request: {
    params: z.object({
      personaId: z.string().min(1).max(128),
    }),
  },
  responses: fotoResponses,
});

const obtenerFotoPorUsuarioRoute = createRoute({
  method: "get",
  operationId: "obtenerFotoSigefanbPorUsuario",
  path: "/foto/u/{targetUserId}",
  tags: ["SIGEFANB"],
  summary: "Obtener fotografía oficial por ID de usuario vinculado",
  description:
    "Descarga la fotografía oficial de un usuario AGENDA vinculado (`militar_perfil` o `persona_sigefanb`) sin exponer la cédula.",
  middleware: [requireUserSession] as const,
  request: {
    params: z.object({
      targetUserId: z.string().min(1).max(128),
    }),
  },
  responses: fotoResponses,
});

const obtenerFotoPorTokenRoute = createRoute({
  method: "get",
  operationId: "obtenerFotoSigefanbPorToken",
  path: "/foto/t/{token}",
  tags: ["SIGEFANB"],
  summary: "Obtener fotografía oficial mediante token firmado",
  description:
    "Descarga la fotografía oficial usando un token cifrado y firmado HMAC-SHA256 con caducidad.",
  middleware: [requireUserSession] as const,
  request: {
    params: z.object({
      token: z.string().min(16).max(512),
    }),
  },
  responses: fotoResponses,
});

const obtenerFotoRoute = createRoute({
  method: "get",
  operationId: "obtenerFotoSigefanb",
  path: "/foto/{cedula}",
  tags: ["SIGEFANB"],
  summary: "Obtener fotografía oficial desde SIGEFANB (solo administrador)",
  description:
    "Ruta heredada restringida a administradores de instancia. Los clientes deben usar las rutas opacas `/foto/p/{personaId}`, `/foto/u/{targetUserId}` o `/foto/t/{token}`.",
  middleware: [requireUserSession] as const,
  request: {
    params: z.object({
      cedula: z.string().min(5).max(20),
    }),
  },
  responses: {
    ...fotoResponses,
    403: errorResponse(
      "Se requiere sesión de usuario y rol de administrador de instancia",
    ),
  },
});

const provisionarRoute = createRoute({
  method: "post",
  operationId: "provisionarResponsableSigefanb",
  path: "/provisionar",
  tags: ["SIGEFANB"],
  summary: "Aprovisionar responsable desde SIGEFANB",
  description:
    "Crea o vincula un usuario responsable en AGENDA a partir de su token de persona o cédula en SIGEFANB y lo incorpora al workspace indicado.",
  middleware: [requireUserSession] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z
            .object({
              cedula: z.string().min(5).max(20).optional(),
              personaToken: z.string().min(16).max(512).optional(),
              workspaceId: z.string().min(1),
            })
            .refine(
              (value) =>
                Boolean(value.cedula?.trim() || value.personaToken?.trim()),
              {
                message: "Debe indicar cédula o personaToken",
              },
            ),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Usuario responsable aprovisionado",
      provisionarResponseSchema,
    ),
    400: errorResponse("Datos inválidos"),
    401: errorResponse("No autenticado"),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Personal o espacio de trabajo no encontrado"),
    429: errorResponse("Límite de solicitudes excedido"),
    503: errorResponse("Servicio SIGEFANB temporalmente no disponible"),
  },
});

const upsertPersonaRoute = createRoute({
  method: "post",
  operationId: "upsertPersonaSigefanb",
  path: "/personas/upsert",
  tags: ["SIGEFANB"],
  summary: "Registrar o sincronizar persona SIGEFANB como responsable",
  description:
    "Si la persona ya tiene cuenta en AGENDA, garantiza membresía y devuelve su userId. Si no tiene cuenta, registra sus datos institucionales en persona_sigefanb sin crear usuario.",
  middleware: [requireUserSession] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z
            .object({
              cedula: z.string().min(5).max(20).optional(),
              personaToken: z.string().min(16).max(512).optional(),
              workspaceId: z.string().min(1),
              telefono: z.string().trim().max(40).nullable().optional(),
              correo: z.string().trim().max(254).nullable().optional(),
            })
            .refine(
              (value) =>
                Boolean(value.cedula?.trim() || value.personaToken?.trim()),
              {
                message: "Debe indicar cédula o personaToken",
              },
            ),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Persona registrada o vinculada",
      upsertPersonaResponseSchema,
    ),
    400: errorResponse("Datos inválidos"),
    401: errorResponse("No autenticado"),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Personal o espacio de trabajo no encontrado"),
    429: errorResponse("Límite de solicitudes excedido"),
    503: errorResponse("Servicio SIGEFANB temporalmente no disponible"),
  },
});

const updatePersonaContactoRoute = createRoute({
  method: "patch",
  operationId: "actualizarContactoPersonaSigefanb",
  path: "/personas/{id}/contacto",
  tags: ["SIGEFANB"],
  summary: "Actualizar teléfono y correo de contacto de persona SIGEFANB",
  middleware: [requireUserSession] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            telefono: z.string().trim().max(40).nullable().optional(),
            correo: z.string().trim().max(254).nullable().optional(),
            workspaceId: z.string().min(1).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Contacto actualizado", personaSigefanbSchema),
    400: errorResponse("Datos inválidos"),
    401: errorResponse("No autenticado"),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Persona no encontrada"),
  },
});

const obtenerCedulaPersonaRoute = createRoute({
  method: "get",
  operationId: "obtenerCedulaPersonaSigefanb",
  path: "/personas/{id}/cedula",
  tags: ["SIGEFANB"],
  summary: "Consultar cédula de persona SIGEFANB (solo administrador)",
  description:
    "Devuelve la cédula sin enmascarar y la nacionalidad de una persona SIGEFANB para prellenar el alta de usuario por cédula.",
  middleware: [requireUserSession] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
  },
  responses: {
    200: jsonResponse(
      "Cédula y nacionalidad de la persona",
      z.object({
        cedula: z.string(),
        nacionalidad: z.string(),
      }),
    ),
    401: errorResponse("No autenticado"),
    403: errorResponse(
      "Solo el administrador de instancia puede consultar la cédula",
    ),
    404: errorResponse("Persona no encontrada"),
  },
});

const invitarPersonaRoute = createRoute({
  method: "post",
  operationId: "invitarPersonaSigefanb",
  path: "/personas/{id}/invitar",
  tags: ["SIGEFANB"],
  summary: "Crear cuenta AGENDA para una persona SIGEFANB externa",
  description:
    "Crea una cuenta de usuario responsable, vincula sus tareas asignadas previamente como externo y opcionalmente genera una contraseña temporal.",
  middleware: [requireUserSession] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            workspaceId: z.string().min(1),
            generarContrasenaTemporal: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Cuenta creada o vinculada",
      invitarPersonaResponseSchema,
    ),
    400: errorResponse("Datos inválidos"),
    401: errorResponse("No autenticado"),
    403: errorResponse("Permisos insuficientes"),
    404: errorResponse("Persona o espacio de trabajo no encontrado"),
  },
});

function emptyFotoMissingResponse() {
  return new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "private, max-age=600",
      "X-Foto-Status": "missing",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function serveSigefanbFoto(
  c: Context,
  normalizedCedula: string,
  extraHeaders?: Record<string, string>,
): Promise<Response> {
  const foto = await obtenerFotoSigefanb(normalizedCedula);
  if (!foto) {
    return emptyFotoMissingResponse();
  }

  const etag =
    foto.etag ?? buildOpaqueFotoEtag(normalizedCedula, foto.contentLength);
  c.header("Cache-Control", "private, max-age=86400");
  const ifNoneMatch = c.req.header("If-None-Match");
  if (
    ifNoneMatch &&
    ifNoneMatch.split(",").some((tag) => tag.trim() === etag)
  ) {
    return new Response(null, {
      status: 304,
      headers: {
        "Cache-Control": "private, max-age=86400",
        ETag: etag,
        "X-Content-Type-Options": "nosniff",
        ...extraHeaders,
      },
    });
  }

  return new Response(foto.body as BodyInit, {
    status: 200,
    headers: {
      "Cache-Control": "private, max-age=86400",
      "Content-Type": foto.contentType,
      "Content-Length": String(foto.contentLength),
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

export const sigefanb = apiRouter()
  .openapi(buscarPersonalRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbRateLimit(userId);

    const { q } = c.req.valid("query");
    const maskedQuery = maskQueryForAudit(q);
    const audit = adminAuditRequest(c);
    recordAuditNonBlocking({
      actorUserId: audit.actorUserId,
      action: "sigefanb.search",
      targetType: "sigefanb",
      targetLabel: maskedQuery,
      metadata: { query: maskedQuery },
      ipAddress: audit.ipAddress,
      userAgent: audit.userAgent,
    });

    try {
      const items = await buscarPersonal(q);
      const enriched = await enrichSigefanbItemsWithAgenda(items);
      return c.json(
        enriched.map((item) =>
          sanitizePersonalItemForResponse(item, { preserveRawCedula: false }),
        ),
        200,
      );
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(buscarPersonalInteligenteRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbRateLimit(userId);

    const { q, grado, componente, limit } = c.req.valid("query");
    const maskedQuery = maskQueryForAudit(q);
    const audit = adminAuditRequest(c);
    recordAuditNonBlocking({
      actorUserId: audit.actorUserId,
      action: "sigefanb.smart_search",
      targetType: "sigefanb",
      targetLabel: maskedQuery,
      metadata: {
        query: maskedQuery,
        grado: grado ?? null,
        componente: componente ?? null,
        limit: limit ?? null,
      },
      ipAddress: audit.ipAddress,
      userAgent: audit.userAgent,
    });

    try {
      const items = await buscarPersonalInteligente({
        q,
        grado,
        componente,
        limit,
      });
      const enriched = await enrichSigefanbItemsWithAgenda(items);
      return c.json(
        enriched.map((item) =>
          sanitizePersonalItemForResponse(item, { preserveRawCedula: false }),
        ),
        200,
      );
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(obtenerPersonalRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbRateLimit(userId);

    const { cedula } = c.req.valid("param");
    const normalizedForAudit = normalizeCedulaInput(cedula);
    const maskedForAudit = maskCedula(normalizedForAudit ?? cedula);
    const audit = adminAuditRequest(c);
    recordAuditNonBlocking({
      actorUserId: audit.actorUserId,
      action: "sigefanb.lookup",
      targetType: "sigefanb",
      targetLabel: maskedForAudit,
      metadata: { cedula: maskedForAudit },
      ipAddress: audit.ipAddress,
      userAgent: audit.userAgent,
    });

    try {
      const persona = await obtenerPersonalPorCedula(cedula);
      if (!persona) {
        throw new HTTPException(404, {
          message: "No se encontró personal activo con esa cédula en SIGEFANB",
        });
      }
      const [enriched] = await enrichSigefanbItemsWithAgenda([persona]);
      return c.json(
        sanitizePersonalItemForResponse(enriched ?? persona, {
          preserveRawCedula: true,
        }),
        200,
      );
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(obtenerFotoPorPersonaRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbPhotoRateLimit(userId);

    const { personaId } = c.req.valid("param");
    const [persona] = await db
      .select({ cedula: personaSigefanbTable.cedula })
      .from(personaSigefanbTable)
      .where(eq(personaSigefanbTable.id, personaId))
      .limit(1);

    if (!persona) {
      throw new HTTPException(404, { message: "Persona no encontrada" });
    }

    const normalizedCedula = normalizeCedulaInput(persona.cedula);
    if (!normalizedCedula) {
      return emptyFotoMissingResponse();
    }

    try {
      return await serveSigefanbFoto(c, normalizedCedula);
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(obtenerFotoPorUsuarioRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbPhotoRateLimit(userId);

    const { targetUserId } = c.req.valid("param");
    const [perfil] = await db
      .select({ cedula: militarPerfilTable.cedula })
      .from(militarPerfilTable)
      .where(eq(militarPerfilTable.userId, targetUserId))
      .limit(1);

    let cedula = perfil?.cedula ?? null;
    if (!cedula) {
      const [persona] = await db
        .select({ cedula: personaSigefanbTable.cedula })
        .from(personaSigefanbTable)
        .where(eq(personaSigefanbTable.userId, targetUserId))
        .limit(1);
      cedula = persona?.cedula ?? null;
    }

    const normalizedCedula = cedula ? normalizeCedulaInput(cedula) : null;
    if (!normalizedCedula) {
      return emptyFotoMissingResponse();
    }

    try {
      return await serveSigefanbFoto(c, normalizedCedula);
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(obtenerFotoPorTokenRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbPhotoRateLimit(userId);

    const { token } = c.req.valid("param");
    const verified = verifyFotoToken(token);
    if (!verified) {
      c.header("Cache-Control", "no-store");
      throw new ApiError(403, {
        code: "INVALID_FOTO_TOKEN",
        message: "Token de fotografía inválido o expirado",
      });
    }

    try {
      return await serveSigefanbFoto(c, verified.cedula);
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(obtenerFotoRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbPhotoRateLimit(userId);

    const access = await getUserAccess(userId);
    if (!access.isAdmin) {
      throw new ApiError(403, {
        code: "INSTANCE_ADMIN_REQUIRED",
        message:
          "Endpoint restringido a administradores de instancia. Use las rutas opacas de fotografía.",
      });
    }

    const { cedula } = c.req.valid("param");
    const normalizedCedula = normalizeCedulaInput(cedula);
    if (!normalizedCedula) {
      throw new HTTPException(400, { message: "Cédula inválida" });
    }

    try {
      return await serveSigefanbFoto(c, normalizedCedula, {
        Deprecation: "true",
      });
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(provisionarRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbRateLimit(userId);

    const { cedula, personaToken, workspaceId } = c.req.valid("json");

    const canAssign = await hasWorkspacePermission(
      c,
      { task: ["assign"] },
      workspaceId,
    );
    if (!canAssign) {
      const access = await getUserAccess(userId);
      if (!holdsAll(access, ["users:create"])) {
        throw new ApiError(403, {
          message: "No tiene permisos para aprovisionar responsables",
          code: "MISSING_PERMISSION",
          missingPermissions: ["task:assign"],
        });
      }
    }

    const audit = adminAuditRequest(c);
    try {
      const result = await provisionarResponsable({
        cedula,
        personaToken,
        workspaceId,
        actorUserId: userId,
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
      });
      return c.json(result, 200);
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(upsertPersonaRoute, async (c) => {
    const userId = c.get("userId");
    enforceSigefanbRateLimit(userId);

    const { cedula, personaToken, workspaceId, telefono, correo } =
      c.req.valid("json");

    const canAssign = await hasWorkspacePermission(
      c,
      { task: ["assign"] },
      workspaceId,
    );
    if (!canAssign) {
      const access = await getUserAccess(userId);
      if (!holdsAll(access, ["users:create"])) {
        throw new ApiError(403, {
          message: "No tiene permisos para registrar responsables",
          code: "MISSING_PERMISSION",
          missingPermissions: ["task:assign"],
        });
      }
    }

    const audit = adminAuditRequest(c);
    try {
      const result = await upsertPersonaSigefanb({
        cedula,
        personaToken,
        workspaceId,
        telefono,
        correo,
        actorUserId: userId,
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
      });
      return c.json(result, 200);
    } catch (error) {
      rethrowSigefanbError(error);
    }
  })
  .openapi(updatePersonaContactoRoute, async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const { telefono, correo, workspaceId } = c.req.valid("json");

    const access = await getUserAccess(userId);
    let allowed = holdsAll(access, ["users:update"]);
    if (!allowed && workspaceId) {
      allowed =
        (await hasWorkspacePermission(c, { task: ["assign"] }, workspaceId)) ||
        (await hasWorkspacePermission(c, { task: ["update"] }, workspaceId));
    } else if (!allowed) {
      const grants = await workspacePermissionGrants(userId);
      allowed =
        grants.isInstanceAdmin ||
        grants.workspaceIds.some(
          (wsId) =>
            grants.allows(wsId, { task: ["assign"] }) ||
            grants.allows(wsId, { task: ["update"] }),
        );
    }

    if (!allowed) {
      throw new ApiError(403, {
        message: "No tiene permisos para actualizar el contacto",
        code: "MISSING_PERMISSION",
        missingPermissions: ["task:assign"],
      });
    }

    const updated = await updatePersonaSigefanbContacto({
      id,
      telefono,
      correo,
    });
    return c.json(updated, 200);
  })
  .openapi(obtenerCedulaPersonaRoute, async (c) => {
    const userId = c.get("userId");
    const access = await getUserAccess(userId);
    if (!holdsAll(access, ["users:create"])) {
      throw new ApiError(403, {
        code: "INSTANCE_ADMIN_REQUIRED",
        message:
          "Solo el administrador de instancia puede consultar la cédula para alta de usuario.",
      });
    }

    const { id } = c.req.valid("param");
    const [persona] = await db
      .select({
        id: personaSigefanbTable.id,
        cedula: personaSigefanbTable.cedula,
        nacionalidad: personaSigefanbTable.nacionalidad,
      })
      .from(personaSigefanbTable)
      .where(eq(personaSigefanbTable.id, id))
      .limit(1);

    if (!persona) {
      throw new HTTPException(404, {
        message: "Persona SIGEFANB no encontrada",
      });
    }

    const audit = adminAuditRequest(c);
    recordAuditNonBlocking({
      actorUserId: audit.actorUserId,
      action: "sigefanb.persona_cedula_lookup",
      targetType: "persona_sigefanb",
      targetId: persona.id,
      targetLabel: maskCedula(persona.cedula, persona.nacionalidad),
      ipAddress: audit.ipAddress,
      userAgent: audit.userAgent,
    });

    return c.json(
      {
        cedula: persona.cedula,
        nacionalidad: persona.nacionalidad,
      },
      200,
    );
  })
  .openapi(invitarPersonaRoute, async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const { workspaceId, generarContrasenaTemporal } = c.req.valid("json");

    const canAssign = await hasWorkspacePermission(
      c,
      { task: ["assign"] },
      workspaceId,
    );
    if (!canAssign) {
      const access = await getUserAccess(userId);
      if (!holdsAll(access, ["users:create"])) {
        throw new ApiError(403, {
          message: "No tiene permisos para invitar responsables",
          code: "MISSING_PERMISSION",
          missingPermissions: ["task:assign"],
        });
      }
    }

    const audit = adminAuditRequest(c);
    const result = await invitarPersonaSigefanb({
      id,
      workspaceId,
      generarContrasenaTemporal,
      actorUserId: userId,
      ipAddress: audit.ipAddress,
      userAgent: audit.userAgent,
    });
    return c.json(result, 200);
  });

export default sigefanb;
