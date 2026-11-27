import { Loader2, Lock } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChangePasswordDialog } from "@/components/account/change-password/change-password-dialog";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useCurrentUser } from "@/hooks/queries/user/use-current-user";
import useListAccounts from "@/hooks/queries/use-list-accounts";

export function ChangePasswordSettings() {
  const { t } = useTranslation();
  const { data: accounts, isLoading, isError } = useListAccounts();
  const [open, setOpen] = useState(false);
  const { data: currentUser } = useCurrentUser();
  const queryClient = useQueryClient();
  const mustChange = Boolean(currentUser?.debeCambiarContrasena);
  useEffect(() => {
    if (mustChange) setOpen(true);
  }, [mustChange]);
  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next)
      void queryClient.invalidateQueries({ queryKey: ["current-user"] });
  };
  const hasPassword =
    accounts?.some((account) => account.providerId === "credential") ?? false;

  return (
    <SettingsSection title={t("settings:securityPage.sectionTitle")}>
      {mustChange ? (
        <Alert variant="warning" className="mb-3">
          <AlertDescription>
            {t("settings:securityPage.mustChange", {
              defaultValue:
                "Un administrador le asignó una contraseña temporal. Cámbiela para continuar.",
            })}
          </AlertDescription>
        </Alert>
      ) : null}
      <SettingsCard>
        {isLoading ? (
          <SettingsRow
            icon={<Lock />}
            title={t("settings:securityPage.passwordTitle")}
          >
            <Loader2
              aria-hidden="true"
              className="size-4 animate-spin text-muted-foreground"
            />
          </SettingsRow>
        ) : isError ? (
          <SettingsRow
            icon={<Lock />}
            title={t("settings:securityPage.passwordTitle")}
            description={
              <span className="text-destructive">
                {t("common:error.messages.unknown")}
              </span>
            }
          />
        ) : hasPassword ? (
          <SettingsRow
            icon={<Lock />}
            title={t("settings:securityPage.passwordTitle")}
            description={t("settings:securityPage.passwordHint")}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 xl:min-h-8"
              onClick={() => setOpen(true)}
            >
              {t("settings:securityPage.changePassword")}
            </Button>
          </SettingsRow>
        ) : (
          <SettingsRow
            icon={<Lock />}
            title={t("settings:securityPage.noPassword.title")}
            description={t("settings:securityPage.noPassword.description")}
          />
        )}
      </SettingsCard>
      {hasPassword ? (
        <ChangePasswordDialog open={open} onOpenChange={handleOpenChange} />
      ) : null}
    </SettingsSection>
  );
}
