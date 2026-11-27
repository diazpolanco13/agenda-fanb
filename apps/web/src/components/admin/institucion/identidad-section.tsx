import { Landmark, Trash2Icon, UploadIcon } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminInstitucionPayload } from "@/fetchers/admin/institucion";
import {
  useDeleteAdminInstitucionLogo,
  useUpdateAdminInstitucion,
  useUploadAdminInstitucionLogo,
} from "@/hooks/mutations/admin/use-admin-institucion";
import { TimezoneSelect } from "./timezone-select";

type Props = {
  identidad: AdminInstitucionPayload["identidad"];
};

export function IdentidadSection({ identidad }: Props) {
  const baseId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const update = useUpdateAdminInstitucion();
  const uploadLogo = useUploadAdminInstitucionLogo();
  const deleteLogo = useDeleteAdminInstitucionLogo();

  const [nombreInstitucion, setNombreInstitucion] = useState(
    identidad.nombreInstitucion,
  );
  const [nombreApp, setNombreApp] = useState(identidad.nombreApp);
  const [marcaCorta, setMarcaCorta] = useState(identidad.marcaCorta);
  const [subtitulo, setSubtitulo] = useState(identidad.subtitulo);
  const [pie, setPie] = useState(identidad.pie);
  const [logoUrl, setLogoUrl] = useState(identidad.logoUrl);
  const [zonaHoraria, setZonaHoraria] = useState(identidad.zonaHoraria);

  useEffect(() => {
    setNombreInstitucion(identidad.nombreInstitucion);
    setNombreApp(identidad.nombreApp);
    setMarcaCorta(identidad.marcaCorta);
    setSubtitulo(identidad.subtitulo);
    setPie(identidad.pie);
    setLogoUrl(identidad.logoUrl);
    setZonaHoraria(identidad.zonaHoraria);
  }, [identidad]);

  const dirty =
    nombreInstitucion.trim() !== identidad.nombreInstitucion ||
    nombreApp.trim() !== identidad.nombreApp ||
    marcaCorta.trim() !== identidad.marcaCorta ||
    subtitulo.trim() !== identidad.subtitulo ||
    pie.trim() !== identidad.pie ||
    logoUrl.trim() !== identidad.logoUrl ||
    zonaHoraria.trim() !== identidad.zonaHoraria;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({
      identidad: {
        nombreInstitucion: nombreInstitucion.trim(),
        nombreApp: nombreApp.trim(),
        marcaCorta: marcaCorta.trim(),
        subtitulo: subtitulo.trim(),
        pie: pie.trim(),
        logoUrl: logoUrl.trim(),
        zonaHoraria: zonaHoraria.trim(),
      },
    });
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    uploadLogo.mutate(file);
  };

  return (
    <SettingsSection
      title="Identidad institucional"
      description="Textos y emblema mostrados en el inicio de sesión, barra lateral y títulos de la aplicación."
    >
      <form onSubmit={handleSubmit}>
        <SettingsCard>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-nombre`}>
                Nombre de la institución
              </Label>
            }
          >
            <Input
              id={`${baseId}-nombre`}
              value={nombreInstitucion}
              maxLength={200}
              placeholder="Ej. Organización o ministerio"
              className="w-full sm:w-96 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setNombreInstitucion(e.target.value)}
            />
          </SettingsRow>

          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-app`}>Nombre de la aplicación</Label>
            }
          >
            <Input
              id={`${baseId}-app`}
              value={nombreApp}
              maxLength={120}
              placeholder="Agenda"
              className="w-full sm:w-96 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setNombreApp(e.target.value)}
            />
          </SettingsRow>

          <SettingsRow
            stack
            title={<Label htmlFor={`${baseId}-marca`}>Marca corta</Label>}
            description="Etiqueta superior junto al logo en la barra lateral."
          >
            <Input
              id={`${baseId}-marca`}
              value={marcaCorta}
              maxLength={60}
              placeholder="Agenda"
              className="w-full sm:w-72 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setMarcaCorta(e.target.value)}
            />
          </SettingsRow>

          <SettingsRow
            stack
            title={<Label htmlFor={`${baseId}-subtitulo`}>Subtítulo</Label>}
            description="Texto secundario en el panel de acceso."
          >
            <Input
              id={`${baseId}-subtitulo`}
              value={subtitulo}
              maxLength={240}
              className="w-full sm:w-96 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setSubtitulo(e.target.value)}
            />
          </SettingsRow>

          <SettingsRow
            stack
            title={<Label htmlFor={`${baseId}-pie`}>Pie de página</Label>}
            description="Línea inferior en pantallas de acceso."
          >
            <Input
              id={`${baseId}-pie`}
              value={pie}
              maxLength={240}
              placeholder="Uso oficial"
              className="w-full sm:w-96 [&_input]:min-h-11 xl:[&_input]:min-h-8"
              onChange={(e) => setPie(e.target.value)}
            />
          </SettingsRow>

          <SettingsRow
            stack
            title="Logo o escudo institucional"
            description="Se almacena en S3 y se muestra en el acceso, despacho y actas PDF."
          >
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/30 p-1">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="Vista previa del logo institucional"
                    className="size-full object-contain"
                  />
                ) : (
                  <Landmark
                    className="size-6 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  handleFileChange(file);
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 xl:min-h-8"
                disabled={uploadLogo.isPending}
                onClick={() => fileRef.current?.click()}
              >
                <UploadIcon className="size-3.5" aria-hidden="true" />
                {uploadLogo.isPending ? "Subiendo..." : "Subir imagen"}
              </Button>
              {logoUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 xl:min-h-8"
                  disabled={deleteLogo.isPending}
                  onClick={() => deleteLogo.mutate()}
                >
                  <Trash2Icon className="size-3.5" aria-hidden="true" />
                  Quitar
                </Button>
              ) : null}
            </div>
          </SettingsRow>

          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-tz`}>
                Zona horaria institucional (IANA)
              </Label>
            }
            description="Referencia por defecto para folios, actas PDF, cortes de día, resumen ejecutivo y preferencias web."
          >
            <TimezoneSelect
              id={`${baseId}-tz`}
              value={zonaHoraria}
              ariaLabel="Zona horaria institucional"
              className="min-h-11 w-full sm:w-96 xl:min-h-8"
              onChange={setZonaHoraria}
            />
          </SettingsRow>

          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-logo-url`}>Ruta/URL del logo</Label>
            }
          >
            <div className="flex w-full items-center gap-2 sm:w-96">
              <Input
                id={`${baseId}-logo-url`}
                value={logoUrl}
                maxLength={500}
                placeholder="/marca/... o /api/institucion/logo"
                className="flex-1 [&_input]:min-h-11 xl:[&_input]:min-h-8"
                onChange={(e) => setLogoUrl(e.target.value)}
              />
              <Button
                type="submit"
                size="sm"
                className="min-h-11 xl:min-h-8"
                disabled={!dirty || update.isPending}
              >
                {update.isPending ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </SettingsRow>
        </SettingsCard>
      </form>
    </SettingsSection>
  );
}
