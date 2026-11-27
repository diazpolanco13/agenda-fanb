import { useLocation, useNavigate } from "@tanstack/react-router";
import {
  CircleCheck,
  House,
  Inbox,
  type LucideIcon,
  Mail,
  Mic,
  ScrollText,
  Shield,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { usePendingInvitations } from "@/hooks/queries/invitation/use-pending-invitations";
import useGetNotifications from "@/hooks/queries/notification/use-get-notifications";
import useGetAssignedTasks from "@/hooks/queries/task/use-get-assigned-tasks";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { cn } from "@/lib/cn";

type NavItem = {
  title: string;
  icon: LucideIcon;
  url: string;
  count?: number;
  emphasizeCount?: boolean;
};

export function NavMain() {
  const { t } = useTranslation();
  const { data: workspace } = useActiveWorkspace();
  const navigate = useNavigate();
  const pathname = useLocation({
    select: (location) => location.pathname.replace(/\/+$/, ""),
  });
  const routeWorkspaceId = pathname.match(
    /^\/dashboard\/workspace\/([^/]+)/,
  )?.[1];
  const workspaceId = routeWorkspaceId ?? workspace?.id;
  const homeUrl = workspaceId ? `/dashboard/workspace/${workspaceId}` : "";
  const isOnMyTasks = Boolean(homeUrl && pathname === `${homeUrl}/my-tasks`);
  const { data: invitations = [] } = usePendingInvitations();
  const { data: notifications = [] } = useGetNotifications(workspaceId);
  const { data: assignedTasks } = useGetAssignedTasks(
    workspaceId,
    true,
    undefined,
    !isOnMyTasks,
  );

  if (!workspaceId) return null;
  const unreadCount = notifications.filter(
    (notification) => !notification.isRead,
  ).length;

  const navItems: NavItem[] = [
    { title: t("navigation:sidebar.home"), icon: House, url: homeUrl },
    {
      title: t("navigation:sidebar.inbox"),
      icon: Inbox,
      url: `${homeUrl}/inbox`,
      count: unreadCount,
      emphasizeCount: true,
    },
    {
      title: t("navigation:sidebar.myTasks"),
      icon: CircleCheck,
      url: `${homeUrl}/my-tasks`,
      count: assignedTasks?.total,
    },
    {
      title: t("navigation:sidebar.orders", { defaultValue: "Órdenes" }),
      icon: ScrollText,
      url: `${homeUrl}/ordenes`,
    },
    {
      title: t("navigation:sidebar.byUnit", { defaultValue: "Por unidad" }),
      icon: Shield,
      url: `${homeUrl}/unidades`,
    },
    {
      title: t("navigation:sidebar.fromSpeech"),
      icon: Mic,
      url: `${homeUrl}/discurso`,
    },
    {
      title: t("navigation:sidebar.members"),
      icon: Users,
      url: `${homeUrl}/members`,
    },
  ];

  // Invitations to other workspaces only matter while one is waiting.
  if (invitations.length > 0) {
    navItems.push({
      title: t("navigation:sidebar.invitations"),
      icon: Mail,
      url: "/dashboard/invitations",
      count: invitations.length,
      emphasizeCount: true,
    });
  }

  return (
    <SidebarGroup className="gap-1 px-2.5 py-2">
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          {navItems.map((item) => (
            <SidebarMenuItem key={item.url}>
              <SidebarMenuButton
                tooltip={item.title}
                isActive={pathname === item.url}
                size="default"
                className="min-h-11 h-auto py-2 px-2.5 xl:min-h-8.5 xl:h-8.5 xl:py-1.5 text-sm"
                onClick={() => navigate({ to: item.url })}
              >
                <item.icon className="stroke-[1.75]" aria-hidden="true" />
                <span>{item.title}</span>
                {item.count ? (
                  <span
                    className={cn(
                      "ml-auto flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] tabular-nums",
                      item.emphasizeCount
                        ? "bg-primary/12 font-medium text-primary"
                        : "font-normal text-muted-foreground/80",
                    )}
                  >
                    {item.count > 99 ? "99+" : item.count}
                  </span>
                ) : null}
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
