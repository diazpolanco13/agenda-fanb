import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import PageTitle from "@/components/page-title";
import { EstadosAvanceSettings } from "@/components/settings/catalogos/estados-avance-settings";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/workspace/estados-avance",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle title={t("settings:workspaceEstadosAvance.pageTitle")} />
      <EstadosAvanceSettings />
    </>
  );
}
