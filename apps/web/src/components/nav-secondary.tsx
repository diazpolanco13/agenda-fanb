import { useNavigate } from "@tanstack/react-router";
import { Settings, UserPlus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import InviteTeamMemberModal from "@/components/team/invite-team-member-modal";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  useCanAltaPorCedula,
  useInvitacionesPorCorreo,
} from "@/hooks/use-alta-usuarios-access";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";

export function NavSecondary() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { canInviteUsers } = useWorkspacePermission();
  const invitacionesPorCorreo = useInvitacionesPorCorreo();
  const canAltaPorCedula = useCanAltaPorCedula();
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  return (
    <>
      <SidebarMenu className="gap-0.5">
        {invitacionesPorCorreo
          ? canInviteUsers() && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  size="default"
                  className="h-8 text-sm"
                  onClick={() => setIsInviteOpen(true)}
                >
                  <UserPlus aria-hidden="true" />
                  <span>{t("navigation:sidebar.invitePeople")}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          : canAltaPorCedula && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  size="default"
                  className="h-8 text-sm"
                  onClick={() =>
                    navigate({
                      to: "/dashboard/settings/admin/users",
                      search: { crear: "1" },
                    })
                  }
                >
                  <UserPlus aria-hidden="true" />
                  <span>
                    {t("navigation:sidebar.registerByCedula", {
                      defaultValue: "Dar de alta por cédula",
                    })}
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
        <SidebarMenuItem>
          <SidebarMenuButton
            size="default"
            className="h-8 text-sm"
            onClick={() =>
              navigate({ to: "/dashboard/settings/account/information" })
            }
          >
            <Settings aria-hidden="true" />
            <span>{t("navigation:userMenu.settings")}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>

      {invitacionesPorCorreo ? (
        <InviteTeamMemberModal
          open={isInviteOpen}
          onClose={() => setIsInviteOpen(false)}
        />
      ) : null}
    </>
  );
}
