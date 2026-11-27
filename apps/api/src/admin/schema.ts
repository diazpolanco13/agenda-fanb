import { pagingNumber, z } from "../openapi";

export const listAdminUsersQuery = z.object({
  search: z.string().max(200).optional().openapi({
    description: "Case-insensitive match against user name or email.",
  }),
  status: z.enum(["active", "deactivated"]).optional().openapi({
    description: "Only active or only deactivated accounts.",
  }),
  role: z.string().min(1).max(64).optional().openapi({
    description:
      "Only users with this instance role: `admin`, a custom role name, or `user` for everyone without an administrator or custom role.",
  }),
  emailVerified: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional()
    .openapi({
      type: "string",
      enum: ["true", "false"],
      description: "Only users whose email is verified, or is not.",
    }),
  componente: z
    .enum(["EJB", "ARB", "AMB", "GNB", "MIL", "sin_vinculo"])
    .optional()
    .openapi({
      description:
        "Filter by FANB component (`EJB`, `ARB`, `AMB`, `GNB`, `MIL`) or `sin_vinculo` for users without a SIGEFANB link.",
    }),
  grado: z.string().trim().max(120).optional().openapi({
    description: "Case-insensitive filter against military rank (`grado`).",
  }),
  page: pagingNumber(1, 1_000_000, 1),
  limit: pagingNumber(1, 100, 20),
});

export const listAdminWorkspacesQuery = z.object({
  search: z.string().max(200).optional().openapi({
    description: "Case-insensitive match against workspace name or slug.",
  }),
  page: pagingNumber(1, 1_000_000, 1),
  limit: pagingNumber(1, 100, 20),
});

export const adminWorkspaceParam = z.object({ workspaceId: z.string() });

export const adminWorkspaceMemberParam = z.object({
  workspaceId: z.string(),
  userId: z.string(),
});

const assignableRole = z.string().min(1).max(100).openapi({
  description:
    "A built-in role (viewer, member, admin) or one of the workspace's custom roles. Use the ownership endpoint to make someone the owner.",
});

export const addAdminWorkspaceMemberBody = z.object({
  userId: z.string().min(1),
  role: assignableRole,
});

export const updateAdminWorkspaceMemberRoleBody = z.object({
  role: assignableRole,
});

export const transferAdminWorkspaceOwnershipBody = z.object({
  userId: z.string().min(1).openapi({
    description:
      "An existing member who becomes the only owner. Previous owners become admins.",
  }),
});

export const listAdminAuditLogQuery = z.object({
  action: z
    .string()
    .max(100)
    .regex(/^[a-z_]+(\.[a-z_]+)?$/, "Expected an action or action category")
    .optional()
    .openapi({
      description:
        "An exact action such as `user.deleted`, or a category such as `user` to match every `user.*` action.",
    }),
  actorId: z.string().max(200).optional().openapi({
    description: "Only entries performed by this user id.",
  }),
  targetType: z.string().max(100).optional().openapi({
    description: "Only entries about this kind of target, such as `user`.",
  }),
  targetId: z.string().max(200).optional().openapi({
    description: "Only entries about this target id.",
  }),
  page: pagingNumber(1, 1_000_000, 1),
  limit: pagingNumber(1, 100, 25),
});

export const adminUserParam = z.object({ userId: z.string().min(1) });

const instanceRoleName = z.string().min(1).max(64).openapi({
  description:
    "Instance role: `admin` administers the instance, `user` has no instance permissions, or the name of a custom role. Only administrators can assign `admin`, and nobody can assign a role with permissions they don't have.",
});

export const createAdminUserBody = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    email: z.email().max(254).optional().openapi({
      description:
        "The new user's email address. They sign in with it and receive their password link there.",
    }),
    role: instanceRoleName.optional().openapi({
      description:
        "Instance role, as for updates. Defaults to the instance's default role for new users.",
    }),
    desdeSigefanb: z.boolean().optional(),
    cedula: z.string().trim().min(5).max(20).optional(),
    nacionalidad: z.string().trim().max(4).optional(),
    grado: z.string().trim().max(120).optional(),
    categoria: z.string().trim().max(80).optional(),
    componente: z.string().trim().max(40).optional(),
    unidad: z.string().trim().max(300).optional(),
    cargo: z.string().trim().max(200).optional(),
    telefono: z.string().trim().max(40).nullable().optional(),
    correo: z.string().trim().max(254).nullable().optional(),
    generarContrasenaTemporal: z.boolean().optional(),
    workspaceId: z.string().min(1).optional(),
    workspaces: z
      .array(
        z.object({
          workspaceId: z.string().min(1),
          role: z.string().min(1).max(100),
        }),
      )
      .max(50)
      .optional(),
  })
  .refine((body) => Boolean(body.desdeSigefanb || body.name?.trim()), {
    message: "Debe indicar el nombre completo o consultar desde SIGEFANB.",
  })
  .refine((body) => !body.desdeSigefanb || Boolean(body.cedula?.trim()), {
    message: "Debe indicar la cédula cuando crea el usuario desde SIGEFANB.",
  })
  .refine((body) => Boolean(body.email?.trim() || body.cedula?.trim()), {
    message: "Debe indicar correo electrónico o cédula de identidad.",
  });

export const updateAdminUserBody = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    email: z.email().max(254).optional().openapi({
      description:
        "A new address must be verified again. It can't belong to another user.",
    }),
    role: instanceRoleName.optional(),
    telefono: z.string().trim().max(40).nullable().optional(),
    correoContacto: z.string().trim().max(254).nullable().optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: "Nothing to update",
  });

export const linkAdminUserSigefanbBody = z
  .object({
    nacionalidad: z.enum(["V", "E"]).optional(),
    cedula: z.string().trim().min(5).max(20).optional(),
    personaToken: z.string().trim().min(10).max(512).optional(),
    reemplazar: z.boolean().optional(),
  })
  .refine((body) => Boolean(body.cedula || body.personaToken), {
    message: "Debe indicar la cédula de identidad o el token de persona.",
  });
