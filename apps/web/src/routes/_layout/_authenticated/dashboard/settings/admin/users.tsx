import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import UserManagementPanel from "@/components/admin/user-management/user-management-panel";
import PageTitle from "@/components/page-title";

type AdminUsersSearch = {
  role?: string;
  crear?: "1";
  cedula?: string;
};

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/admin/users",
)({
  validateSearch: (search: Record<string, unknown>): AdminUsersSearch => {
    const result: AdminUsersSearch = {};
    if (typeof search.role === "string" && search.role !== "") {
      result.role = search.role;
    }
    if (
      search.crear === "1" ||
      search.crear === 1 ||
      search.crear === true ||
      search.crear === "true"
    ) {
      result.crear = "1";
    }
    if (typeof search.cedula === "string" && search.cedula.trim() !== "") {
      result.cedula = search.cedula.trim();
    } else if (
      typeof search.cedula === "number" &&
      Number.isFinite(search.cedula)
    ) {
      result.cedula = String(search.cedula);
    }
    return result;
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { role, crear, cedula } = Route.useSearch();

  const handleClearCreateSearch = useCallback(() => {
    if (!crear && !cedula) return;
    void navigate({
      to: "/dashboard/settings/admin/users",
      search: role ? { role } : {},
      replace: true,
    });
  }, [navigate, role, crear, cedula]);

  return (
    <>
      <PageTitle title={t("settings:adminUsers.title")} />
      <UserManagementPanel
        key={role}
        initialRole={role}
        initialOpenCreate={crear === "1" || Boolean(cedula)}
        initialCedula={cedula}
        onClearCreateSearch={handleClearCreateSearch}
      />
    </>
  );
}
