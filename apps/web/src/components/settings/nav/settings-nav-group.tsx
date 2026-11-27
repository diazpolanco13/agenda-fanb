import { Link } from "@tanstack/react-router";
import type { SettingsNavGroup as SettingsNavGroupModel } from "@/components/settings/nav/types";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

type SettingsNavGroupProps = {
  group: SettingsNavGroupModel;
  pathname: string;
};

export function SettingsNavGroup({ group, pathname }: SettingsNavGroupProps) {
  return (
    <SidebarGroup className="gap-0.5 px-2 py-1.5">
      <SidebarGroupLabel
        title={group.label}
        className="min-h-7 h-auto py-1 break-words whitespace-normal leading-snug text-sidebar-foreground/70"
      >
        {group.label}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          {group.links.map((link) => (
            <SidebarMenuItem key={link.id}>
              <SidebarMenuButton
                isActive={pathname === link.to}
                className="min-h-11 h-auto py-2 xl:min-h-8 xl:h-auto xl:py-1.5 text-sm [&>span:last-child]:whitespace-normal"
                render={<Link to={link.to} />}
              >
                <link.icon aria-hidden="true" />
                <span
                  title={link.label}
                  className="line-clamp-2 min-w-0 flex-1 break-words leading-snug"
                >
                  {link.label}
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
