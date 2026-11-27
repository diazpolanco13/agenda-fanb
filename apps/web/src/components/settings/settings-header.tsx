import { ShortcutKeys } from "@/components/shortcuts/shortcut-keys";
import { useTranslation } from "react-i18next";
import type { SettingsBreadcrumb } from "@/components/settings/nav/get-settings-breadcrumb";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type SettingsHeaderProps = {
  breadcrumb: SettingsBreadcrumb | null;
};

export function SettingsHeader({ breadcrumb }: SettingsHeaderProps) {
  const { t } = useTranslation();

  return (
    <header className="flex min-h-12 xl:h-11 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-3 py-1.5 xl:py-2">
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
      <div className="mx-1.5 h-4 w-px shrink-0 bg-border/80" />
      <Breadcrumb className="min-w-0 text-xs">
        <BreadcrumbList className="flex-nowrap text-xs">
          <BreadcrumbItem className="min-w-0">
            <span
              title={breadcrumb?.section ?? t("navigation:page.settingsTitle")}
              className="truncate font-normal text-muted-foreground"
            >
              {breadcrumb?.section ?? t("navigation:page.settingsTitle")}
            </span>
          </BreadcrumbItem>
          {breadcrumb ? (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage
                  title={breadcrumb.page}
                  className="truncate text-xs font-normal text-card-foreground"
                >
                  {breadcrumb.page}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </>
          ) : null}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  );
}
