import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ShieldAlert, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLeaveSettings } from "@/components/settings/nav/use-leave-settings";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsPage } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";

export function AdminAccessDenied() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigate = useNavigate();
  const leaveSettings = useLeaveSettings();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.history.back();
      return;
    }
    if (leaveSettings) {
      leaveSettings();
      return;
    }
    void navigate({ to: "/dashboard/settings/account/information" });
  };

  return (
    <SettingsPage
      title={t("settings:administration")}
      description={t("settings:adminAccessDenied.title")}
    >
      <SettingsCard>
        <div
          role="alert"
          className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
              <ShieldAlert className="size-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                {t("settings:adminAccessDenied.title")}
              </h2>
              <p className="text-sm text-foreground/90">
                {t("settings:adminAccessDenied.description")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("settings:adminAccessDenied.workspaceHint")}
              </p>
            </div>
          </div>

          <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
            <Button
              type="button"
              onClick={handleBack}
              className="min-h-11 xl:min-h-9"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("settings:adminAccessDenied.backButton")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 xl:min-h-9"
              render={<Link to="/dashboard/settings/account/information" />}
            >
              <User className="size-4" aria-hidden="true" />
              {t("settings:adminAccessDenied.profileButton")}
            </Button>
          </div>
        </div>
      </SettingsCard>
    </SettingsPage>
  );
}
