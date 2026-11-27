import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import WorkspaceLayout from "@/components/common/workspace-layout";
import PageTitle from "@/components/page-title";
import InviteTeamMemberModal from "@/components/team/invite-team-member-modal";
import MembersTable from "@/components/team/members-table";
import { Button } from "@/components/ui/button";
import useGetFullWorkspace from "@/hooks/queries/workspace/use-get-full-workspace";
import {
  useCanAltaPorCedula,
  useInvitacionesPorCorreo,
} from "@/hooks/use-alta-usuarios-access";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/members",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspaceId } = Route.useParams();
  const { data: workspace } = useGetFullWorkspace({ workspaceId });
  const { canInviteUsers } = useWorkspacePermission();
  const invitacionesPorCorreo = useInvitacionesPorCorreo();
  const canAltaPorCedula = useCanAltaPorCedula();
  const canInvite = Boolean(invitacionesPorCorreo && canInviteUsers());
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  const headerActions = canInvite ? (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setIsInviteOpen(true)}
      className="min-h-11 gap-1.5 px-3 text-sm xl:min-h-7 xl:px-2.5 xl:text-xs"
    >
      <UserPlus className="w-3.5 h-3.5" />
      {t("team:members.inviteMember")}
    </Button>
  ) : !invitacionesPorCorreo && canAltaPorCedula ? (
    <Button
      variant="outline"
      size="sm"
      onClick={() =>
        navigate({
          to: "/dashboard/settings/admin/users",
          search: { crear: "1" },
        })
      }
      className="min-h-11 gap-1.5 px-3 text-sm xl:min-h-7 xl:px-2.5 xl:text-xs"
    >
      <UserPlus className="w-3.5 h-3.5" />
      {t("team:members.registerByCedula", {
        defaultValue: "Dar de alta por cédula",
      })}
    </Button>
  ) : null;

  return (
    <>
      <PageTitle title={t("team:members.pageTitle")} />
      <WorkspaceLayout
        title={t("team:members.pageTitle")}
        headerActions={headerActions}
      >
        <MembersTable
          workspaceId={workspaceId}
          users={workspace?.members ?? []}
          invitations={workspace?.invitations ?? []}
        />

        {invitacionesPorCorreo ? (
          <InviteTeamMemberModal
            open={isInviteOpen}
            onClose={() => setIsInviteOpen(false)}
          />
        ) : null}
      </WorkspaceLayout>
    </>
  );
}
