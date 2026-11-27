import { Link } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  IdCardIcon,
  InfoIcon,
  Loader2Icon,
  LockIcon,
  RefreshCwIcon,
  SearchIcon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SigefanbPersonaCard } from "@/components/admin/user-management/sigefanb-persona-card";
import useAuth from "@/components/providers/auth-provider/hooks/use-auth";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsSection } from "@/components/settings/settings-section";
import { SigefanbPersonSearch } from "@/components/sigefanb/sigefanb-person-search";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  obtenerPersonalSigefanb,
  type SigefanbPersonalItem,
} from "@/fetchers/sigefanb";
import useLinkAdminUserSigefanb from "@/hooks/mutations/admin/use-link-admin-user-sigefanb";
import useAdminAccess from "@/hooks/queries/admin/use-admin-access";
import { useSyncSigefanbProfile } from "@/hooks/queries/user/use-current-user";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { HttpError } from "@/lib/http-error";
import {
  componentLogo,
  deriveMilitaryCategory,
  formatGradoCorto,
  maskCedulaDotted,
  normalizeCedulaInput,
  rankInsignia,
} from "@/lib/military-assets";
import type { MilitarProfile } from "@/types/user";
import {
  DEMO_MILITAR_PREVIEW,
  hasAdminUserRole,
} from "./military-profile-helpers";

type SigefanbReadonlySectionProps = {
  userId?: string;
  militar: MilitarProfile | null;
  userRole?: string | null;
  isDemo?: boolean;
  isLoading?: boolean;
};

type LookupAlert = {
  variant: "error" | "warning";
  message: string;
};

function ReadonlyField({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="space-y-1 px-4 py-3.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div
        className={cn(
          "text-sm font-medium text-foreground",
          mono && "font-mono",
        )}
      >
        {value}
      </div>
    </div>
  );
}

/**
 * Sección oficial de datos SIGEFANB en modo de solo lectura.
 */
export function SigefanbReadonlySection({
  userId,
  militar,
  userRole,
  isDemo = false,
  isLoading = false,
}: SigefanbReadonlySectionProps) {
  const { t } = useTranslation();
  const { user: authUser } = useAuth();
  const syncMutation = useSyncSigefanbProfile();
  const linkMutation = useLinkAdminUserSigefanb();
  const { can } = useAdminAccess();
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [selectedPerson, setSelectedPerson] =
    useState<SigefanbPersonalItem | null>(null);
  const [selectedHasRawCedula, setSelectedHasRawCedula] = useState(false);
  const [nacionalidad, setNacionalidad] = useState<"V" | "E">("V");
  const [cedulaInput, setCedulaInput] = useState("");
  const [cedulaInvalid, setCedulaInvalid] = useState(false);
  const [isConsulting, setIsConsulting] = useState(false);
  const [lookupAlert, setLookupAlert] = useState<LookupAlert | null>(null);

  const effectiveUserId = userId ?? authUser?.id ?? null;
  const canAdminLink = can("users:update") || hasAdminUserRole(userRole);

  const resetLinkDialogState = () => {
    setSelectedPerson(null);
    setSelectedHasRawCedula(false);
    setNacionalidad("V");
    setCedulaInput("");
    setCedulaInvalid(false);
    setIsConsulting(false);
    setLookupAlert(null);
  };

  const handleConsultCedula = async () => {
    const normalized = normalizeCedulaInput(cedulaInput.trim());
    if (!normalized) {
      setCedulaInvalid(true);
      setLookupAlert(null);
      return;
    }

    setCedulaInvalid(false);
    setLookupAlert(null);
    setIsConsulting(true);

    try {
      const result = await obtenerPersonalSigefanb(normalized);
      if (!result) {
        setSelectedPerson(null);
        setSelectedHasRawCedula(false);
        setLookupAlert({
          variant: "warning",
          message: t("settings:adminUsers.create.notFound"),
        });
        return;
      }
      const resolvedNac = result.nacionalidad === "E" ? "E" : nacionalidad;
      setSelectedPerson({
        ...result,
        nacionalidad: resolvedNac,
      });
      setSelectedHasRawCedula(true);
    } catch (error) {
      const isUnavailable = error instanceof HttpError && error.status === 503;
      setLookupAlert({
        variant: "error",
        message: isUnavailable
          ? t("settings:adminUsers.create.sigefanbUnavailable")
          : error instanceof Error && error.message
            ? error.message
            : t("settings:adminUsers.create.sigefanbUnavailable"),
      });
    } finally {
      setIsConsulting(false);
    }
  };

  const isSelectedLinkedToOther = Boolean(
    selectedPerson?.tieneCuentaAgenda &&
    selectedPerson.agendaUserId &&
    selectedPerson.agendaUserId !== effectiveUserId,
  );

  const handleLinkSelf = async () => {
    if (!effectiveUserId || !selectedPerson || isSelectedLinkedToOther) {
      return;
    }
    setLookupAlert(null);
    try {
      await linkMutation.mutateAsync({
        userId: effectiveUserId,
        nacionalidad: selectedPerson.nacionalidad,
        ...(selectedHasRawCedula
          ? { cedula: selectedPerson.cedula }
          : selectedPerson.personaToken
            ? { personaToken: selectedPerson.personaToken }
            : { cedula: selectedPerson.cedula }),
      });
      setLinkDialogOpen(false);
      resetLinkDialogState();
    } catch (error) {
      if (error instanceof Error && error.message) {
        setLookupAlert({ variant: "error", message: error.message });
      }
    }
  };

  const compLogo = militar?.componente
    ? componentLogo(militar.componente)
    : null;
  const insignia = militar
    ? (rankInsignia(militar.grado, militar.componente, militar.unidad) ??
      (militar.insignia
        ? {
            name: militar.grado ?? "Insignia",
            src: militar.insignia,
            shape: "horizontal" as const,
          }
        : null))
    : null;

  const demoCompLogo = componentLogo(DEMO_MILITAR_PREVIEW.componente);
  const demoInsignia = rankInsignia(
    DEMO_MILITAR_PREVIEW.grado,
    DEMO_MILITAR_PREVIEW.componente,
    DEMO_MILITAR_PREVIEW.unidad,
  );

  return (
    <SettingsSection
      title="Datos SIGEFANB"
      description="Información oficial de solo lectura sincronizada desde el expediente SIGEFANB."
      action={
        militar ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 xl:min-h-9"
            disabled={syncMutation.isPending}
            onClick={() => syncMutation.mutate()}
          >
            <RefreshCwIcon
              className={cn(
                "size-3.5",
                syncMutation.isPending && "animate-spin",
              )}
              aria-hidden="true"
            />
            {syncMutation.isPending
              ? "Sincronizando…"
              : "Sincronizar con SIGEFANB"}
          </Button>
        ) : null
      }
    >
      <SettingsCard className="border-border/80">
        {isLoading ? (
          <div className="px-4 py-6 text-sm text-muted-foreground">
            Cargando datos militares de SIGEFANB…
          </div>
        ) : militar ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/20 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <LockIcon className="size-3.5" aria-hidden="true" />
                <span>Campos oficiales protegidos (solo lectura)</span>
              </div>
              <span className="tabular-nums text-muted-foreground">
                Última sincronización:{" "}
                <strong className="font-medium text-foreground">
                  {militar.sincronizadoEn
                    ? formatDateTime(militar.sincronizadoEn)
                    : "Sin sincronizar"}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="divide-y divide-border">
                <ReadonlyField
                  label="Grado"
                  value={
                    <span className="inline-flex items-center gap-2">
                      {insignia ? (
                        <img
                          src={insignia.src}
                          alt={insignia.name}
                          className={cn(
                            "shrink-0 object-contain",
                            insignia.shape === "vertical"
                              ? "h-5 w-auto"
                              : "h-3.5 w-auto",
                          )}
                        />
                      ) : null}
                      <span>{militar.grado ?? "—"}</span>
                      {militar.grado &&
                      formatGradoCorto(militar.grado) !== militar.grado ? (
                        <Badge variant="secondary" size="sm">
                          {formatGradoCorto(militar.grado)}
                        </Badge>
                      ) : null}
                    </span>
                  }
                />
                <ReadonlyField
                  label="Categoría / Jerarquía"
                  value={deriveMilitaryCategory(militar.grado) ?? "—"}
                />
                <ReadonlyField
                  label="Cédula de identidad"
                  mono
                  value={
                    maskCedulaDotted(militar.cedula, militar.nacionalidad) ||
                    "—"
                  }
                />
              </div>

              <div className="divide-y divide-border">
                <ReadonlyField
                  label="Componente"
                  value={
                    compLogo || militar.componente ? (
                      <span className="inline-flex items-center gap-2">
                        {compLogo ? (
                          <img
                            src={compLogo.src}
                            alt={compLogo.name}
                            className="size-4 shrink-0 object-contain"
                          />
                        ) : null}
                        <span>{compLogo?.name ?? militar.componente}</span>
                      </span>
                    ) : (
                      "—"
                    )
                  }
                />
                <ReadonlyField
                  label="Unidad / Dependencia"
                  value={militar.unidad ?? "—"}
                />
                <ReadonlyField
                  label="Estado del expediente"
                  value={
                    militar.pendiente ? (
                      <Badge variant="warning">
                        Pendiente de primer ingreso
                      </Badge>
                    ) : (
                      <Badge variant="success">Activo</Badge>
                    )
                  }
                />
              </div>
            </div>
          </>
        ) : isDemo ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-warning/10 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-warning-foreground">
                <Badge variant="warning">DEMO</Badge>
                <span>
                  Ficha demostrativa para cuenta QA/pruebas (sin cédula real en
                  SIGEFANB).
                </span>
              </div>
              <span className="text-muted-foreground">
                Última sincronización: Modo DEMO
              </span>
            </div>

            <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="divide-y divide-border">
                <ReadonlyField
                  label="Grado (DEMO)"
                  value={
                    <span className="inline-flex items-center gap-2">
                      {demoInsignia ? (
                        <img
                          src={demoInsignia.src}
                          alt={demoInsignia.name}
                          className="h-3.5 w-auto shrink-0 object-contain"
                        />
                      ) : null}
                      <span>{DEMO_MILITAR_PREVIEW.grado}</span>
                      <Badge variant="secondary" size="sm">
                        {formatGradoCorto(DEMO_MILITAR_PREVIEW.grado)}
                      </Badge>
                    </span>
                  }
                />
                <ReadonlyField
                  label="Categoría / Jerarquía (DEMO)"
                  value={
                    deriveMilitaryCategory(DEMO_MILITAR_PREVIEW.grado) ?? "—"
                  }
                />
                <ReadonlyField
                  label="Cédula de identidad (DEMO)"
                  mono
                  value={`${maskCedulaDotted(DEMO_MILITAR_PREVIEW.cedula, DEMO_MILITAR_PREVIEW.nacionalidad)} (DEMO)`}
                />
              </div>

              <div className="divide-y divide-border">
                <ReadonlyField
                  label="Componente (DEMO)"
                  value={
                    <span className="inline-flex items-center gap-2">
                      {demoCompLogo ? (
                        <img
                          src={demoCompLogo.src}
                          alt={demoCompLogo.name}
                          className="size-4 shrink-0 object-contain"
                        />
                      ) : null}
                      <span>
                        {demoCompLogo?.name ?? DEMO_MILITAR_PREVIEW.componente}
                      </span>
                    </span>
                  }
                />
                <ReadonlyField
                  label="Unidad / Dependencia (DEMO)"
                  value={DEMO_MILITAR_PREVIEW.unidad}
                />
                <ReadonlyField
                  label="Estado del expediente"
                  value={<Badge variant="warning">DEMO</Badge>}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-muted/40 text-muted-foreground">
                <IdCardIcon className="size-4" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {t("settings:profile.sigefanbLink.emptyTitle")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {canAdminLink
                    ? t("settings:profile.sigefanbLink.emptyAdminDescription")
                    : t("settings:profile.sigefanbLink.emptyUserDescription")}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {canAdminLink ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-11 xl:min-h-8"
                    onClick={() => {
                      resetLinkDialogState();
                      setLinkDialogOpen(true);
                    }}
                  >
                    {t("settings:profile.sigefanbLink.openButton")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 xl:min-h-8"
                    render={<Link to="/dashboard/settings/admin/users" />}
                  >
                    {t("settings:profile.sigefanbLink.userManagementButton")}
                    <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                  </Button>
                </>
              ) : (
                <Badge variant="outline" className="gap-1.5 py-1">
                  <AlertCircleIcon className="size-3.5" aria-hidden="true" />
                  {t("settings:profile.sigefanbLink.requestAdminBadge")}
                </Badge>
              )}
            </div>
          </div>
        )}
      </SettingsCard>

      {canAdminLink ? (
        <Dialog
          open={linkDialogOpen}
          onOpenChange={(open) => {
            if (!open && (linkMutation.isPending || isConsulting)) return;
            setLinkDialogOpen(open);
            if (!open) resetLinkDialogState();
          }}
        >
          <DialogPopup className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {t("settings:profile.sigefanbLink.dialogTitle")}
              </DialogTitle>
              <DialogDescription>
                {t("settings:profile.sigefanbLink.dialogDescription")}
              </DialogDescription>
            </DialogHeader>
            <DialogPanel className="space-y-4">
              <div className="space-y-2.5 rounded-lg border border-border/80 bg-muted/20 p-3">
                <div className="grid grid-cols-[5.5rem_1fr] gap-2">
                  <Field>
                    <FieldLabel htmlFor="profile-link-nacionalidad">
                      {t("settings:adminUsers.create.nationalityLabel")}
                    </FieldLabel>
                    <Select
                      items={{ V: "V-", E: "E-" }}
                      value={nacionalidad}
                      disabled={isConsulting || linkMutation.isPending}
                      onValueChange={(next) => {
                        if (next === "V" || next === "E") {
                          setNacionalidad(next);
                        }
                      }}
                    >
                      <SelectTrigger
                        id="profile-link-nacionalidad"
                        className="min-h-11 xl:min-h-8"
                      >
                        <SelectValue>{`${nacionalidad}-`}</SelectValue>
                      </SelectTrigger>
                      <SelectPopup>
                        <SelectItem value="V">V-</SelectItem>
                        <SelectItem value="E">E-</SelectItem>
                      </SelectPopup>
                    </Select>
                  </Field>

                  <Field invalid={cedulaInvalid}>
                    <FieldLabel htmlFor="profile-link-cedula">
                      {t("settings:adminUsers.create.cedulaLabel")}
                    </FieldLabel>
                    <Input
                      id="profile-link-cedula"
                      name="cedula"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={20}
                      disabled={isConsulting || linkMutation.isPending}
                      placeholder={t(
                        "settings:adminUsers.create.cedulaPlaceholder",
                      )}
                      className="font-mono [&_input]:min-h-11 xl:[&_input]:min-h-8"
                      value={cedulaInput}
                      onChange={(event) => {
                        setCedulaInput(event.target.value);
                        setCedulaInvalid(false);
                        setLookupAlert(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void handleConsultCedula();
                        }
                      }}
                    />
                    {cedulaInvalid ? (
                      <FieldError match>
                        {t("settings:adminUsers.create.cedulaInvalid")}
                      </FieldError>
                    ) : null}
                  </Field>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 xl:min-h-8"
                    disabled={isConsulting || linkMutation.isPending}
                    onClick={() => void handleConsultCedula()}
                  >
                    {isConsulting ? (
                      <>
                        <Loader2Icon
                          className="size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        {t("settings:adminUsers.create.consulting")}
                      </>
                    ) : (
                      <>
                        <SearchIcon className="size-3.5" aria-hidden="true" />
                        {t("settings:adminUsers.create.consultAction")}
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("settings:profile.sigefanbLink.searchDirectoryLabel")}
                </p>
                <div className="overflow-hidden rounded-lg border border-border/80">
                  <SigefanbPersonSearch
                    disabled={linkMutation.isPending}
                    autoFocus={false}
                    onSelect={(person) => {
                      setSelectedPerson(person);
                      setSelectedHasRawCedula(false);
                      setLookupAlert(null);
                    }}
                  />
                </div>
              </div>

              {lookupAlert ? (
                <Alert variant={lookupAlert.variant}>
                  <InfoIcon />
                  <AlertDescription>{lookupAlert.message}</AlertDescription>
                </Alert>
              ) : null}

              {selectedPerson ? (
                <div className="space-y-3">
                  <SigefanbPersonaCard
                    persona={selectedPerson}
                    maskCedulaDisplay={!selectedHasRawCedula}
                  />

                  {isSelectedLinkedToOther ? (
                    <Alert variant="warning">
                      <InfoIcon />
                      <AlertDescription>
                        {t(
                          "settings:adminUsers.linkSigefanb.alreadyLinkedOther",
                        )}
                      </AlertDescription>
                    </Alert>
                  ) : null}

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      className="min-h-11 xl:min-h-8"
                      disabled={
                        !effectiveUserId ||
                        linkMutation.isPending ||
                        isSelectedLinkedToOther
                      }
                      onClick={() => void handleLinkSelf()}
                    >
                      {linkMutation.isPending ? (
                        <>
                          <Loader2Icon
                            className="size-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          {t("settings:profile.sigefanbLink.linking")}
                        </>
                      ) : (
                        t("settings:profile.sigefanbLink.linkSelfAction")
                      )}
                    </Button>
                  </div>
                </div>
              ) : null}
            </DialogPanel>
            <DialogFooter>
              <DialogClose
                render={
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 xl:min-h-8"
                  />
                }
                disabled={linkMutation.isPending}
              >
                {t("settings:profile.sigefanbLink.close")}
              </DialogClose>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 xl:min-h-8"
                render={<Link to="/dashboard/settings/admin/users" />}
              >
                {t("settings:profile.sigefanbLink.goToUsers")}
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </Button>
            </DialogFooter>
          </DialogPopup>
        </Dialog>
      ) : null}
    </SettingsSection>
  );
}
