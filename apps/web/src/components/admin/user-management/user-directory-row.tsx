import type { InstancePermission } from "@kaneo/permissions";
import {
  BadgeCheckIcon,
  BanIcon,
  CheckCircle2Icon,
  KeyRoundIcon,
  type LucideIcon,
  MailIcon,
  MonitorSmartphoneIcon,
  PencilIcon,
  PhoneIcon,
  ShieldPlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import {
  type RowAction,
  RowActionsMenu,
} from "@/components/settings/row-actions-menu";
import { Badge } from "@/components/ui/badge";
import type { AdminUser } from "@/hooks/queries/admin/use-admin-users";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import {
  componentLogo,
  deriveMilitaryCategory,
  maskCedula,
  rankInsignia,
} from "@/lib/military-assets";
import { getPrimaryInstanceRole } from "./get-primary-instance-role";
import { getUserActionTypes } from "./get-user-action-types";
import type { UserActionType } from "./pending-user-action";
import { USER_ACTION_COPY } from "./user-action-copy";
import {
  USER_DIRECTORY_COLUMNS,
  USER_DIRECTORY_GRID_CLASS,
} from "./user-directory-columns";
import { UserRoleBadge } from "./user-role-badge";
import { UserStatus } from "./user-status";

const ACTION_ICONS: Record<UserActionType, LucideIcon> = {
  generateTemporaryPassword: ShieldPlusIcon,
  sendPasswordReset: KeyRoundIcon,
  sendVerification: MailIcon,
  markEmailVerified: BadgeCheckIcon,
  deactivate: BanIcon,
  reactivate: CheckCircle2Icon,
  delete: Trash2Icon,
};

type UserDirectoryRowProps = {
  user: AdminUser;
  isSelf: boolean;
  canSendPasswordReset: boolean;
  /** The viewer's instance permissions. */
  permissions: readonly InstancePermission[];
  /** False when the user holds permissions the viewer lacks. */
  canManage: boolean;
  onEdit: () => void;
  onAction: (type: UserActionType) => void;
  onOpenSecurity: () => void;
};

export function UserDirectoryRow({
  user,
  isSelf,
  canSendPasswordReset,
  permissions,
  canManage,
  onEdit,
  onOpenSecurity,
  onAction,
}: UserDirectoryRowProps) {
  const { t } = useTranslation();
  const role = getPrimaryInstanceRole(user.role);
  const isDeactivated = user.banned === true;
  const isPending = user.pendiente === true;
  const cedulaLabel =
    user.cedulaEnmascarada ??
    (user.cedula ? maskCedula(user.cedula, user.nacionalidad) : null);
  const insignia = user.grado
    ? rankInsignia(user.grado, user.componente, user.unidad)
    : null;
  const compLogo = user.componente ? componentLogo(user.componente) : null;
  const subtitleMilitary =
    user.cargo?.trim() ||
    user.categoria?.trim() ||
    deriveMilitaryCategory(user.grado);

  const displayEmail =
    user.correoContacto?.trim() ||
    (!user.esCorreoInterno &&
    !user.email.toLowerCase().endsWith("@agenda.mppd.local")
      ? user.email
      : null);
  const displayPhone = user.telefono?.trim() || null;

  const can = (permission: InstancePermission) =>
    canManage && permissions.includes(permission);

  const actions: RowAction[] = [
    ...(can("users:update")
      ? [
          {
            id: "edit",
            label: t("settings:adminUsers.actions.edit"),
            icon: PencilIcon,
            onSelect: onEdit,
          },
        ]
      : []),
    ...(can("users:sessions") || can("users:api_keys")
      ? [
          {
            id: "security",
            label: t("settings:adminUsers.actions.security"),
            icon: MonitorSmartphoneIcon,
            onSelect: onOpenSecurity,
          },
        ]
      : []),
    ...(canManage
      ? getUserActionTypes(user, {
          isSelf,
          canSendPasswordReset,
          permissions,
        })
      : []
    ).map((type) => {
      const copy = USER_ACTION_COPY[type];
      return {
        id: type,
        label: copy.menuDefault
          ? t(copy.menu, { defaultValue: copy.menuDefault })
          : t(copy.menu),
        icon: ACTION_ICONS[type],
        destructive: type === "delete",
        onSelect: () => onAction(type),
      };
    }),
  ];

  const hasUnitOrContact = Boolean(
    compLogo || user.componente || user.unidad || displayPhone || displayEmail,
  );

  return (
    <div
      role="row"
      className={cn(
        "grid grid-cols-[1fr_auto] gap-x-3 gap-y-2.5 px-4 py-3.5 transition-colors hover:bg-muted/30",
        USER_DIRECTORY_GRID_CLASS,
      )}
    >
      {/* Columna 1: Avatar + Nombre (2 líneas) + (Tú) + Cédula o Sin vínculo */}
      <div
        role="cell"
        className="col-start-1 row-start-1 flex min-w-0 items-start gap-3 lg:items-center"
      >
        <ResponsableAvatar
          userId={user.id}
          name={user.name}
          fotoUrl={user.fotoUrl}
          image={user.image}
          cedula={user.cedula}
          nacionalidad={user.nacionalidad}
          grado={user.grado}
          componente={user.componente}
          unidad={user.unidad}
          size="md"
          showHoverCard={Boolean(user.cedula)}
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-start gap-1.5">
            <span
              className="line-clamp-2 break-words text-sm font-medium leading-snug text-foreground"
              title={user.name || undefined}
            >
              {user.name}
            </span>
            {isSelf ? (
              <span className="shrink-0 text-xs text-muted-foreground">
                {t("settings:adminUsers.you")}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {cedulaLabel ? (
              <span className="font-mono tabular-nums">{cedulaLabel}</span>
            ) : null}
            {!user.vinculadoSigefanb ? (
              <Badge variant="secondary" size="sm">
                {t("settings:adminUsers.sigefanb.noLink")}
              </Badge>
            ) : null}
            {user.emailVerified || isPending ? null : (
              <span className="shrink-0 text-warning-foreground">
                {t("settings:adminUsers.unverified")}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Columna 6 (top-right en tarjeta móvil/tablet, col 6 en escritorio): Acciones */}
      <div
        role="cell"
        className={cn(
          "col-start-2 row-start-1 flex shrink-0 items-start justify-end lg:col-start-6 lg:row-start-1 lg:items-center",
          USER_DIRECTORY_COLUMNS.actions,
        )}
      >
        {actions.length > 0 ? (
          <RowActionsMenu
            label={t("settings:adminUsers.actions.open", { name: user.name })}
            actions={actions}
          />
        ) : null}
      </div>

      {/* Columna 2: Grado con insignia + categoría/cargo sutil */}
      <div
        role="cell"
        className={cn(
          "col-span-2 min-w-0 lg:col-span-1 lg:col-start-2 lg:row-start-1",
          user.grado || subtitleMilitary ? "flex" : "hidden lg:flex",
        )}
      >
        {user.grado ? (
          <div className="flex min-w-0 items-center gap-2">
            {insignia ? (
              <img
                src={insignia.src}
                alt={insignia.name}
                className={cn(
                  "shrink-0 object-contain",
                  insignia.shape === "vertical" ? "h-4.5 w-auto" : "h-3 w-auto",
                )}
              />
            ) : null}
            <div className="min-w-0">
              <p
                title={user.grado}
                className="line-clamp-2 break-words text-xs font-medium leading-snug text-foreground"
              >
                {user.grado}
              </p>
              {subtitleMilitary ? (
                <p
                  title={subtitleMilitary}
                  className="line-clamp-2 break-words text-[11px] leading-snug text-muted-foreground"
                >
                  {subtitleMilitary}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </div>

      {/* Columna 3: Escudo componente + unidad (2 líneas) + contacto */}
      <div
        role="cell"
        className={cn(
          "col-span-2 min-w-0 flex-col gap-0.5 lg:col-span-1 lg:col-start-3 lg:row-start-1",
          hasUnitOrContact ? "flex" : "hidden lg:flex",
        )}
      >
        {compLogo || user.componente || user.unidad ? (
          <div className="flex items-start gap-1.5">
            {compLogo ? (
              <img
                src={compLogo.src}
                alt={compLogo.name}
                className="mt-0.5 size-4 shrink-0 object-contain"
              />
            ) : null}
            <span
              className="line-clamp-2 break-words text-xs leading-snug text-foreground"
              title={
                user.unidad ?? compLogo?.name ?? user.componente ?? undefined
              }
            >
              {user.unidad ?? compLogo?.name ?? user.componente}
            </span>
          </div>
        ) : null}

        {displayPhone || displayEmail ? (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
            {displayPhone ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <PhoneIcon className="size-3 shrink-0" aria-hidden="true" />
                <span>{displayPhone}</span>
              </span>
            ) : null}
            {displayEmail ? (
              <span
                className="inline-flex min-w-0 items-center gap-1 truncate"
                title={displayEmail}
              >
                <MailIcon className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{displayEmail}</span>
              </span>
            ) : null}
          </div>
        ) : !compLogo && !user.componente && !user.unidad ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : null}
      </div>

      {/* Columnas 4 & 5: Rol y Estado (fila inferior en tarjeta <lg, columnas 4 y 5 en >=lg) */}
      <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 pt-0.5 lg:contents">
        <div
          role="cell"
          className={cn(
            "flex items-center lg:col-start-4 lg:row-start-1",
            USER_DIRECTORY_COLUMNS.role,
          )}
        >
          <UserRoleBadge role={role} />
        </div>

        <div
          role="cell"
          className={cn(
            "flex flex-col items-end gap-0.5 lg:col-start-5 lg:row-start-1 lg:items-start",
            USER_DIRECTORY_COLUMNS.status,
          )}
        >
          <UserStatus isDeactivated={isDeactivated} isPending={isPending} />
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {user.lastActiveAt ? (
              <time
                dateTime={user.lastActiveAt}
                title={formatDateTime(user.lastActiveAt)}
              >
                {formatRelativeTime(user.lastActiveAt)}
              </time>
            ) : (
              t("settings:adminUsers.never")
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
