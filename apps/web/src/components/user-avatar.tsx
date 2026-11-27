import { useNavigate } from "@tanstack/react-router";
import { LogOut, Settings, LogOutIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useShortcut } from "@/lib/shortcuts/use-shortcut";
import { useAuth } from "@/components/providers/auth-provider/hooks/use-auth";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { Separator } from "@/components/ui/separator";
import useSignOut from "@/hooks/mutations/use-sign-out";
import useGetConfig from "@/hooks/queries/config/use-get-config";
import { toast } from "@/lib/toast";
import useProjectStore from "@/store/project";

export function UserAvatar() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: config } = useGetConfig();
  const { mutateAsync: signOut, isPending } = useSignOut(
    config?.customOAuthLogoutUrl,
  );
  const { setProject } = useProjectStore();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try {
      await signOut();
      setProject(undefined);
      toast.success(t("navigation:userMenu.signedOutSuccess"), {
        icon: LogOutIcon,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("navigation:userMenu.signOutFailed"),
      );
    }
  };

  useShortcut("logOut", () => void handleSignOut(), { enabled: Boolean(user) });

  if (!user) {
    return null;
  }

  const handleSettings = () => {
    navigate({ to: "/dashboard/settings/account/information" });
  };

  const displayName = user.name || user.email || "";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-md p-0 hover:bg-sidebar-accent/70"
        >
          <PersonaFoto
            userId={user.id}
            name={displayName}
            image={user.image}
            size="md"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52 p-0" side="bottom" align="start">
        <div className="px-2.5 py-2">
          <div className="flex items-center gap-2 text-left text-sm">
            <PersonaFoto
              userId={user.id}
              name={displayName}
              image={user.image}
              size="sm"
              className="size-7"
            />
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">
                {user.name || t("navigation:userMenu.unnamedUser")}
              </span>
              {user.email && (
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              )}
            </div>
          </div>
        </div>

        <Separator />

        <div className="p-0.5">
          <DropdownMenuItem
            onClick={handleSettings}
            className="h-7 gap-2 px-2 text-sm font-normal"
          >
            <Settings className="size-3.5" />
            {t("navigation:userMenu.settings")}
          </DropdownMenuItem>
        </div>

        <DropdownMenuSeparator />

        <div className="p-0.5">
          <DropdownMenuItem
            onClick={handleSignOut}
            disabled={isPending}
            className="h-7 gap-2 px-2 text-sm font-normal"
          >
            <LogOut className="size-3.5" />
            {isPending
              ? t("navigation:userMenu.signingOut")
              : t("navigation:userMenu.logOut")}
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
