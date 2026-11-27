import {
  apiRouter,
  createRoute,
  errorResponse,
  jsonResponse,
} from "../openapi";
import { MAX_AVATAR_BYTES, MAX_AVATAR_REQUEST_BYTES } from "../user/avatar";
import { uploadAvatarBody } from "../user/schema";
import { boundedRequestBody } from "../utils/bounded-request-body";
import { requireInstancePermission } from "./roles/require-instance-permission";
import { requireManageableUser } from "./roles/require-manageable-user";
import { requireUserSession } from "../utils/require-user-session";
import { sincronizarTodosDesdeSigefanb } from "../sigefanb/sync-all";
import { adminAuditRequest } from "./audit/admin-audit-request";
import createUser from "./controllers/create-user";
import generateTemporaryPassword from "./controllers/generate-temporary-password";
import linkUserSigefanb from "./controllers/link-user-sigefanb";
import listUserWorkspaceOptions from "./controllers/list-user-workspace-options";
import markEmailVerified from "./controllers/mark-email-verified";
import removeUserAvatar from "./controllers/remove-user-avatar";
import sendPasswordResetEmail from "./controllers/send-password-reset-email";
import sendVerificationEmail from "./controllers/send-verification-email";
import setUserAvatar from "./controllers/set-user-avatar";
import unlinkUserSigefanb from "./controllers/unlink-user-sigefanb";
import {
  adminEmailSentSchema,
  adminEmailVerifiedSchema,
  adminSigefanbSyncResultSchema,
  adminTemporaryPasswordSchema,
  adminUserAvatarRemovedSchema,
  adminUserAvatarSchema,
  adminUserSchema,
  adminUserWorkspaceOptionsSchema,
  createdAdminUserSchema,
} from "./response";
import {
  adminUserParam,
  createAdminUserBody,
  linkAdminUserSigefanbBody,
} from "./schema";

const forbidden = errorResponse(
  "The caller lacks the instance permission or is authenticated with an API key",
);
const notFound = errorResponse("User not found");
const emailErrors = {
  409: errorResponse(
    "Nothing to send: a guest account, an already verified address, or password sign-in is disabled",
  ),
  502: errorResponse("The SMTP server did not accept the email"),
  503: errorResponse("Email delivery is not configured on this instance"),
};

const listUserWorkspaceOptionsRoute = createRoute({
  method: "get",
  operationId: "listAdminUserWorkspaceOptions",
  path: "/workspace-options",
  tags: ["Admin"],
  summary: "Listar espacios de trabajo y roles asignables al crear usuarios",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:create"),
  ] as const,
  responses: {
    200: jsonResponse(
      "Espacios disponibles y configuración por defecto",
      adminUserWorkspaceOptionsSchema,
    ),
    403: forbidden,
  },
});

const createUserRoute = createRoute({
  method: "post",
  operationId: "createAdminUser",
  path: "/",
  tags: ["Admin"],
  summary: "Create a user",
  description:
    "Create an account with an instance role. No password is set or returned. When password sign-in is available, the user is emailed a single-use link, valid for 2 days, to choose their own password. When password registration or the login form is disabled, the account is created with a verified email so the user can sign in with single sign-on, and no email is sent. Registration restrictions do not apply to administrators. Requires the `users:create` instance permission; API keys are rejected.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:create"),
  ] as const,
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: createAdminUserBody } },
    },
  },
  responses: {
    201: jsonResponse("The new user", createdAdminUserSchema),
    400: errorResponse("Invalid name, email, or role, or a disposable address"),
    403: forbidden,
    404: errorResponse("Personal no encontrado en SIGEFANB"),
    409: errorResponse("A user with this email already exists"),
    503: errorResponse("Servicio SIGEFANB temporalmente no disponible"),
  },
});

const sincronizarSigefanbRoute = createRoute({
  method: "post",
  operationId: "sincronizarUsuariosSigefanb",
  path: "/sincronizar-sigefanb",
  tags: ["Admin"],
  summary: "Sincronizar perfiles militares desde SIGEFANB",
  description:
    "Actualiza grados, categorías, componentes, unidades y cargos desde SIGEFANB en lotes, conservando teléfonos y correos editados en AGENDA.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:update"),
  ] as const,
  responses: {
    200: jsonResponse(
      "Resultado de la sincronización",
      adminSigefanbSyncResultSchema,
    ),
    403: forbidden,
  },
});

const generateTemporaryPasswordRoute = createRoute({
  method: "post",
  operationId: "generateAdminUserTemporaryPassword",
  path: "/{userId}/temporary-password",
  tags: ["Admin"],
  summary: "Generate a one-time temporary password",
  description:
    "Generate a one-time temporary password for a user, revoke active sessions, mark email as verified, and clear pending activation.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:credentials"),
    requireManageableUser,
  ] as const,
  request: { params: adminUserParam },
  responses: {
    200: jsonResponse("Temporary password", adminTemporaryPasswordSchema),
    403: forbidden,
    404: notFound,
    409: errorResponse("Guest accounts do not support passwords"),
  },
});

const sendPasswordResetRoute = createRoute({
  method: "post",
  operationId: "sendAdminUserPasswordReset",
  path: "/{userId}/password-reset-email",
  tags: ["Admin"],
  summary: "Email a password reset link",
  description:
    "Email the user a single-use link to choose a new password, using the regular reset lifetime. The link is never returned to the administrator. Requires the `users:credentials` instance permission; API keys are rejected.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:credentials"),
    requireManageableUser,
  ] as const,
  request: { params: adminUserParam },
  responses: {
    200: jsonResponse("The email was sent", adminEmailSentSchema),
    403: forbidden,
    404: notFound,
    ...emailErrors,
  },
});

const sendVerificationRoute = createRoute({
  method: "post",
  operationId: "sendAdminUserVerificationEmail",
  path: "/{userId}/verification-email",
  tags: ["Admin"],
  summary: "Email a verification link",
  description:
    "Email the user a link, valid for 24 hours, that confirms their email address. The link is never returned to the administrator. Requires the `users:credentials` instance permission; API keys are rejected.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:credentials"),
    requireManageableUser,
  ] as const,
  request: { params: adminUserParam },
  responses: {
    200: jsonResponse("The email was sent", adminEmailSentSchema),
    403: forbidden,
    404: notFound,
    ...emailErrors,
  },
});

const markEmailVerifiedRoute = createRoute({
  method: "put",
  operationId: "markAdminUserEmailVerified",
  path: "/{userId}/email-verified",
  tags: ["Admin"],
  summary: "Mark an email as verified",
  description:
    "Mark a non-guest user's email address as verified without asking them, for example so a single sign-on identity with the same address can link to the account. Requires the `users:credentials` instance permission; API keys are rejected.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:credentials"),
    requireManageableUser,
  ] as const,
  request: { params: adminUserParam },
  responses: {
    200: jsonResponse("The email is verified", adminEmailVerifiedSchema),
    403: forbidden,
    404: notFound,
    409: errorResponse("Guest accounts have no email address to verify"),
  },
});

const setAvatarRoute = createRoute({
  method: "put",
  operationId: "setAdminUserAvatar",
  path: "/{userId}/avatar",
  tags: ["Admin"],
  summary: "Set a user's avatar",
  description: `Store a base64 encoded avatar (PNG, JPEG, or WebP, up to ${Math.floor(
    MAX_AVATAR_BYTES / 1024,
  )}KB) for the user and make it their profile picture. Not available when the identity provider manages the user's picture.`,
  middleware: [
    requireUserSession,
    requireInstancePermission("users:update"),
    requireManageableUser,
    boundedRequestBody(MAX_AVATAR_REQUEST_BYTES),
  ] as const,
  request: {
    params: adminUserParam,
    body: {
      required: true,
      content: { "application/json": { schema: uploadAvatarBody } },
    },
  },
  responses: {
    200: jsonResponse("The new picture", adminUserAvatarSchema),
    400: errorResponse("Unsupported, invalid, or oversized image"),
    403: errorResponse(
      "Missing instance permission, an API key, or the picture is managed by the identity provider",
    ),
    404: notFound,
    413: errorResponse("Request body is too large"),
  },
});

const removeAvatarRoute = createRoute({
  method: "delete",
  operationId: "removeAdminUserAvatar",
  path: "/{userId}/avatar",
  tags: ["Admin"],
  summary: "Remove a user's avatar",
  description:
    "Remove the user's profile picture. A picture managed by the identity provider can't be removed, but an earlier Kaneo upload can. Requires the `users:update` instance permission; API keys are rejected.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:update"),
    requireManageableUser,
  ] as const,
  request: { params: adminUserParam },
  responses: {
    200: jsonResponse("Picture removed", adminUserAvatarRemovedSchema),
    403: errorResponse(
      "Missing instance permission, an API key, or the picture is managed by the identity provider",
    ),
    404: notFound,
  },
});

const linkUserSigefanbRoute = createRoute({
  method: "post",
  operationId: "linkAdminUserSigefanb",
  path: "/{userId}/vincular-sigefanb",
  tags: ["Admin"],
  summary: "Vincular una cédula SIGEFANB a una cuenta existente",
  description:
    "Consulta el registro activo en SIGEFANB y vincula o reemplaza el perfil militar de la cuenta sin alterar su rol, contraseña ni correo real. Permite la autovinculación del administrador.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:update"),
    requireManageableUser,
  ] as const,
  request: {
    params: adminUserParam,
    body: {
      required: true,
      content: { "application/json": { schema: linkAdminUserSigefanbBody } },
    },
  },
  responses: {
    200: jsonResponse(
      "Usuario actualizado con vínculo SIGEFANB",
      adminUserSchema,
    ),
    400: errorResponse("Cédula o token de persona inválido"),
    403: forbidden,
    404: errorResponse("Usuario o personal activo en SIGEFANB no encontrado"),
    409: errorResponse(
      "La cédula ya está vinculada a otra cuenta o el usuario ya tiene otra cédula vinculada",
    ),
    503: errorResponse("Servicio SIGEFANB temporalmente no disponible"),
  },
});

const unlinkUserSigefanbRoute = createRoute({
  method: "post",
  operationId: "unlinkAdminUserSigefanb",
  path: "/{userId}/desvincular-sigefanb",
  tags: ["Admin"],
  summary: "Desvincular cédula SIGEFANB de una cuenta",
  description:
    "Elimina el perfil militar vinculado de la cuenta y libera el enlace en `persona_sigefanb` sin eliminar el usuario.",
  middleware: [
    requireUserSession,
    requireInstancePermission("users:update"),
    requireManageableUser,
  ] as const,
  request: { params: adminUserParam },
  responses: {
    200: jsonResponse("Usuario desvinculado de SIGEFANB", adminUserSchema),
    403: forbidden,
    404: notFound,
    409: errorResponse("La cuenta no tiene una cédula SIGEFANB vinculada"),
  },
});

const adminUserRoutes = apiRouter()
  .openapi(listUserWorkspaceOptionsRoute, async (c) =>
    c.json(await listUserWorkspaceOptions(), 200),
  )
  .openapi(createUserRoute, async (c) =>
    c.json(await createUser(c.req.valid("json"), adminAuditRequest(c)), 201),
  )
  .openapi(sincronizarSigefanbRoute, async (c) =>
    c.json(await sincronizarTodosDesdeSigefanb(adminAuditRequest(c)), 200),
  )
  .openapi(generateTemporaryPasswordRoute, async (c) =>
    c.json(
      await generateTemporaryPassword(
        c.req.valid("param").userId,
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(sendPasswordResetRoute, async (c) =>
    c.json(
      await sendPasswordResetEmail(
        c.req.valid("param").userId,
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(sendVerificationRoute, async (c) =>
    c.json(
      await sendVerificationEmail(
        c.req.valid("param").userId,
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(markEmailVerifiedRoute, async (c) =>
    c.json(
      await markEmailVerified(
        c.req.valid("param").userId,
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(setAvatarRoute, async (c) =>
    c.json(
      await setUserAvatar(
        { userId: c.req.valid("param").userId, ...c.req.valid("json") },
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(removeAvatarRoute, async (c) =>
    c.json(
      await removeUserAvatar(c.req.valid("param").userId, adminAuditRequest(c)),
      200,
    ),
  )
  .openapi(linkUserSigefanbRoute, async (c) =>
    c.json(
      await linkUserSigefanb(
        { userId: c.req.valid("param").userId, ...c.req.valid("json") },
        adminAuditRequest(c),
      ),
      200,
    ),
  )
  .openapi(unlinkUserSigefanbRoute, async (c) =>
    c.json(
      await unlinkUserSigefanb(
        c.req.valid("param").userId,
        adminAuditRequest(c),
      ),
      200,
    ),
  );

export default adminUserRoutes;
