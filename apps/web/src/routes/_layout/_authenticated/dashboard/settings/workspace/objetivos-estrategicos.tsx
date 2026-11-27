import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import PageTitle from "@/components/page-title";
import { ObjetivosEstrategicosSettings } from "@/components/settings/catalogos/objetivos-estrategicos-settings";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/workspace/objetivos-estrategicos",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle
        title={t("settings:workspaceObjetivosEstrategicos.pageTitle")}
      />
      <ObjetivosEstrategicosSettings />
    </>
  );
}
