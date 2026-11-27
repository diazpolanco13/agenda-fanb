import { ShortcutKeys } from "@/components/shortcuts/shortcut-keys";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Layout from "@/components/common/layout";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { cn } from "@/lib/cn";

type WorkspaceLayoutProps = {
  title: string;
  headerActions?: ReactNode;
  hideBreadcrumbBelowXl?: boolean;
  children: ReactNode;
  onCreateProject?: () => void;
  className?: string;
};

export default function WorkspaceLayout({
  title,
  headerActions,
  hideBreadcrumbBelowXl = false,
  children,
  className,
}: WorkspaceLayoutProps) {
  const { t } = useTranslation();
  const { data: workspace } = useActiveWorkspace();
  const workspaceCrumbClass = headerActions
    ? "hidden min-w-0 xl:inline-flex"
    : "hidden min-w-0 sm:inline-flex";
  const workspaceSepClass = headerActions
    ? "hidden xl:block"
    : "hidden sm:block";

  return (
    <>
      <Layout.Header>
        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <SidebarTrigger className="-ml-1 size-11 xl:size-7" />
                </TooltipTrigger>
                <TooltipContent>
                  <p className="flex items-center gap-2 text-[10px]">
                    {t("navigation:settingsLayout.toggleSidebar")}
                    <ShortcutKeys id="toggleSidebar" />
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <div
              className={cn(
                "mx-1.5 h-4 w-px shrink-0 bg-border/80",
                hideBreadcrumbBelowXl && "hidden xl:block",
              )}
            />
            <Breadcrumb
              className={cn(
                "flex min-w-0 items-center gap-1 text-xs",
                hideBreadcrumbBelowXl && "hidden xl:flex",
              )}
            >
              <BreadcrumbList className="min-w-0 flex-nowrap">
                {workspace?.name && (
                  <>
                    {/* The page title alone identifies the page on phones. */}
                    <BreadcrumbItem className={workspaceCrumbClass}>
                      <BreadcrumbLink
                        render={
                          <Link
                            to="/dashboard/workspace/$workspaceId"
                            params={{ workspaceId: workspace.id }}
                          />
                        }
                        className="inline-flex min-h-11 min-w-0 items-center truncate xl:min-h-0"
                      >
                        <span className="text-xs font-normal text-card-foreground">
                          {workspace.name}
                        </span>
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className={workspaceSepClass} />
                  </>
                )}
                <BreadcrumbItem className="min-w-0">
                  <span className="truncate text-xs font-normal text-card-foreground">
                    {title}
                  </span>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <div
            className={cn(
              "flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-1.5",
              className,
            )}
          >
            {headerActions}
          </div>
        </div>
      </Layout.Header>
      <Layout.Content>{children}</Layout.Content>
    </>
  );
}
