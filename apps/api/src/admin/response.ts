import { z } from "../openapi";

const isoTimestamp = z.string().openapi({ format: "date-time" });

export const adminUserSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    emailVerified: z.boolean(),
    isAnonymous: z.boolean(),
    image: z.string().nullable(),
    createdAt: isoTimestamp,
    updatedAt: isoTimestamp,
    role: z.string().nullable(),
    banned: z.boolean(),
    banReason: z.string().nullable(),
    banExpires: isoTimestamp.nullable(),
    lastActiveAt: isoTimestamp.nullable().openapi({
      description:
        "When one of the user's current sessions was last refreshed; null without a session.",
    }),
    signInMethods: z.array(z.string()).openapi({
      description:
        "Linked sign-in methods: `credential` (password), `github`, `google`, `discord`, or `custom` (OIDC).",
    }),
    cedula: z.string().nullable(),
    cedulaEnmascarada: z.string().nullable().optional(),
    fotoUrl: z.string().nullable().optional(),
    nacionalidad: z.string().nullable(),
    grado: z.string().nullable(),
    categoria: z.string().nullable(),
    componente: z.string().nullable(),
    unidad: z.string().nullable(),
    cargo: z.string().nullable(),
    telefono: z.string().nullable(),
    correoContacto: z.string().nullable(),
    vinculadoSigefanb: z.boolean(),
    esCorreoInterno: z.boolean().optional(),
    pendiente: z.boolean().nullable(),
    sincronizadoEn: isoTimestamp.nullable(),
  })
  .openapi("AdminUser");

export const adminUserListSchema = z
  .object({
    users: z.array(adminUserSchema),
    total: z.number().int().openapi({
      description: "Number of users matching the search, across all pages.",
    }),
    gradosDisponibles: z.array(z.string()).optional(),
  })
  .openapi("AdminUserList");

export const adminSigefanbSyncResultSchema = z
  .object({
    degraded: z.boolean(),
    updatedProfiles: z.number().int(),
    updatedPersonas: z.number().int(),
    notFound: z.number().int(),
    syncedAt: isoTimestamp,
  })
  .openapi("AdminSigefanbSyncResult");

const adminWorkspaceOwnerSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
});

export const adminWorkspaceSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    createdAt: isoTimestamp,
    memberCount: z.number().int(),
    projectCount: z.number().int(),
    owners: z.array(adminWorkspaceOwnerSchema),
    archivedAt: isoTimestamp.nullable().openapi({
      description:
        "When an administrator archived the workspace, or null when it is active.",
    }),
    archivedBy: adminWorkspaceOwnerSchema.nullable().openapi({
      description:
        "The administrator who archived it. Null when active or when that account was deleted.",
    }),
  })
  .openapi("AdminWorkspace");

export const adminWorkspaceArchiveStateSchema = z
  .object({
    id: z.string(),
    archivedAt: isoTimestamp.nullable(),
  })
  .openapi("AdminWorkspaceArchiveState");

export const adminDeletedUserSchema = z
  .object({ id: z.string() })
  .openapi("AdminDeletedUser");

export const adminDeletedWorkspaceSchema = z
  .object({ id: z.string() })
  .openapi("AdminDeletedWorkspace");

export const adminWorkspaceListSchema = z
  .object({
    workspaces: z.array(adminWorkspaceSchema),
    total: z.number().int().openapi({
      description:
        "Number of workspaces matching the search, across all pages.",
    }),
  })
  .openapi("AdminWorkspaceList");

export const adminWorkspaceMemberSchema = z
  .object({
    userId: z.string(),
    name: z.string(),
    email: z.string(),
    image: z.string().nullable(),
    role: z.string(),
    joinedAt: isoTimestamp,
  })
  .openapi("AdminWorkspaceMember");

export const adminWorkspaceMemberListSchema = z.array(
  adminWorkspaceMemberSchema,
);

export const adminWorkspaceRoleListSchema = z.array(z.string()).openapi({
  description: "Role names an administrator can assign in the workspace.",
});

export const adminUserWorkspaceOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  roles: z.array(z.string()),
});

export const adminUserWorkspaceOptionsSchema = z
  .object({
    defaultWorkspaceId: z.string().nullable(),
    defaultWorkspaceRole: z.string(),
    workspaces: z.array(adminUserWorkspaceOptionSchema),
  })
  .openapi("AdminUserWorkspaceOptions");

export const adminAuditLogEntrySchema = z
  .object({
    id: z.string(),
    createdAt: isoTimestamp,
    action: z.string().openapi({
      description: "Dotted action name, for example `user.role_changed`.",
    }),
    actor: z.object({
      id: z.string().nullable().openapi({
        description: "Null when the administrator's account was deleted.",
      }),
      name: z.string().nullable(),
      email: z.string().nullable(),
    }),
    targetType: z.string(),
    targetId: z.string().nullable(),
    targetLabel: z.string().nullable().openapi({
      description: "The target's name or email when the action happened.",
    }),
    metadata: z.record(z.string(), z.unknown()).nullable(),
    ipAddress: z.string().nullable(),
    userAgent: z.string().nullable(),
  })
  .openapi("AdminAuditLogEntry");

export const adminAuditLogSchema = z
  .object({
    entries: z.array(adminAuditLogEntrySchema),
    total: z.number().int().openapi({
      description: "Number of entries matching the filters, across all pages.",
    }),
  })
  .openapi("AdminAuditLog");

export const createdAdminUserSchema = z
  .object({
    user: adminUserSchema,
    passwordSetupEmail: z
      .enum(["sent", "failed", "not_configured", "not_needed"])
      .openapi({
        description:
          "Whether the link to choose a password was emailed: `not_configured` without SMTP, `not_needed` when the account is for single sign-on. The link itself is never returned.",
      }),
    temporaryPassword: z.string().nullable().optional(),
  })
  .openapi("CreatedAdminUser");

export const adminTemporaryPasswordSchema = z
  .object({ temporaryPassword: z.string() })
  .openapi("AdminTemporaryPassword");

export const adminEmailSentSchema = z
  .object({ sent: z.literal(true) })
  .openapi("AdminEmailSent");

export const adminEmailVerifiedSchema = z
  .object({ emailVerified: z.literal(true) })
  .openapi("AdminEmailVerified");

export const adminUserAvatarSchema = z
  .object({ image: z.string() })
  .openapi("AdminUserAvatar");

export const adminUserAvatarRemovedSchema = z
  .object({
    removed: z.boolean().openapi({
      description: "False when the user had no picture to remove.",
    }),
  })
  .openapi("AdminUserAvatarRemoved");
