import type React from "react";
import { type ReactNode, useEffect, useState } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { DemoAlert } from "@/components/demo-alert";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { isDemoMode } from "@/constants/urls";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useUserPreferencesEffects } from "@/hooks/use-user-preferences-effects";
import { cn } from "@/lib/cn";
import { useBackgroundStore } from "@/store/background";
import { useUserPreferencesStore } from "@/store/user-preferences";
import { hasShellEntered, markShellEntered } from "./shell-entered";
import { useShellReveal } from "./use-shell-reveal";

type LayoutProps = {
  children: ReactNode;
  className?: string;
};

type HeaderProps = {
  children: ReactNode;
  className?: string;
};

type ContentProps = {
  children: ReactNode;
  className?: string;
};

function LayoutHeader({ children, className }: HeaderProps) {
  return (
    <header
      className={cn(
        "flex min-h-12 xl:min-h-11 shrink-0 gap-2 transition-[width,height] ease-in-out group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-9 border-b border-border/60 bg-background px-3 py-1.5 xl:py-2",
        className,
      )}
    >
      {children}
    </header>
  );
}

function LayoutContent({ children, className }: ContentProps) {
  return (
    <div className={cn("flex-1 min-h-0", className)}>
      <div className="h-full">{children}</div>
    </div>
  );
}

function Layout({ children, className }: LayoutProps) {
  const { sidebarDefaultOpen } = useUserPreferencesStore();
  const { background } = useBackgroundStore();
  const [isEntering] = useState(() => !hasShellEntered());
  const { data: workspace } = useActiveWorkspace();
  const isRevealed = useShellReveal(isEntering, !!workspace);

  useUserPreferencesEffects();

  useEffect(markShellEntered, []);

  return (
    <div
      className={cn(
        "flex w-full bg-background",
        isEntering && (isRevealed ? "shell-reveal" : "shell-pending"),
      )}
    >
      <SidebarProvider
        defaultOpen={sidebarDefaultOpen}
        className="[--agenda-sidebar-width:14.25rem] lg:[--agenda-sidebar-width:15rem] xl:[--agenda-sidebar-width:18rem]"
        style={
          {
            "--sidebar-width": "var(--agenda-sidebar-width, 18rem)",
            "--header-height": "calc(var(--spacing) * 12)",
          } as React.CSSProperties
        }
      >
        <AppSidebar />
        <SidebarInset
          className={cn(
            "@container/main m-0 md:m-2 flex flex-1 flex-col overflow-auto md:rounded-xl md:border md:border-border/70 bg-background",
            {
              "before:content-[''] before:absolute before:inset-0 before:bg-cover before:bg-center before:bg-(image:--bg) before:pointer-events-none":
                background,
            },
            className,
          )}
          style={{
            // @ts-expect-error variables are not typed by React
            "--bg": `url(${background})`,
          }}
        >
          {isDemoMode && <DemoAlert />}
          {children}
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}

Layout.Header = LayoutHeader;
Layout.Content = LayoutContent;

export default Layout;
