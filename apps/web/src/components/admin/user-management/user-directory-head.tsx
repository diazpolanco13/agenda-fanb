import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import {
  USER_DIRECTORY_COLUMNS,
  USER_DIRECTORY_GRID_CLASS,
} from "./user-directory-columns";

const HEADER_CLASS = "text-xs font-medium text-muted-foreground";

export function UserDirectoryHead() {
  const { t } = useTranslation();

  return (
    <div
      role="row"
      className={cn("hidden px-4 py-2.5", USER_DIRECTORY_GRID_CLASS)}
    >
      <div role="columnheader" className={HEADER_CLASS}>
        {t("settings:adminUsers.columns.user")}
      </div>
      <div role="columnheader" className={HEADER_CLASS}>
        {t("settings:adminUsers.columns.grado")}
      </div>
      <div role="columnheader" className={HEADER_CLASS}>
        {t("settings:adminUsers.columns.unit")} /{" "}
        {t("settings:adminUsers.columns.contact")}
      </div>
      <div
        role="columnheader"
        className={cn(HEADER_CLASS, USER_DIRECTORY_COLUMNS.role)}
      >
        {t("settings:adminUsers.columns.role")}
      </div>
      <div
        role="columnheader"
        className={cn(HEADER_CLASS, USER_DIRECTORY_COLUMNS.status)}
      >
        {t("settings:adminUsers.columns.status")}
      </div>
      <div
        role="columnheader"
        className={cn(
          HEADER_CLASS,
          "flex justify-end",
          USER_DIRECTORY_COLUMNS.actions,
        )}
      >
        <span className="sr-only">
          {t("settings:adminUsers.columns.actions")}
        </span>
      </div>
    </div>
  );
}
