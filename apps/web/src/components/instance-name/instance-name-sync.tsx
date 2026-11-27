import { useEffect } from "react";
import useGetConfig from "@/hooks/queries/config/use-get-config";
import { useInstanceNameStore } from "@/store/instance-name";
import {
  applyAccessibilityToDocument,
  writeInstitutionalHighContrastDefault,
} from "@/lib/accessibility";
import { useInstitucionStore } from "@/store/institucion";
import { useUserPreferencesStore } from "@/store/user-preferences";

/** Keeps the page title suffix and public institutional branding in sync with config. */
export function InstanceNameSync() {
  const { data: config } = useGetConfig();
  const setInstanceName = useInstanceNameStore(
    (state) => state.setInstanceName,
  );
  const setInstitucion = useInstitucionStore((state) => state.setInstitucion);

  const institucion = config?.institucion;
  const effectiveTitleName =
    institucion?.nombreApp?.trim() || config?.instanceName?.trim() || "Agenda";

  useEffect(() => {
    setInstanceName(effectiveTitleName);
  }, [effectiveTitleName, setInstanceName]);

  useEffect(() => {
    if (institucion) {
      setInstitucion(institucion);
      if (typeof institucion.altoContrastePorDefecto === "boolean") {
        writeInstitutionalHighContrastDefault(
          institucion.altoContrastePorDefecto,
        );
        const { fontScale, highContrast, reduceMotion } =
          useUserPreferencesStore.getState();
        applyAccessibilityToDocument({ fontScale, highContrast, reduceMotion });
      }
    }
  }, [institucion, setInstitucion]);

  return null;
}
