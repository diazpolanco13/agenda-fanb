import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AuthPage } from "@/components/auth/auth-page";
import { Button } from "@/components/ui/button";
import { useInvitacionesPorCorreo } from "@/hooks/use-alta-usuarios-access";

export function OnboardingRestricted() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const invitacionesPorCorreo = useInvitacionesPorCorreo();

  return (
    <AuthPage
      title={t("auth:onboarding.restrictedTitle")}
      description={t("auth:onboarding.restrictedSubtitle")}
    >
      {invitacionesPorCorreo ? (
        <Button
          size="lg"
          variant="outline"
          className="w-full"
          onClick={() => navigate({ to: "/invitations" })}
        >
          {t("auth:onboarding.restrictedCheckInvitations")}
        </Button>
      ) : null}
    </AuthPage>
  );
}
