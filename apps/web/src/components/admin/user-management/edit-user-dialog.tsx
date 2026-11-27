import {
  ArrowLeftIcon,
  InfoIcon,
  Loader2Icon,
  LockIcon,
  SearchIcon,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsableAvatar } from "@/components/responsable-avatar";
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
import useUpdateAdminUser from "@/hooks/mutations/admin/use-update-admin-user";
import type { AdminUser } from "@/hooks/queries/admin/use-admin-users";
import { cn } from "@/lib/cn";
import { HttpError } from "@/lib/http-error";
import {
  componentLogo,
  deriveMilitaryCategory,
  maskCedula,
  normalizeCedulaInput,
  rankInsignia,
} from "@/lib/military-assets";
import {
  buildUserUpdate,
  EMPTY_EDIT_USER_VALUES,
  getEditUserValues,
} from "./edit-user-values";
import { InstanceRoleSelect } from "./instance-role-select";
import { SigefanbPersonaCard } from "./sigefanb-persona-card";
import { UserAccountFacts } from "./user-account-facts";
import { UserAvatarField } from "./user-avatar-field";

type EditUserDialogProps = {
  user: AdminUser | null;
  currentUserId: string | undefined;
  onUserUpdated?: (user: AdminUser) => void;
  onClose: () => void;
  /** Abre el flujo de contraseña temporal (solo para otros usuarios). */
  onResetPassword?: (user: AdminUser) => void;
};

type LookupAlert = {
  variant: "error" | "warning";
  message: string;
};

export function EditUserDialog({
  user,
  currentUserId,
  onUserUpdated,
  onClose,
  onResetPassword,
}: EditUserDialogProps) {
  const { t } = useTranslation();
  const [previousUser, setPreviousUser] = useState(user);
  const [editedUser, setEditedUser] = useState(user);
  const [values, setValues] = useState(() =>
    user ? getEditUserValues(user) : EMPTY_EDIT_USER_VALUES,
  );
  const [nacionalidad, setNacionalidad] = useState<"V" | "E">("V");
  const [cedulaInput, setCedulaInput] = useState("");
  const [cedulaInvalid, setCedulaInvalid] = useState(false);
  const [isConsulting, setIsConsulting] = useState(false);
  const [lookupAlert, setLookupAlert] = useState<LookupAlert | null>(null);
  const [consultedPersona, setConsultedPersona] =
    useState<SigefanbPersonalItem | null>(null);
  const { mutateAsync: updateUser, isPending } = useUpdateAdminUser();
  const { mutateAsync: linkSigefanb, isPending: isLinking } =
    useLinkAdminUserSigefanb();

  if (user !== previousUser) {
    setPreviousUser(user);
    setNacionalidad("V");
    setCedulaInput("");
    setCedulaInvalid(false);
    setIsConsulting(false);
    setLookupAlert(null);
    setConsultedPersona(null);
    if (user) {
      setEditedUser(user);
      setValues(getEditUserValues(user));
    }
  }

  const isSelf = editedUser !== null && editedUser.id === currentUserId;
  const isSigefanbLinked = Boolean(editedUser?.vinculadoSigefanb);
  const pendingUpdate = editedUser
    ? buildUserUpdate(editedUser, values, currentUserId)
    : null;

  const insignia = editedUser?.grado
    ? rankInsignia(editedUser.grado, editedUser.componente, editedUser.unidad)
    : null;
  const compLogo = editedUser?.componente
    ? componentLogo(editedUser.componente)
    : null;
  const categoria = editedUser
    ? (editedUser.categoria ?? deriveMilitaryCategory(editedUser.grado))
    : null;
  const cedulaLabel =
    editedUser?.cedulaEnmascarada ??
    (editedUser?.cedula
      ? maskCedula(editedUser.cedula, editedUser.nacionalidad)
      : null);

  const isBusy = isPending || isLinking;
  const isConsultedLinkedToOther = Boolean(
    consultedPersona?.tieneCuentaAgenda &&
    consultedPersona.agendaUserId &&
    consultedPersona.agendaUserId !== editedUser?.id,
  );

  const handleConsultSigefanb = async () => {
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
        setConsultedPersona(null);
        setLookupAlert({
          variant: "warning",
          message: t("settings:adminUsers.create.notFound"),
        });
        return;
      }
      const resolvedNac = result.nacionalidad === "E" ? "E" : nacionalidad;
      setConsultedPersona({
        ...result,
        nacionalidad: resolvedNac,
      });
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

  const handleLinkSigefanb = async () => {
    if (!editedUser || !consultedPersona || isConsultedLinkedToOther) return;
    setLookupAlert(null);
    try {
      const updated = await linkSigefanb({
        userId: editedUser.id,
        nacionalidad: consultedPersona.nacionalidad,
        cedula: consultedPersona.cedula,
      });
      setEditedUser(updated);
      setValues(getEditUserValues(updated));
      onUserUpdated?.(updated);
      setConsultedPersona(null);
      setCedulaInput("");
      setLookupAlert(null);
    } catch (error) {
      if (error instanceof Error && error.message) {
        setLookupAlert({ variant: "error", message: error.message });
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editedUser || !pendingUpdate || isBusy) return;

    try {
      await updateUser(pendingUpdate);
      onClose();
    } catch {
      return;
    }
  };

  return (
    <Dialog
      open={user !== null}
      onOpenChange={(open) => {
        if (!open && !isBusy && !isConsulting) onClose();
      }}
    >
      <DialogPopup className="sm:max-w-lg">
        <form className="contents" onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t("settings:adminUsers.edit.title")}</DialogTitle>
            <DialogDescription>
              {t("settings:adminUsers.edit.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-4">
              {editedUser && isSigefanbLinked ? (
                <div className="space-y-3 rounded-lg border bg-muted/25 p-3.5">
                  <div className="flex items-start gap-3">
                    <ResponsableAvatar
                      userId={editedUser.id}
                      name={editedUser.name}
                      fotoUrl={editedUser.fotoUrl}
                      image={editedUser.image}
                      cedula={editedUser.cedula}
                      nacionalidad={editedUser.nacionalidad}
                      grado={editedUser.grado}
                      componente={editedUser.componente}
                      unidad={editedUser.unidad}
                      size="xl"
                      formato="retrato"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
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
                        <span className="text-sm font-semibold leading-snug text-foreground">
                          {editedUser.name}
                        </span>
                      </div>
                      <Badge
                        variant="secondary"
                        size="sm"
                        className="gap-1 text-muted-foreground"
                      >
                        <LockIcon className="size-2.5" aria-hidden="true" />
                        {t("settings:adminUsers.edit.sigefanbReadonlyNote")}
                      </Badge>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 gap-2 border-t border-border/60 pt-2.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">
                        {t("settings:adminUsers.edit.cedula")}
                      </dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-foreground">
                        {cedulaLabel ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        {t("settings:adminUsers.edit.grado")}
                      </dt>
                      <dd className="mt-0.5 font-medium text-foreground">
                        {editedUser.grado ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        {t("settings:adminUsers.edit.categoria")}
                      </dt>
                      <dd className="mt-0.5 font-medium text-foreground">
                        {categoria ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        {t("settings:adminUsers.edit.componente")}
                      </dt>
                      <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                        {compLogo ? (
                          <img
                            src={compLogo.src}
                            alt={compLogo.name}
                            className="size-4 shrink-0 object-contain"
                          />
                        ) : null}
                        <span>
                          {compLogo?.name ?? editedUser.componente ?? "—"}
                        </span>
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-muted-foreground">
                        {t("settings:adminUsers.edit.unidad")}
                      </dt>
                      <dd className="mt-0.5 font-medium text-foreground">
                        {editedUser.unidad ?? "—"}
                      </dd>
                    </div>
                    {editedUser.cargo ? (
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground">
                          {t("settings:adminUsers.edit.cargo")}
                        </dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          {editedUser.cargo}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              ) : editedUser ? (
                <>
                  <UserAvatarField key={editedUser.id} user={editedUser} />
                  <p className="text-xs text-muted-foreground">
                    {t("settings:adminUsers.edit.noSigefanbNote")}
                  </p>
                  <Field>
                    <FieldLabel htmlFor="admin-user-name">
                      {t("settings:adminUsers.edit.name")}
                    </FieldLabel>
                    <Input
                      id="admin-user-name"
                      name="name"
                      type="text"
                      required
                      value={values.name}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="admin-user-email">
                      {t("settings:adminUsers.edit.email")}
                    </FieldLabel>
                    <Input
                      id="admin-user-email"
                      name="email"
                      type="email"
                      required
                      value={values.email}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          email: event.target.value,
                        }))
                      }
                    />
                  </Field>

                  <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3.5">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-foreground">
                        {t("settings:adminUsers.linkSigefanb.sectionTitle")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t(
                          "settings:adminUsers.linkSigefanb.sectionDescription",
                        )}
                      </p>
                    </div>

                    {!consultedPersona ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-[5.5rem_1fr] gap-2.5">
                          <Field>
                            <FieldLabel htmlFor="admin-edit-link-nacionalidad">
                              {t("settings:adminUsers.create.nationalityLabel")}
                            </FieldLabel>
                            <Select
                              items={{ V: "V-", E: "E-" }}
                              value={nacionalidad}
                              disabled={isConsulting || isLinking}
                              onValueChange={(next) => {
                                if (next === "V" || next === "E") {
                                  setNacionalidad(next);
                                }
                              }}
                            >
                              <SelectTrigger
                                id="admin-edit-link-nacionalidad"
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
                            <FieldLabel htmlFor="admin-edit-link-cedula">
                              {t("settings:adminUsers.create.cedulaLabel")}
                            </FieldLabel>
                            <Input
                              id="admin-edit-link-cedula"
                              name="sigefanbCedula"
                              type="text"
                              inputMode="numeric"
                              autoComplete="off"
                              maxLength={20}
                              disabled={isConsulting || isLinking}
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
                                  void handleConsultSigefanb();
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
                            disabled={isConsulting || isLinking}
                            onClick={() => void handleConsultSigefanb()}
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
                                <SearchIcon
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                {t("settings:adminUsers.create.consultAction")}
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                            <LockIcon className="size-3" aria-hidden="true" />
                            {t(
                              "settings:adminUsers.create.profileReadonlyHint",
                            )}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="min-h-11 text-xs xl:min-h-8"
                            disabled={isLinking}
                            onClick={() => {
                              setConsultedPersona(null);
                              setLookupAlert(null);
                            }}
                          >
                            <ArrowLeftIcon
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            {t("settings:adminUsers.create.backToCedula")}
                          </Button>
                        </div>

                        <SigefanbPersonaCard persona={consultedPersona} />

                        {isConsultedLinkedToOther ? (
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
                            disabled={isLinking || isConsultedLinkedToOther}
                            onClick={() => void handleLinkSigefanb()}
                          >
                            {isLinking ? (
                              <>
                                <Loader2Icon
                                  className="size-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                                {t("settings:adminUsers.linkSigefanb.linking")}
                              </>
                            ) : (
                              t("settings:adminUsers.linkSigefanb.linkAction")
                            )}
                          </Button>
                        </div>
                      </div>
                    )}

                    {lookupAlert ? (
                      <Alert variant={lookupAlert.variant}>
                        <InfoIcon />
                        <AlertDescription>
                          {lookupAlert.message}
                        </AlertDescription>
                      </Alert>
                    ) : null}
                  </div>
                </>
              ) : null}

              <Field>
                <FieldLabel htmlFor="admin-user-role">
                  {t("settings:adminUsers.edit.role")}
                </FieldLabel>
                <InstanceRoleSelect
                  id="admin-user-role"
                  value={values.role}
                  disabled={isSelf}
                  onValueChange={(role) =>
                    setValues((current) => ({ ...current, role }))
                  }
                />
                {isSelf ? (
                  <p className="text-xs text-muted-foreground">
                    {t("settings:adminUsers.edit.selfRoleHint")}
                  </p>
                ) : null}
              </Field>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">
                    {t("settings:adminUsers.edit.passwordTitle", {
                      defaultValue: "Contraseña",
                    })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isSelf
                      ? t("settings:adminUsers.edit.passwordSelfHint", {
                          defaultValue:
                            "Su propia contraseña se cambia en Ajustes > Seguridad.",
                        })
                      : t("settings:adminUsers.edit.passwordOtherHint", {
                          defaultValue:
                            "Genera una temporal que se muestra una vez; deberá cambiarla al entrar.",
                        })}
                  </p>
                </div>
                {isSelf ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 xl:min-h-8"
                    render={<Link to="/dashboard/settings/account/security" />}
                    onClick={() => onClose()}
                  >
                    {t("settings:adminUsers.edit.changeMyPassword", {
                      defaultValue: "Cambiar mi contraseña",
                    })}
                  </Button>
                ) : onResetPassword && editedUser ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 xl:min-h-8"
                    onClick={() => onResetPassword(editedUser)}
                  >
                    {t("settings:adminUsers.edit.resetPassword", {
                      defaultValue: "Restablecer contraseña",
                    })}
                  </Button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="admin-user-telefono">
                    {t("settings:adminUsers.edit.telefono")}
                  </FieldLabel>
                  <Input
                    id="admin-user-telefono"
                    name="telefono"
                    type="tel"
                    autoComplete="off"
                    maxLength={40}
                    value={values.telefono ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        telefono: event.target.value,
                      }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="admin-user-correo-contacto">
                    {t("settings:adminUsers.edit.correoContacto")}
                  </FieldLabel>
                  <Input
                    id="admin-user-correo-contacto"
                    name="correoContacto"
                    type="email"
                    autoComplete="off"
                    maxLength={254}
                    value={values.correoContacto ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        correoContacto: event.target.value,
                      }))
                    }
                  />
                </Field>
              </div>

              {editedUser ? <UserAccountFacts user={editedUser} /> : null}
            </div>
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
              disabled={isBusy}
            >
              {t("common:actions.cancel")}
            </DialogClose>
            <Button
              type="submit"
              className="min-h-11 xl:min-h-8"
              disabled={isBusy || (isSigefanbLinked && !pendingUpdate)}
            >
              {isPending
                ? t("settings:adminUsers.edit.saving")
                : t("settings:adminUsers.edit.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
