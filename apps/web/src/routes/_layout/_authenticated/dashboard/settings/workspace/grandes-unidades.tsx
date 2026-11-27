import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import PageTitle from "@/components/page-title";
import { GrandesUnidadesSettings } from "@/components/settings/catalogos/grandes-unidades-settings";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/workspace/grandes-unidades",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle title={t("settings:workspaceGrandesUnidades.pageTitle")} />
      <GrandesUnidadesSettings />
    </>
  );
}
