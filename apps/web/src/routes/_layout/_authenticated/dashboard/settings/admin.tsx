import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { resolveAdminPageAccess } from "@/components/admin/admin-page-access";
import { adminAccessQueryOptions } from "@/hooks/queries/admin/use-admin-access";
import { authClient } from "@/lib/auth-client";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/admin",
)({
  beforeLoad: async ({ context, location }) => {
    let userId = context.session?.user.id;
    if (!userId && context.sessionError) {
      const { data } = await authClient.getSession();
      userId = data?.user.id;
      if (!userId) {
        throw redirect({ to: "/auth/sign-in" });
      }
    }
    if (!userId) {
      return { adminAccessDenied: true };
    }

    const permissions = await context.queryClient.ensureQueryData(
      adminAccessQueryOptions(userId),
    );

    const access = resolveAdminPageAccess(location.pathname, permissions);
    if (access.status === "redirect") {
      throw redirect({ to: access.to, replace: true });
    }
    return { adminAccessDenied: access.status === "denied" };
  },
  component: AdminSettingsLayout,
});

function AdminSettingsLayout() {
  const { adminAccessDenied } = Route.useRouteContext();
  return adminAccessDenied ? <AdminAccessDenied /> : <Outlet />;
}
