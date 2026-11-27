import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Loader2,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  obtenerCedulaPersona,
  type PersonaSigefanbDto,
  updatePersonaContacto,
} from "@/fetchers/personas";
import { useCanAltaPorCedula } from "@/hooks/use-alta-usuarios-access";
import { cn } from "@/lib/cn";
import { normalizeCedulaInput } from "@/lib/military-assets";
import { toast } from "@/lib/toast";
import {
  formatMailtoUrl,
  formatTelUrl,
  formatWhatsAppUrl,
  sanitizeContactEmail,
  translateResponsable,
} from "./responsable-utils";

export type ResponsableContactActionsProps = {
  personaId?: string | null;
  workspaceId?: string | null;
  esExterno?: boolean;
  name?: string | null;
  cedula?: string | null;
  telefono?: string | null;
  correo?: string | null;
  canEditContact?: boolean;
  canInvite?: boolean;
  compact?: boolean;
  showEmptyState?: boolean;
  isUnassigning?: boolean;
  onContactUpdated?: (persona: PersonaSigefanbDto) => void;
  onUnassign?: () => unknown;
  onNavigateAway?: () => void;
  className?: string;
};

export function ResponsableContactActions({
  personaId,
  workspaceId,
  esExterno = false,
  name,
  cedula,
  telefono,
  correo,
  canEditContact,
  canInvite,
  compact = false,
  showEmptyState,
  isUnassigning = false,
  onContactUpdated,
  onUnassign,
  onNavigateAway,
  className,
}: ResponsableContactActionsProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const canAltaPorCedula = useCanAltaPorCedula();

  const sanitizedCorreo = sanitizeContactEmail(correo);
  const [editing, setEditing] = useState(false);
  const [phoneInput, setPhoneInput] = useState(telefono ?? "");
  const [emailInput, setEmailInput] = useState(sanitizedCorreo ?? "");
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [isResolvingCedula, setIsResolvingCedula] = useState(false);

  useEffect(() => {
    setPhoneInput(telefono ?? "");
    setEmailInput(sanitizedCorreo ?? "");
  }, [telefono, sanitizedCorreo]);

  const telUrl = formatTelUrl(telefono);
  const waUrl = formatWhatsAppUrl(telefono);
  const mailtoUrl = formatMailtoUrl(sanitizedCorreo);
  const hasAnyContact = Boolean(telUrl || waUrl || mailtoUrl);

  const allowEditContact = (canEditContact ?? true) && Boolean(personaId);
  const allowAltaPorCedula =
    canAltaPorCedula &&
    canInvite !== false &&
    esExterno &&
    Boolean(personaId || normalizeCedulaInput(cedula ?? ""));
  const shouldShowEmptyState = showEmptyState ?? (!compact || allowEditContact);

  const invalidateResponsableQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["task"] }),
      queryClient.invalidateQueries({ queryKey: ["tasks"] }),
      queryClient.invalidateQueries({ queryKey: ["ordenes"] }),
      queryClient.invalidateQueries({ queryKey: ["executive-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["assigned-tasks"] }),
      queryClient.invalidateQueries({ queryKey: ["delegated-tasks"] }),
      ...(workspaceId
        ? [
            queryClient.invalidateQueries({
              queryKey: ["workspace-users", workspaceId],
            }),
            queryClient.invalidateQueries({
              queryKey: ["active-workspace-users", workspaceId],
            }),
          ]
        : []),
    ]);
  };

  const handleSaveContact = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!personaId || isSavingContact) return;

    setIsSavingContact(true);
    try {
      const updated = await updatePersonaContacto(personaId, {
        telefono: phoneInput.trim() || null,
        correo: emailInput.trim() || null,
        ...(workspaceId ? { workspaceId } : {}),
      });
      await invalidateResponsableQueries();
      setEditing(false);
      toast.success(
        translateResponsable(
          t,
          "tasks:responsable.contactSaved",
          "Contacto actualizado",
        ),
      );
      onContactUpdated?.(updated);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : translateResponsable(
              t,
              "tasks:responsable.contactError",
              "No se pudo guardar el contacto",
            ),
      );
    } finally {
      setIsSavingContact(false);
    }
  };

  const handleGoToAltaPorCedula = async () => {
    if (isResolvingCedula) return;

    let resolvedCedula = normalizeCedulaInput(cedula ?? "");
    if (!resolvedCedula && personaId) {
      setIsResolvingCedula(true);
      try {
        const res = await obtenerCedulaPersona(personaId);
        resolvedCedula = normalizeCedulaInput(res.cedula) ?? res.cedula;
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo consultar la cédula para el alta",
        );
      } finally {
        setIsResolvingCedula(false);
      }
    }

    onNavigateAway?.();
    await navigate({
      to: "/dashboard/settings/admin/users",
      search: {
        crear: "1",
        ...(resolvedCedula ? { cedula: resolvedCedula } : {}),
      },
    });
  };

  const callLabel = translateResponsable(t, "tasks:responsable.call", "Llamar");
  const writeLabel = translateResponsable(
    t,
    "tasks:responsable.write",
    "Escribir",
  );
  const emailLabel = translateResponsable(
    t,
    "tasks:responsable.email",
    "Correo",
  );
  const registerLabel = translateResponsable(
    t,
    "tasks:responsable.registerByCedula",
    "Dar de alta por cédula",
  );
  const removeLabel = translateResponsable(
    t,
    "tasks:assignee.remove",
    "Quitar responsable",
  );
  const editContactLabel = hasAnyContact
    ? translateResponsable(
        t,
        "tasks:responsable.editContact",
        "Editar contacto",
      )
    : translateResponsable(
        t,
        "tasks:responsable.addContact",
        "Agregar contacto",
      );

  const actionButtonClass = cn(
    "inline-flex min-h-11 xl:min-h-8 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 font-medium text-xs text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    compact && "px-2 text-[11px]",
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      {shouldShowEmptyState && !hasAnyContact && !editing ? (
        <p className="text-xs text-muted-foreground">
          {translateResponsable(
            t,
            "tasks:responsable.noContact",
            "Sin teléfono ni correo registrado",
          )}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        {telUrl ? (
          <a
            href={telUrl}
            aria-label={`${callLabel}${name ? ` a ${name}` : ""}`}
            className={actionButtonClass}
          >
            <Phone className="size-3.5 shrink-0 text-[#4B5D3A]" />
            <span>{callLabel}</span>
          </a>
        ) : null}

        {waUrl ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${writeLabel} por ${translateResponsable(t, "tasks:responsable.whatsapp", "WhatsApp")}${name ? ` a ${name}` : ""}`}
            className={actionButtonClass}
          >
            <MessageSquare className="size-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>{writeLabel}</span>
          </a>
        ) : null}

        {mailtoUrl ? (
          <a
            href={mailtoUrl}
            aria-label={`${waUrl ? emailLabel : writeLabel}${name ? ` a ${name}` : ""}`}
            className={actionButtonClass}
          >
            <Mail className="size-3.5 shrink-0 text-muted-foreground" />
            <span>{waUrl ? emailLabel : writeLabel}</span>
          </a>
        ) : null}

        {allowEditContact && personaId ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className={cn(
              "min-h-11 xl:min-h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground",
              compact && "px-2 text-[11px]",
            )}
            onClick={() => setEditing((prev) => !prev)}
          >
            <Pencil className="size-3" />
            <span>{editContactLabel}</span>
          </Button>
        ) : null}

        {allowAltaPorCedula ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={isResolvingCedula}
            onClick={() => void handleGoToAltaPorCedula()}
            className={cn(
              "min-h-11 xl:min-h-8 border-[#1E3A5F]/35 bg-[#1E3A5F]/8 px-2.5 text-xs text-[#1E3A5F] hover:bg-[#1E3A5F]/15 dark:border-[#6B95CC]/40 dark:bg-[#1E3A5F]/25 dark:text-[#A9C7EE]",
              compact && "px-2 text-[11px]",
            )}
          >
            {isResolvingCedula ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <UserPlus className="size-3.5" />
            )}
            <span>{registerLabel}</span>
          </Button>
        ) : null}

        {onUnassign ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={isUnassigning}
            onClick={() => void onUnassign()}
            className={cn(
              "min-h-11 xl:min-h-8 px-2.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive",
              compact && "px-2 text-[11px]",
            )}
          >
            {isUnassigning ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <UserMinus className="size-3.5" />
            )}
            <span>{removeLabel}</span>
          </Button>
        ) : null}
      </div>

      {editing && personaId ? (
        <form
          onSubmit={handleSaveContact}
          className="space-y-2 rounded-lg border border-border/80 bg-muted/25 p-2.5"
        >
          <div
            className={cn(
              "grid grid-cols-1 gap-2",
              !compact && "sm:grid-cols-2",
            )}
          >
            <label className="space-y-1">
              <span className="block font-medium text-[11px] text-muted-foreground">
                {translateResponsable(
                  t,
                  "tasks:responsable.phoneLabel",
                  "Teléfono",
                )}
              </span>
              <Input
                type="tel"
                value={phoneInput}
                disabled={isSavingContact}
                onChange={(event) => setPhoneInput(event.target.value)}
                placeholder={translateResponsable(
                  t,
                  "tasks:responsable.phonePlaceholder",
                  "Ej. 0414-1234567",
                )}
                className="min-h-11 xl:min-h-8 text-xs [&_[data-slot=input]]:h-11 xl:[&_[data-slot=input]]:h-8"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-[11px] text-muted-foreground">
                {translateResponsable(
                  t,
                  "tasks:responsable.emailLabel",
                  "Correo",
                )}
              </span>
              <Input
                type="email"
                value={emailInput}
                disabled={isSavingContact}
                onChange={(event) => setEmailInput(event.target.value)}
                placeholder={translateResponsable(
                  t,
                  "tasks:responsable.emailPlaceholder",
                  "correo@ejemplo.com",
                )}
                className="min-h-11 xl:min-h-8 text-xs [&_[data-slot=input]]:h-11 xl:[&_[data-slot=input]]:h-8"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={isSavingContact}
              onClick={() => {
                setEditing(false);
                setPhoneInput(telefono ?? "");
                setEmailInput(correo ?? "");
              }}
              className="min-h-11 xl:min-h-8 px-3 text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="xs"
              disabled={isSavingContact}
              className="min-h-11 xl:min-h-8 px-3 text-xs"
            >
              {isSavingContact ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : null}
              <span>
                {translateResponsable(
                  t,
                  "tasks:responsable.saveContact",
                  "Guardar contacto",
                )}
              </span>
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
