import { Link } from "@tanstack/react-router";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RowActionsMenu } from "@/components/settings/row-actions-menu";
import { Badge } from "@/components/ui/badge";

type RoleRowProps = {
  name: string;
  label: string;
  builtIn: boolean;
  permissionLabel: string;
  /** Unknown for built-in roles, which aren't counted. */
  userCount?: number;
  onEdit?: () => void;
  onDelete?: () => void;
};

export function RoleRow({
  name,
  label,
  builtIn,
  permissionLabel,
  userCount,
  onEdit,
  onDelete,
}: RoleRowProps) {
  const { t } = useTranslation();

  return (
    <div
      role="listitem"
      className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:gap-4"
    >
      <div className="min-w-0 flex-1 basis-48">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            className="line-clamp-2 break-words leading-snug text-sm font-medium"
            title={label}
          >
            {label}
          </span>
          {builtIn ? (
            <Badge variant="secondary" className="shrink-0 px-1.5">
              {t("settings:adminRoles.builtIn")}
            </Badge>
          ) : null}
        </div>
        <span
          className="block line-clamp-2 break-words text-xs text-muted-foreground"
          title={permissionLabel}
        >
          {permissionLabel}
        </span>
      </div>
      <Link
        to="/dashboard/settings/admin/users"
        search={{ role: name }}
        className="inline-flex min-h-11 shrink-0 items-center text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline xl:min-h-8"
      >
        {userCount === undefined
          ? t("settings:adminRoles.viewUsers")
          : t("settings:adminRoles.userCount", { count: userCount })}
      </Link>
      <div className="flex w-11 shrink-0 justify-end xl:w-7">
        {onEdit && onDelete ? (
          <RowActionsMenu
            label={t("settings:adminRoles.actions", { name: label })}
            actions={[
              {
                id: "edit",
                label: t("settings:adminRoles.edit"),
                icon: PencilIcon,
                onSelect: onEdit,
              },
              {
                id: "delete",
                label: t("common:actions.delete"),
                icon: Trash2Icon,
                destructive: true,
                onSelect: onDelete,
              },
            ]}
          />
        ) : null}
      </div>
    </div>
  );
}
