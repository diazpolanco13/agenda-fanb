import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import PageTitle from "@/components/page-title";
import { EjesAccionSettings } from "@/components/settings/catalogos/ejes-accion-settings";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/workspace/ejes-accion",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle title={t("settings:workspaceEjesAccion.pageTitle")} />
      <EjesAccionSettings />
    </>
  );
}
