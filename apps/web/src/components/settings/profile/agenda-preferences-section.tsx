import { Link } from "@tanstack/react-router";
import { ArrowRightIcon, BellIcon, ClockIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { ThemePicker } from "@/components/account/theme-picker";
import { LanguageRow } from "@/components/settings/preferences/language-row";
import { NtfyNotificationsSection } from "@/components/settings/profile/ntfy-notifications-section";
import { WebPushNotificationsSection } from "@/components/settings/profile/webpush-notifications-section";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AGENDA_TIMEZONE_STORAGE_KEY,
  DEFAULT_FALLBACK_TIMEZONE,
  formatTimeZoneOptionLabel,
  getAvailableIanaTimeZones,
  isValidIanaTimeZone,
} from "@/lib/timezone";
import { useInstitucionStore } from "@/store/institucion";
import { useUserPreferencesStore } from "@/store/user-preferences";

export { AGENDA_TIMEZONE_STORAGE_KEY };
export const DEFAULT_AGENDA_TIMEZONE = DEFAULT_FALLBACK_TIMEZONE;

function readSavedTimezone(): string | null {
  try {
    const saved = window.localStorage.getItem(AGENDA_TIMEZONE_STORAGE_KEY);
    if (saved && isValidIanaTimeZone(saved)) {
      return saved.trim();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Preferencias personales exclusivas de AGENDA (idioma, tema, zona horaria y avisos).
 */
export function AgendaPreferencesSection() {
  const theme = useUserPreferencesStore((state) => state.theme);
  const setTheme = useUserPreferencesStore((state) => state.setTheme);
  const institucionTz = useInstitucionStore((state) => state.zonaHoraria);
  const defaultTimezone = isValidIanaTimeZone(institucionTz)
    ? institucionTz.trim()
    : DEFAULT_AGENDA_TIMEZONE;

  const [savedTimezone, setSavedTimezone] = useState<string | null>(
    readSavedTimezone,
  );
  const timezone = savedTimezone ?? defaultTimezone;

  const timezoneOptions = useMemo(
    () =>
      getAvailableIanaTimeZones(timezone).map((value) => ({
        value,
        label: formatTimeZoneOptionLabel(value),
      })),
    [timezone],
  );

  const selectedTimezoneLabel =
    timezoneOptions.find((item) => item.value === timezone)?.label ??
    formatTimeZoneOptionLabel(timezone);

  const handleTimezoneChange = (nextTimezone: string | null) => {
    if (!nextTimezone) return;
    setSavedTimezone(nextTimezone);
    try {
      window.localStorage.setItem(AGENDA_TIMEZONE_STORAGE_KEY, nextTimezone);
    } catch {
      return;
    }
  };

  return (
    <>
      <SettingsSection
        title="Preferencias de AGENDA"
        description="Ajustes personales de la plataforma. No modifican tu ficha oficial en SIGEFANB."
      >
        <SettingsCard className="border-border/80">
          <LanguageRow />

          <SettingsRow
            stack
            icon={<ClockIcon className="size-4" aria-hidden="true" />}
            title="Zona horaria"
            description="Referencia horaria para actividades, reuniones y vencimientos de acuerdos."
          >
            <Select value={timezone} onValueChange={handleTimezoneChange}>
              <SelectTrigger
                size="sm"
                className="min-h-11 w-full sm:w-56 xl:min-h-8"
                aria-label="Zona horaria"
                title={selectedTimezoneLabel}
              >
                <SelectValue>{selectedTimezoneLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {timezoneOptions.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>

          <div className="space-y-3 px-4 py-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-foreground">Tema</p>
              <p className="text-xs text-muted-foreground">
                Apariencia visual de AGENDA en este dispositivo.
              </p>
            </div>
            <ThemePicker value={theme} onChange={setTheme} />
          </div>

          <SettingsRow
            stack
            icon={<BellIcon className="size-4" aria-hidden="true" />}
            title="Notificaciones"
            description="Configura recordatorios de plazos, menciones y canales institucionales."
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 xl:min-h-8"
              render={<Link to="/dashboard/settings/account/notifications" />}
            >
              Configurar notificaciones
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </Button>
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <WebPushNotificationsSection />
      <NtfyNotificationsSection />
    </>
  );
}
