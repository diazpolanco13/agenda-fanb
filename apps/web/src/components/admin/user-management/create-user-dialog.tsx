import {
  ArrowLeftIcon,
  InfoIcon,
  Loader2Icon,
  LockIcon,
  SearchIcon,
} from "lucide-react";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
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
import { obtenerPersonalSigefanb } from "@/fetchers/sigefanb";
import useCreateAdminUser from "@/hooks/mutations/admin/use-create-admin-user";
import useAdminUserWorkspaceOptions from "@/hooks/queries/admin/use-admin-user-workspace-options";
import useGetConfig from "@/hooks/queries/config/use-get-config";
import { HttpError } from "@/lib/http-error";
import { normalizeCedulaInput } from "@/lib/military-assets";
import {
  buildCreateUserRequest,
  type CreateUserWorkspaceAssignment,
  EMPTY_CREATE_USER_VALUES,
  formatWorkspaceRoleLabel,
  type SigefanbPersonalLookup,
} from "./create-user-values";
import { getAccountSetupMode } from "./get-account-setup-mode";
import { InstanceRoleSelect } from "./instance-role-select";
import { SigefanbPersonaCard } from "./sigefanb-persona-card";
import type { TemporaryPasswordPayload } from "./temporary-password-dialog";

type CreateUserDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialCedula?: string;
  onTemporaryPassword?: (payload: TemporaryPasswordPayload) => void;
};

type LookupAlert = {
  variant: "error" | "warning";
  message: string;
};

export function CreateUserDialog({
  open,
  onOpenChange,
  initialCedula,
  onTemporaryPassword,
}: CreateUserDialogProps) {
  const { t } = useTranslation();
  const { data: config } = useGetConfig();
  const mode = getAccountSetupMode(config);
  const { mutateAsync: createUser, isPending } = useCreateAdminUser();
  const { data: workspaceOptions, isLoading: isLoadingWorkspaces } =
    useAdminUserWorkspaceOptions(open);

  const [nacionalidad, setNacionalidad] = useState<"V" | "E">("V");
  const [cedulaInput, setCedulaInput] = useState("");
  const [cedulaInvalid, setCedulaInvalid] = useState(false);
  const [isConsulting, setIsConsulting] = useState(false);
  const [lookupAlert, setLookupAlert] = useState<LookupAlert | null>(null);
  const [selectedPersona, setSelectedPersona] =
    useState<SigefanbPersonalLookup | null>(null);
  const [touchedWorkspaces, setTouchedWorkspaces] = useState(false);
  const requestIdRef = useRef(0);
  const autoConsultedRef = useRef<string | null>(null);

  const [values, setValues] = useState(() => ({
    ...EMPTY_CREATE_USER_VALUES,
    generarContrasenaTemporal: mode === "noEmail",
  }));

  const getDefaultWorkspaceSelection = useCallback(():
    | CreateUserWorkspaceAssignment[]
    | undefined => {
    if (!workspaceOptions || workspaceOptions.workspaces.length === 0) {
      return undefined;
    }
    if (!workspaceOptions.defaultWorkspaceId) {
      return [];
    }
    const defaultWs = workspaceOptions.workspaces.find(
      (ws) => ws.id === workspaceOptions.defaultWorkspaceId,
    );
    if (!defaultWs) return [];
    const safeRole = defaultWs.roles.includes(
      workspaceOptions.defaultWorkspaceRole,
    )
      ? workspaceOptions.defaultWorkspaceRole
      : defaultWs.roles.includes("member")
        ? "member"
        : (defaultWs.roles[0] ?? "member");
    return [{ workspaceId: defaultWs.id, role: safeRole }];
  }, [workspaceOptions]);

  useEffect(() => {
    if (!selectedPersona || touchedWorkspaces) return;
    const defaults = getDefaultWorkspaceSelection();
    if (defaults !== undefined) {
      setValues((current) => ({ ...current, workspaces: defaults }));
    }
  }, [selectedPersona, touchedWorkspaces, getDefaultWorkspaceSelection]);

  const resetAll = () => {
    requestIdRef.current += 1;
    autoConsultedRef.current = null;
    setNacionalidad("V");
    setCedulaInput("");
    setCedulaInvalid(false);
    setIsConsulting(false);
    setLookupAlert(null);
    setSelectedPersona(null);
    setTouchedWorkspaces(false);
    setValues({
      ...EMPTY_CREATE_USER_VALUES,
      generarContrasenaTemporal: mode === "noEmail",
    });
  };

  const close = () => {
    onOpenChange(false);
    resetAll();
  };

  const handleBackToCedula = () => {
    setSelectedPersona(null);
    setLookupAlert(null);
    setCedulaInvalid(false);
  };

  const consultCedula = useCallback(
    async (rawInput: string, nacOverride?: "V" | "E") => {
      const normalized = normalizeCedulaInput(rawInput.trim());
      if (!normalized) {
        setCedulaInvalid(true);
        setLookupAlert(null);
        return;
      }

      const requestId = ++requestIdRef.current;
      const activeNac = nacOverride ?? nacionalidad;

      setCedulaInvalid(false);
      setLookupAlert(null);
      setIsConsulting(true);

      try {
        const result = (await obtenerPersonalSigefanb(
          normalized,
        )) as SigefanbPersonalLookup | null;

        if (requestIdRef.current !== requestId) return;

        if (!result) {
          setLookupAlert({
            variant: "warning",
            message: t("settings:adminUsers.create.notFound"),
          });
          return;
        }

        const resolvedNac = result.nacionalidad === "E" ? "E" : activeNac;
        setSelectedPersona({
          ...result,
          nacionalidad: resolvedNac,
        });
        setTouchedWorkspaces(false);
        const defaultWorkspaces = getDefaultWorkspaceSelection();
        setValues({
          ...EMPTY_CREATE_USER_VALUES,
          desdeSigefanb: true,
          name: result.nombreCompleto,
          cedula: result.cedula,
          nacionalidad: resolvedNac,
          grado: result.grado,
          categoria: result.categoria ?? "",
          componente: result.componente ?? "",
          unidad: result.unidad ?? "",
          cargo: result.cargo ?? "",
          telefono: result.telefono ?? "",
          correo: result.correo ?? "",
          role: "responsable",
          generarContrasenaTemporal: mode === "noEmail",
          ...(defaultWorkspaces !== undefined
            ? { workspaces: defaultWorkspaces }
            : {}),
        });
      } catch (error) {
        if (requestIdRef.current !== requestId) return;
        const isUnavailable =
          error instanceof HttpError && error.status === 503;
        setLookupAlert({
          variant: "error",
          message: isUnavailable
            ? t("settings:adminUsers.create.sigefanbUnavailable")
            : error instanceof Error && error.message
              ? error.message
              : t("settings:adminUsers.create.sigefanbUnavailable"),
        });
      } finally {
        if (requestIdRef.current === requestId) {
          setIsConsulting(false);
        }
      }
    },
    [getDefaultWorkspaceSelection, mode, nacionalidad, t],
  );

  useEffect(() => {
    if (!open) {
      autoConsultedRef.current = null;
      return;
    }
    const raw = initialCedula?.trim();
    if (!raw) return;

    const detectedNac: "V" | "E" = /^[Ee]-?/.test(raw) ? "E" : "V";
    const normalized = normalizeCedulaInput(raw);
    if (!normalized) {
      setNacionalidad(detectedNac);
      setCedulaInput(raw);
      return;
    }

    if (autoConsultedRef.current === normalized) return;
    autoConsultedRef.current = normalized;
    setNacionalidad(detectedNac);
    setCedulaInput(normalized);
    setSelectedPersona(null);
    void consultCedula(normalized, detectedNac);
  }, [open, initialCedula, consultCedula]);

  const handleConsult = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await consultCedula(cedulaInput);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPersona || selectedPersona.tieneCuentaAgenda) return;

    const request = buildCreateUserRequest(values);
    if (!request) return;

    try {
      const created = await createUser(request);
      const tempPassword = created.temporaryPassword;
      const createdName = created.user.name;
      const createdIdentifier = values.cedula?.trim()
        ? `${values.nacionalidad === "E" ? "E" : "V"}-${values.cedula.trim()}`
        : created.user.cedula
          ? `${created.user.nacionalidad === "E" ? "E" : "V"}-${created.user.cedula}`
          : created.user.email;
      close();
      if (tempPassword) {
        onTemporaryPassword?.({
          userName: createdName,
          identifier: createdIdentifier,
          temporaryPassword: tempPassword,
        });
      }
    } catch {
      return;
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else if (!isPending && !isConsulting) close();
      }}
    >
      <DialogPopup className="sm:max-w-lg">
        {!selectedPersona ? (
          <form className="contents" onSubmit={handleConsult}>
            <DialogHeader>
              <DialogTitle>{t("settings:adminUsers.create.title")}</DialogTitle>
            </DialogHeader>
            <DialogPanel>
              <div className="flex flex-col gap-4">
                <p className="text-xs text-muted-foreground">
                  {t("settings:adminUsers.create.stepCedulaHelp")}
                </p>

                <div className="grid grid-cols-[5.5rem_1fr] gap-2.5">
                  <Field>
                    <FieldLabel htmlFor="admin-create-user-nacionalidad">
                      {t("settings:adminUsers.create.nationalityLabel")}
                    </FieldLabel>
                    <Select
                      items={{ V: "V-", E: "E-" }}
                      value={nacionalidad}
                      onValueChange={(next) => {
                        if (next === "V" || next === "E") {
                          setNacionalidad(next);
                        }
                      }}
                    >
                      <SelectTrigger
                        id="admin-create-user-nacionalidad"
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
                    <FieldLabel htmlFor="admin-create-user-cedula">
                      {t("settings:adminUsers.create.cedulaLabel")}
                    </FieldLabel>
                    <Input
                      id="admin-create-user-cedula"
                      name="cedula"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={20}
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
                    />
                    {cedulaInvalid ? (
                      <FieldError match>
                        {t("settings:adminUsers.create.cedulaInvalid")}
                      </FieldError>
                    ) : null}
                  </Field>
                </div>

                {lookupAlert ? (
                  <Alert variant={lookupAlert.variant}>
                    <InfoIcon />
                    <AlertDescription>{lookupAlert.message}</AlertDescription>
                  </Alert>
                ) : null}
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
                disabled={isConsulting}
              >
                {t("common:actions.cancel")}
              </DialogClose>
              <Button
                type="submit"
                className="min-h-11 xl:min-h-8"
                disabled={isConsulting}
              >
                {isConsulting ? (
                  <>
                    <Loader2Icon
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    {t("settings:adminUsers.create.consulting")}
                  </>
                ) : (
                  <>
                    <SearchIcon className="size-4" aria-hidden="true" />
                    {t("settings:adminUsers.create.consultAction")}
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form className="contents" onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{t("settings:adminUsers.create.title")}</DialogTitle>
            </DialogHeader>
            <DialogPanel>
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <LockIcon className="size-3" aria-hidden="true" />
                    {t("settings:adminUsers.create.profileReadonlyHint")}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11 text-xs xl:min-h-8"
                    onClick={handleBackToCedula}
                    disabled={isPending}
                  >
                    <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
                    {t("settings:adminUsers.create.backToCedula")}
                  </Button>
                </div>

                {/* Ficha oficial de confirmación (solo lectura) */}
                <SigefanbPersonaCard persona={selectedPersona} />

                {selectedPersona.tieneCuentaAgenda ? (
                  <Alert variant="warning">
                    <InfoIcon />
                    <AlertDescription>
                      {t("settings:adminUsers.create.alreadyRegistered")}
                    </AlertDescription>
                  </Alert>
                ) : null}

                {/* Contacto opcional editable */}
                <div className="space-y-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t("settings:adminUsers.create.contactSection")}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="admin-create-user-telefono">
                        {t("settings:adminUsers.edit.telefono")}
                      </FieldLabel>
                      <Input
                        id="admin-create-user-telefono"
                        name="telefono"
                        type="tel"
                        autoComplete="off"
                        maxLength={40}
                        placeholder={t(
                          "settings:adminUsers.create.telefonoPlaceholder",
                        )}
                        className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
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
                      <FieldLabel htmlFor="admin-create-user-correo">
                        {t("settings:adminUsers.edit.correoContacto")}
                      </FieldLabel>
                      <Input
                        id="admin-create-user-correo"
                        name="correo"
                        type="email"
                        autoComplete="off"
                        maxLength={254}
                        placeholder={t(
                          "settings:adminUsers.create.correoPlaceholder",
                        )}
                        className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
                        value={values.correo ?? ""}
                        onChange={(event) =>
                          setValues((current) => ({
                            ...current,
                            correo: event.target.value,
                          }))
                        }
                      />
                    </Field>
                  </div>
                </div>

                <Field>
                  <FieldLabel htmlFor="admin-create-user-role">
                    {t("settings:adminUsers.edit.role")}
                  </FieldLabel>
                  <InstanceRoleSelect
                    id="admin-create-user-role"
                    value={values.role}
                    onValueChange={(role) =>
                      setValues((current) => ({ ...current, role }))
                    }
                  />
                </Field>

                {/* Espacios de trabajo y rol por espacio */}
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {t("settings:adminUsers.create.workspacesLabel", {
                        defaultValue: "Espacios de trabajo y rol",
                      })}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {t("settings:adminUsers.create.workspacesHelp", {
                        defaultValue:
                          "Selecciona uno o varios espacios y el rol del usuario en cada uno.",
                      })}
                    </p>
                  </div>

                  {isLoadingWorkspaces ? (
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs text-muted-foreground">
                      <Loader2Icon
                        className="size-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Cargando espacios…</span>
                    </div>
                  ) : !workspaceOptions ||
                    workspaceOptions.workspaces.length === 0 ? (
                    <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
                      {t("settings:adminUsers.create.workspacesEmpty", {
                        defaultValue: "No hay espacios de trabajo activos.",
                      })}
                    </p>
                  ) : (
                    <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border">
                      {workspaceOptions.workspaces.map((ws) => {
                        const selected = values.workspaces?.find(
                          (item) => item.workspaceId === ws.id,
                        );
                        const isChecked = Boolean(selected);
                        const defaultRoleForWs = ws.roles.includes(
                          workspaceOptions.defaultWorkspaceRole,
                        )
                          ? workspaceOptions.defaultWorkspaceRole
                          : ws.roles.includes("member")
                            ? "member"
                            : (ws.roles[0] ?? "member");
                        const roleItems = Object.fromEntries(
                          ws.roles.map((r) => [r, formatWorkspaceRoleLabel(r)]),
                        );
                        const isDefaultWs =
                          workspaceOptions.defaultWorkspaceId === ws.id;

                        return (
                          <div
                            key={ws.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                          >
                            <label
                              htmlFor={`create-user-ws-${ws.id}`}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-xs"
                            >
                              <Checkbox
                                id={`create-user-ws-${ws.id}`}
                                checked={isChecked}
                                onCheckedChange={(checked) => {
                                  setTouchedWorkspaces(true);
                                  setValues((current) => {
                                    const existing = current.workspaces ?? [];
                                    if (checked) {
                                      if (
                                        existing.some(
                                          (item) => item.workspaceId === ws.id,
                                        )
                                      ) {
                                        return current;
                                      }
                                      return {
                                        ...current,
                                        workspaces: [
                                          ...existing,
                                          {
                                            workspaceId: ws.id,
                                            role: defaultRoleForWs,
                                          },
                                        ],
                                      };
                                    }
                                    return {
                                      ...current,
                                      workspaces: existing.filter(
                                        (item) => item.workspaceId !== ws.id,
                                      ),
                                    };
                                  });
                                }}
                              />
                              <span className="truncate font-medium text-foreground">
                                {ws.name}
                              </span>
                              {isDefaultWs ? (
                                <Badge variant="secondary" size="sm">
                                  {t(
                                    "settings:adminUsers.create.defaultWorkspaceBadge",
                                    { defaultValue: "por defecto" },
                                  )}
                                </Badge>
                              ) : null}
                            </label>

                            {isChecked && selected ? (
                              <Select
                                items={roleItems}
                                value={selected.role}
                                onValueChange={(nextRole) => {
                                  if (typeof nextRole !== "string") return;
                                  setTouchedWorkspaces(true);
                                  setValues((current) => ({
                                    ...current,
                                    workspaces: (current.workspaces ?? []).map(
                                      (item) =>
                                        item.workspaceId === ws.id
                                          ? { ...item, role: nextRole }
                                          : item,
                                    ),
                                  }));
                                }}
                              >
                                <SelectTrigger
                                  aria-label={t(
                                    "settings:adminUsers.create.workspaceRoleAria",
                                    {
                                      workspace: ws.name,
                                      defaultValue: `Rol en ${ws.name}`,
                                    },
                                  )}
                                  className="min-h-11 w-40 text-xs xl:min-h-8"
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectPopup>
                                  {ws.roles.map((r) => (
                                    <SelectItem key={r} value={r}>
                                      {formatWorkspaceRoleLabel(r)}
                                    </SelectItem>
                                  ))}
                                </SelectPopup>
                              </Select>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {workspaceOptions &&
                  workspaceOptions.workspaces.length > 0 &&
                  (values.workspaces?.length ?? 0) === 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      {t(
                        "settings:adminUsers.create.workspacesNoneSelectedHint",
                        {
                          defaultValue:
                            "Si no seleccionas ningún espacio, el usuario deberá crear uno al iniciar sesión.",
                        },
                      )}
                    </p>
                  ) : null}
                </div>

                <label
                  htmlFor="admin-create-user-temp-password"
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm xl:min-h-9"
                >
                  <Checkbox
                    id="admin-create-user-temp-password"
                    checked={Boolean(values.generarContrasenaTemporal)}
                    onCheckedChange={(checked) =>
                      setValues((current) => ({
                        ...current,
                        generarContrasenaTemporal: Boolean(checked),
                      }))
                    }
                  />
                  <span className="text-xs font-medium text-foreground">
                    {t("settings:adminUsers.create.generateTempPassword")}
                  </span>
                </label>

                {mode === "noEmail" && !values.generarContrasenaTemporal ? (
                  <Alert variant="warning">
                    <InfoIcon />
                    <AlertDescription>
                      {t("settings:adminUsers.create.hintNoEmail")}
                    </AlertDescription>
                  </Alert>
                ) : null}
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
                disabled={isPending}
              >
                {t("common:actions.cancel")}
              </DialogClose>
              <Button
                type="submit"
                className="min-h-11 xl:min-h-8"
                disabled={
                  isPending || Boolean(selectedPersona.tieneCuentaAgenda)
                }
              >
                {isPending
                  ? t("settings:adminUsers.create.creating")
                  : t("settings:adminUsers.create.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogPopup>
    </Dialog>
  );
}
