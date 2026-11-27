import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import InstitucionPanel from "@/components/admin/institucion/institucion-panel";
import PageTitle from "@/components/page-title";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/admin/institucion",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();

  return (
    <>
      <PageTitle title={t("settings:adminInstitucion.title")} />
      <InstitucionPanel />
    </>
  );
}
