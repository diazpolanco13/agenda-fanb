import { useTranslation } from "react-i18next";
import { DirectoryErrorRow } from "@/components/admin/directory/directory-error-row";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsPage } from "@/components/settings/settings-page";
import { SettingsRowsSkeleton } from "@/components/settings/settings-rows-skeleton";
import { useAdminInstitucion } from "@/hooks/queries/admin/use-admin-institucion";
import { AjustesAvanzadosSection } from "./ajustes-avanzados-section";
import { AltaUsuariosSection } from "./alta-usuarios-section";
import { DiscursoPromptSection } from "./discurso-prompt-section";
import { EscalamientoSection } from "./escalamiento-section";
import { GradosCatalogoSection } from "./grados-catalogo-section";
import { IdentidadSection } from "./identidad-section";
import { MembreteSection } from "./membrete-section";
import { ParteDiarioSection } from "./parte-diario-section";
import { SigefanbSyncSection } from "./sigefanb-sync-section";

export default function InstitucionPanel() {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useAdminInstitucion();

  return (
    <SettingsPage title={t("settings:adminInstitucion.title")}>
      {isError ? (
        <SettingsCard>
          <DirectoryErrorRow
            message={t("settings:adminInstitucion.loadError")}
            retryLabel={t("settings:adminUsers.retry")}
            onRetry={() => refetch()}
          />
        </SettingsCard>
      ) : null}

      {isLoading ? (
        <SettingsCard aria-busy="true">
          <SettingsRowsSkeleton rows={6} />
        </SettingsCard>
      ) : null}

      {data ? (
        <div className="space-y-8">
          <IdentidadSection identidad={data.identidad} />
          <MembreteSection membrete={data.membrete} />
          <EscalamientoSection
            escalamiento={data.escalamiento}
            rolesDisponibles={data.rolesDisponibles}
          />
          <ParteDiarioSection parteDiario={data.parteDiario} />
          <SigefanbSyncSection sigefanbSync={data.sigefanbSync} />
          <DiscursoPromptSection discurso={data.discurso} />
          <AltaUsuariosSection
            altaUsuarios={data.altaUsuarios}
            espaciosDisponibles={data.espaciosDisponibles}
          />
          <GradosCatalogoSection grados={data.grados} />
          <AjustesAvanzadosSection ajustes={data.ajustes} />
        </div>
      ) : null}
    </SettingsPage>
  );
}
