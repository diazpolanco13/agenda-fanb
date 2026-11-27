import { ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

type SettingsSidebarHeaderProps = {
  onLeave: (() => void) | undefined;
};

export function SettingsSidebarHeader({ onLeave }: SettingsSidebarHeaderProps) {
  const { t } = useTranslation();

  return (
    <SidebarHeader className="pt-1 pb-1.5">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="min-h-11 h-auto py-2 xl:min-h-8 xl:h-8 xl:py-1.5 text-sm font-medium text-sidebar-accent-foreground"
            disabled={!onLeave}
            onClick={onLeave}
            aria-label={t("navigation:page.backToWorkspace")}
            title={t("navigation:page.backToWorkspace")}
          >
            <ChevronLeft aria-hidden="true" />
            <span className="flex-1">{t("navigation:page.settingsTitle")}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>
  );
}
