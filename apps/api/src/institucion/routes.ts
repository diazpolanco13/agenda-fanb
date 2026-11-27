import { HTTPException } from "hono/http-exception";
import { adminAuditRequest } from "../admin/audit/admin-audit-request";
import { requireInstancePermission } from "../admin/roles/require-instance-permission";
import {
  apiRouter,
  createRoute,
  errorResponse,
  jsonResponse,
  z,
} from "../openapi";
import { requireUserSession } from "../utils/require-user-session";
import {
  createAjusteInstitucional,
  createGradoCatalogo,
  deleteAjusteInstitucional,
  deleteGradoCatalogo,
  deleteInstitutionLogo,
  getAdminInstitucionPayload,
  listGradosCatalogo,
  updateAdminInstitucionStructured,
  updateAjusteInstitucional,
  updateGradoCatalogo,
  uploadInstitutionLogo,
} from "./service";

const forbidden = errorResponse("Permisos insuficientes");

const escalationLevelSchema = z.object({
  id: z.string().trim().min(1).max(80),
  clave: z.string().trim().min(1).max(80),
  nombre: z.string().trim().min(1).max(160),
  horasTrasVencimiento: z.number().int().min(0).max(8760),
  rolesDestinatarios: z.array(z.string().trim().min(1).max(64)),
  orden: z.number().int().min(0).max(10_000),
  activo: z.boolean(),
});

const ajusteTipoSchema = z.enum([
  "texto",
  "numero",
  "booleano",
  "json",
  "imagen",
]);

const ajusteItemSchema = z.object({
  id: z.string(),
  workspaceId: z.string().nullable(),
  clave: z.string(),
  tipo: ajusteTipoSchema,
  valor: z.unknown(),
  descripcion: z.string().nullable(),
  orden: z.number().int(),
  activo: z.boolean(),
  updatedAt: z.string(),
});

const gradoCatalogoSchema = z.object({
  id: z.string(),
  nombre: z.string(),
  nombreNormalizado: z.string(),
  abreviatura: z.string(),
  categoria: z.string().nullable(),
  familia: z.string().nullable(),
  orden: z.number().int(),
  activo: z.boolean(),
});

const roleOptionSchema = z.object({
  name: z.string(),
  veConfidencial: z.boolean(),
  apruebaOrdenes: z.boolean(),
  recibeEscalamiento: z.boolean(),
  restringidoAAsignadas: z.boolean(),
});

const workspaceOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
});

const altaUsuariosSchema = z.object({
  espacioPorDefectoId: z.string().nullable(),
  rolEspacioPorDefecto: z.string(),
});

export const adminInstitucionPayloadSchema = z
  .object({
    identidad: z.object({
      nombreInstitucion: z.string(),
      nombreApp: z.string(),
      marcaCorta: z.string(),
      subtitulo: z.string(),
      pie: z.string(),
      logoUrl: z.string(),
      logoObjectKey: z.string(),
      zonaHoraria: z.string(),
    }),
    membrete: z.object({
      linea1: z.string(),
      linea2: z.string(),
      linea3: z.string(),
      pie: z.string(),
    }),
    escalamiento: z.object({
      umbralAmarilloHoras: z.number().int(),
      niveles: z.array(escalationLevelSchema),
    }),
    parteDiario: z.object({
      activo: z.boolean(),
      hora: z.string(),
      zonaHoraria: z.string(),
    }),
    sigefanbSync: z.object({
      activo: z.boolean(),
      hora: z.string(),
      zonaHoraria: z.string(),
    }),
    discurso: z.object({
      promptSistema: z.string(),
      ejemplos: z.string(),
    }),
    altaUsuarios: altaUsuariosSchema,
    espaciosDisponibles: z.array(workspaceOptionSchema),
    ajustes: z.array(ajusteItemSchema),
    rolesDisponibles: z.array(roleOptionSchema),
    grados: z.array(gradoCatalogoSchema),
  })
  .openapi("AdminInstitucionPayload");

const updateInstitucionStructuredBody = z.object({
  identidad: z
    .object({
      nombreInstitucion: z.string().max(200).optional(),
      nombreApp: z.string().max(120).optional(),
      marcaCorta: z.string().max(60).optional(),
      subtitulo: z.string().max(240).optional(),
      pie: z.string().max(240).optional(),
      logoUrl: z.string().max(500).optional(),
      zonaHoraria: z.string().trim().min(1).max(80).optional(),
    })
    .optional(),
  membrete: z
    .object({
      linea1: z.string().max(200).optional(),
      linea2: z.string().max(200).optional(),
      linea3: z.string().max(200).optional(),
      pie: z.string().max(200).optional(),
    })
    .optional(),
  escalamiento: z
    .object({
      umbralAmarilloHoras: z.number().int().min(1).max(720).optional(),
      niveles: z.array(escalationLevelSchema).max(30).optional(),
    })
    .optional(),
  parteDiario: z
    .object({
      activo: z.boolean().optional(),
      hora: z.string().trim().min(4).max(5).optional(),
      zonaHoraria: z.string().trim().min(1).max(80).optional(),
    })
    .optional(),
  sigefanbSync: z
    .object({
      activo: z.boolean().optional(),
      hora: z.string().trim().min(4).max(5).optional(),
      zonaHoraria: z.string().trim().min(1).max(80).optional(),
    })
    .optional(),
  discurso: z
    .object({
      promptSistema: z.string().max(12_000).optional(),
      ejemplos: z.string().max(12_000).optional(),
    })
    .optional(),
  altaUsuarios: z
    .object({
      espacioPorDefectoId: z.string().max(120).nullable().optional(),
      rolEspacioPorDefecto: z.string().trim().min(1).max(64).optional(),
    })
    .optional(),
});

const getAdminInstitucionRoute = createRoute({
  method: "get",
  operationId: "getAdminInstitucion",
  path: "/",
  tags: ["Admin"],
  summary: "Obtener configuración institucional y catálogos",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  responses: {
    200: jsonResponse(
      "Configuración institucional",
      adminInstitucionPayloadSchema,
    ),
    403: forbidden,
  },
});

const updateAdminInstitucionRoute = createRoute({
  method: "put",
  operationId: "updateAdminInstitucion",
  path: "/",
  tags: ["Admin"],
  summary: "Actualizar configuración institucional",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": { schema: updateInstitucionStructuredBody },
      },
    },
  },
  responses: {
    200: jsonResponse(
      "Configuración institucional actualizada",
      adminInstitucionPayloadSchema,
    ),
    400: errorResponse("Datos inválidos"),
    403: forbidden,
  },
});

const uploadLogoRoute = createRoute({
  method: "post",
  operationId: "uploadAdminInstitucionLogo",
  path: "/logo",
  tags: ["Admin"],
  summary: "Subir logo o escudo institucional a almacenamiento S3",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  responses: {
    200: jsonResponse("Logo actualizado", z.object({ logoUrl: z.string() })),
    400: errorResponse("Archivo inválido"),
    403: forbidden,
    503: errorResponse("Almacenamiento S3 no configurado"),
  },
});

const deleteLogoRoute = createRoute({
  method: "delete",
  operationId: "deleteAdminInstitucionLogo",
  path: "/logo",
  tags: ["Admin"],
  summary: "Eliminar logo institucional guardado",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  responses: {
    200: jsonResponse("Logo eliminado", z.object({ logoUrl: z.string() })),
    403: forbidden,
  },
});

const createAjusteRoute = createRoute({
  method: "post",
  operationId: "createAjusteInstitucional",
  path: "/ajustes",
  tags: ["Admin"],
  summary: "Crear clave en ajuste_institucional",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            workspaceId: z.string().nullable().optional(),
            clave: z.string().trim().min(2).max(120),
            tipo: ajusteTipoSchema,
            valor: z.unknown(),
            descripcion: z.string().max(300).nullable().optional(),
            orden: z.number().int().min(0).max(10_000).optional(),
            activo: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: jsonResponse("Ajuste creado", ajusteItemSchema),
    403: forbidden,
    409: errorResponse("Clave duplicada"),
  },
});

const updateAjusteRoute = createRoute({
  method: "patch",
  operationId: "updateAjusteInstitucional",
  path: "/ajustes/{id}",
  tags: ["Admin"],
  summary: "Actualizar clave en ajuste_institucional",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            tipo: ajusteTipoSchema.optional(),
            valor: z.unknown().optional(),
            descripcion: z.string().max(300).nullable().optional(),
            orden: z.number().int().min(0).max(10_000).optional(),
            activo: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Ajuste actualizado", ajusteItemSchema),
    403: forbidden,
    404: errorResponse("Ajuste no encontrado"),
  },
});

const deleteAjusteRoute = createRoute({
  method: "delete",
  operationId: "deleteAjusteInstitucional",
  path: "/ajustes/{id}",
  tags: ["Admin"],
  summary: "Eliminar clave en ajuste_institucional",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
  },
  responses: {
    200: jsonResponse("Ajuste eliminado", z.object({ id: z.string() })),
    403: forbidden,
    404: errorResponse("Ajuste no encontrado"),
  },
});

const listGradosRoute = createRoute({
  method: "get",
  operationId: "listAdminGradosCatalogo",
  path: "/grados",
  tags: ["Admin"],
  summary: "Listar catálogo de grados",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  responses: {
    200: jsonResponse(
      "Catálogo de grados",
      z.object({ grados: z.array(gradoCatalogoSchema) }),
    ),
    403: forbidden,
  },
});

const createGradoRoute = createRoute({
  method: "post",
  operationId: "createAdminGradoCatalogo",
  path: "/grados",
  tags: ["Admin"],
  summary: "Crear grado en catálogo",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            nombre: z.string().trim().min(1).max(120),
            abreviatura: z.string().trim().min(1).max(32),
            categoria: z.string().max(80).nullable().optional(),
            familia: z.string().max(80).nullable().optional(),
            orden: z.number().int().min(0).max(10_000).optional(),
            activo: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: jsonResponse("Grado creado", gradoCatalogoSchema),
    403: forbidden,
    409: errorResponse("Grado duplicado"),
  },
});

const updateGradoRoute = createRoute({
  method: "patch",
  operationId: "updateAdminGradoCatalogo",
  path: "/grados/{id}",
  tags: ["Admin"],
  summary: "Actualizar grado en catálogo",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            nombre: z.string().trim().min(1).max(120).optional(),
            abreviatura: z.string().trim().min(1).max(32).optional(),
            categoria: z.string().max(80).nullable().optional(),
            familia: z.string().max(80).nullable().optional(),
            orden: z.number().int().min(0).max(10_000).optional(),
            activo: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: jsonResponse("Grado actualizado", gradoCatalogoSchema),
    403: forbidden,
    404: errorResponse("Grado no encontrado"),
  },
});

const deleteGradoRoute = createRoute({
  method: "delete",
  operationId: "deleteAdminGradoCatalogo",
  path: "/grados/{id}",
  tags: ["Admin"],
  summary: "Eliminar grado en catálogo",
  middleware: [
    requireUserSession,
    requireInstancePermission("instance:settings"),
  ] as const,
  request: {
    params: z.object({ id: z.string().min(1) }),
  },
  responses: {
    200: jsonResponse("Grado eliminado", z.object({ id: z.string() })),
    403: forbidden,
    404: errorResponse("Grado no encontrado"),
  },
});

const adminInstitucionRoutes = apiRouter()
  .openapi(getAdminInstitucionRoute, async (c) =>
    c.json(await getAdminInstitucionPayload(), 200),
  )
  .openapi(updateAdminInstitucionRoute, async (c) =>
    c.json(
      await updateAdminInstitucionStructured(
        c.req.valid("json"),
        c.get("userId"),
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(uploadLogoRoute, async (c) => {
    const parsedBody = await c.req.parseBody();
    const rawFile = parsedBody.file;
    if (!(rawFile instanceof File)) {
      throw new HTTPException(400, {
        message: "Debes adjuntar una imagen en el campo 'file'.",
      });
    }
    const result = await uploadInstitutionLogo(
      rawFile,
      c.get("userId"),
      adminAuditRequest(c),
    );
    return c.json(result, 200);
  })
  .openapi(deleteLogoRoute, async (c) =>
    c.json(
      await deleteInstitutionLogo(c.get("userId"), adminAuditRequest(c)),
      200,
    ),
  )
  .openapi(createAjusteRoute, async (c) =>
    c.json(
      await createAjusteInstitucional(
        c.req.valid("json"),
        c.get("userId"),
        adminAuditRequest(c),
      ),
      201,
    ),
  )
  .openapi(updateAjusteRoute, async (c) =>
    c.json(
      await updateAjusteInstitucional(
        c.req.valid("param").id,
        c.req.valid("json"),
        c.get("userId"),
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(deleteAjusteRoute, async (c) =>
    c.json(
      await deleteAjusteInstitucional(
        c.req.valid("param").id,
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(listGradosRoute, async (c) =>
    c.json({ grados: await listGradosCatalogo() }, 200),
  )
  .openapi(createGradoRoute, async (c) =>
    c.json(await createGradoCatalogo(c.req.valid("json")), 201),
  )
  .openapi(updateGradoRoute, async (c) =>
    c.json(
      await updateGradoCatalogo(c.req.valid("param").id, c.req.valid("json")),
      200,
    ),
  )
  .openapi(deleteGradoRoute, async (c) =>
    c.json(await deleteGradoCatalogo(c.req.valid("param").id), 200),
  );

export default adminInstitucionRoutes;
