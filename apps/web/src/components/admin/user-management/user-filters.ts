import type { AdminUserFilters } from "@/fetchers/admin/types";

/** Select values for the directory filters; "" means any. */
export type UserFilterValues = {
  status: "" | NonNullable<AdminUserFilters["status"]>;
  /** A built-in or custom role name. */
  role: string;
  emailVerified: "" | NonNullable<AdminUserFilters["emailVerified"]>;
  componente: "" | NonNullable<AdminUserFilters["componente"]>;
  grado: string;
};

export const NO_USER_FILTERS: UserFilterValues = {
  status: "",
  role: "",
  emailVerified: "",
  componente: "",
  grado: "",
};

export const USER_FILTER_OPTIONS = {
  componente: [
    { value: "", labelKey: "settings:adminUsers.filters.anyComponent" },
    { value: "EJB", label: "Ejército (EJB)" },
    { value: "ARB", label: "Armada (ARB)" },
    { value: "AMB", label: "Aviación (AMB)" },
    { value: "GNB", label: "GNB" },
    { value: "MIL", label: "Milicia (MIL)" },
    {
      value: "sin_vinculo",
      labelKey: "settings:adminUsers.filters.noSigefanbLink",
    },
  ],
  status: [
    { value: "", labelKey: "settings:adminUsers.filters.anyStatus" },
    { value: "active", labelKey: "settings:adminUsers.status.active" },
    {
      value: "deactivated",
      labelKey: "settings:adminUsers.status.deactivated",
    },
  ],
  role: [
    { value: "", labelKey: "settings:adminUsers.filters.anyRole" },
    { value: "admin", labelKey: "settings:adminUsers.roles.admin" },
    { value: "user", labelKey: "settings:adminUsers.roles.user" },
  ],
  emailVerified: [
    { value: "", labelKey: "settings:adminUsers.filters.anyEmail" },
    { value: "true", labelKey: "settings:adminUsers.filters.verified" },
    { value: "false", labelKey: "settings:adminUsers.filters.unverified" },
  ],
} as const;

/** Built-in roles first, then the custom roles by name. */
export function getRoleFilterOptions(roles: readonly { name: string }[]) {
  return [
    ...USER_FILTER_OPTIONS.role,
    ...roles.map((role) => ({ value: role.name, label: role.name })),
  ];
}

export function getGradoFilterOptions(
  grados: readonly string[],
  currentGrado = "",
) {
  const uniqueGrados = Array.from(
    new Set(
      [...grados, ...(currentGrado.trim() ? [currentGrado.trim()] : [])].filter(
        Boolean,
      ),
    ),
  );
  return [
    { value: "", labelKey: "settings:adminUsers.filters.anyRank" as const },
    ...uniqueGrados.map((grado) => ({ value: grado, label: grado })),
  ];
}

export function toAdminUserFilters(values: UserFilterValues): AdminUserFilters {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== ""),
  ) as AdminUserFilters;
}

export function hasUserFilters(values: UserFilterValues) {
  return Object.values(values).some((value) => value !== "");
}
