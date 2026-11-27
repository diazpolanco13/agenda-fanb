import { RefreshCwIcon, UserPlusIcon, UsersRoundIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { DirectoryErrorRow } from "@/components/admin/directory/directory-error-row";
import { DirectoryHeading } from "@/components/admin/directory/directory-heading";
import { DirectoryPagination } from "@/components/admin/directory/directory-pagination";
import { DirectorySearchInput } from "@/components/admin/directory/directory-search-input";
import { DirectorySkeletonRows } from "@/components/admin/directory/directory-skeleton-rows";
import { getPageCount } from "@/components/admin/directory/get-page-count";
import { useDirectoryPaging } from "@/components/admin/directory/use-directory-paging";
import { UserSecurityDialog } from "@/components/admin/user-security/user-security-dialog";
import useAuth from "@/components/providers/auth-provider/hooks/use-auth";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsEmpty } from "@/components/settings/settings-empty";
import { SettingsPage } from "@/components/settings/settings-page";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import useSyncAdminUsersSigefanb from "@/hooks/mutations/admin/use-sync-admin-users-sigefanb";
import useAdminAccess from "@/hooks/queries/admin/use-admin-access";
import useAdminRoles from "@/hooks/queries/admin/use-admin-roles";
import useAdminUsers, {
  ADMIN_USERS_PAGE_SIZE,
  ADMIN_USERS_SEARCH_MAX_LENGTH,
  type AdminUser,
} from "@/hooks/queries/admin/use-admin-users";
import useGetConfig from "@/hooks/queries/config/use-get-config";
import { cn } from "@/lib/cn";
import { canManageUser } from "./can-manage-user";
import { CreateUserDialog } from "./create-user-dialog";
import { EditUserDialog } from "./edit-user-dialog";
import type { PendingUserAction } from "./pending-user-action";
import {
  TemporaryPasswordDialog,
  type TemporaryPasswordPayload,
} from "./temporary-password-dialog";
import { UserConfirmDialog } from "./user-confirm-dialog";
import { UserDirectoryFilters } from "./user-directory-filters";
import { UserDirectoryHead } from "./user-directory-head";
import { UserDirectoryRow } from "./user-directory-row";
import {
  hasUserFilters,
  NO_USER_FILTERS,
  toAdminUserFilters,
  type UserFilterValues,
} from "./user-filters";

type UserManagementPanelProps = {
  /** Opens the directory filtered to one role, e.g. from the roles page. */
  initialRole?: string;
  /** Opens the Create user dialog immediately (e.g. from ?crear=1). */
  initialOpenCreate?: boolean;
  /** Prefills and looks up a cédula inside CreateUserDialog (e.g. from ?cedula=...). */
  initialCedula?: string;
  /** Clears ?crear / ?cedula query params when the Create user dialog closes. */
  onClearCreateSearch?: () => void;
};

function UserManagementPanel({
  initialRole,
  initialOpenCreate = false,
  initialCedula,
  onClearCreateSearch,
}: UserManagementPanelProps) {
  const { t } = useTranslation();
  const { user: currentUser } = useAuth();
  const { search, setSearch, debouncedSearch, page, setPage } =
    useDirectoryPaging();
  const { data: config } = useGetConfig();
  const { permissions } = useAdminAccess();
  const { data: roles = [] } = useAdminRoles();
  const { mutate: syncSigefanb, isPending: isSyncing } =
    useSyncAdminUsersSigefanb();
  const [filters, setFilters] = useState<UserFilterValues>({
    ...NO_USER_FILTERS,
    role: initialRole ?? "",
  });
  const [isCreating, setIsCreating] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [securityUser, setSecurityUser] = useState<AdminUser | null>(null);
  const [isSecurityOpen, setIsSecurityOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingUserAction | null>(
    null,
  );
  const [temporaryPasswordPayload, setTemporaryPasswordPayload] =
    useState<TemporaryPasswordPayload | null>(null);

  const { data, isLoading, isFetching, isError, refetch } = useAdminUsers(
    debouncedSearch,
    page,
    toAdminUserFilters(filters),
  );

  const total = data?.total ?? 0;
  const pageCount = getPageCount(total, ADMIN_USERS_PAGE_SIZE);
  const users = data?.users ?? [];
  const gradosDisponibles = data?.gradosDisponibles ?? [];
  const isSearchActive =
    debouncedSearch.trim().length > 0 || hasUserFilters(filters);
  const hasError = !isLoading && isError;
  const isEmpty = !isLoading && !isError && users.length === 0;
  const countLabel = !data
    ? undefined
    : isSearchActive
      ? t("settings:adminUsers.searchCount", { count: total })
      : total;

  if (data && page >= pageCount) {
    setPage(pageCount - 1);
  }

  const changeFilters = (next: UserFilterValues) => {
    setFilters(next);
    setPage(0);
  };

  const canSync = permissions.includes("users:update");
  const canCreate = permissions.includes("users:create");

  useEffect(() => {
    if (canCreate && (initialOpenCreate || Boolean(initialCedula))) {
      setIsCreating(true);
    }
  }, [canCreate, initialOpenCreate, initialCedula]);

  return (
    <SettingsPage
      className="max-w-6xl"
      title={t("settings:adminUsers.title")}
      description={t("settings:adminUsers.subtitle")}
      actions={
        canSync || canCreate ? (
          <div className="flex flex-wrap items-center gap-2">
            {canSync ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 xl:min-h-8"
                disabled={isSyncing}
                onClick={() => syncSigefanb()}
              >
                <RefreshCwIcon
                  className={cn(isSyncing && "animate-spin")}
                  aria-hidden="true"
                />
                {isSyncing
                  ? t("settings:adminUsers.sigefanb.syncing")
                  : t("settings:adminUsers.sigefanb.syncButton")}
              </Button>
            ) : null}
            {canCreate ? (
              <Button
                type="button"
                size="sm"
                className="min-h-11 xl:min-h-8"
                onClick={() => setIsCreating(true)}
              >
                <UserPlusIcon aria-hidden="true" />
                {t("settings:adminUsers.create.open")}
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      <SettingsSection
        title={
          <DirectoryHeading
            title={t("settings:adminUsers.directoryTitle")}
            count={countLabel}
            refreshingLabel={
              isFetching && !isLoading
                ? t("settings:adminUsers.refreshing")
                : undefined
            }
          />
        }
        action={
          <DirectorySearchInput
            value={search}
            onValueChange={setSearch}
            maxLength={ADMIN_USERS_SEARCH_MAX_LENGTH}
            placeholder={t("settings:adminUsers.searchPlaceholder")}
            label={t("settings:adminUsers.searchLabel")}
          />
        }
      >
        <UserDirectoryFilters
          values={filters}
          roles={roles}
          gradosDisponibles={gradosDisponibles}
          onChange={changeFilters}
        />
        <SettingsCard>
          {hasError ? (
            <DirectoryErrorRow
              message={t("settings:adminUsers.loadError")}
              retryLabel={t("settings:adminUsers.retry")}
              onRetry={() => refetch()}
            />
          ) : isEmpty ? (
            <SettingsEmpty
              icon={<UsersRoundIcon />}
              title={t("settings:adminUsers.emptyTitle")}
              description={t("settings:adminUsers.emptyDescription")}
              action={
                search || hasUserFilters(filters) ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11 xl:min-h-8"
                    onClick={() => {
                      setSearch("");
                      changeFilters(NO_USER_FILTERS);
                    }}
                  >
                    {t("settings:adminUsers.clearSearch")}
                  </Button>
                ) : null
              }
            />
          ) : (
            <div
              role="table"
              aria-label={t("settings:adminUsers.directoryTitle")}
              className="min-w-0 w-full divide-y divide-border"
            >
              <UserDirectoryHead />
              {isLoading ? (
                <DirectorySkeletonRows withAvatar />
              ) : (
                users.map((user) => (
                  <UserDirectoryRow
                    key={user.id}
                    user={user}
                    isSelf={user.id === currentUser?.id}
                    canSendPasswordReset={config?.disableLoginForm !== true}
                    permissions={permissions}
                    canManage={canManageUser(user.role, roles, permissions)}
                    onEdit={() => setEditingUser(user)}
                    onOpenSecurity={() => {
                      setSecurityUser(user);
                      setIsSecurityOpen(true);
                    }}
                    onAction={(type) => setPendingAction({ type, user })}
                  />
                ))
              )}
            </div>
          )}
          {!isLoading && !isError && !isEmpty ? (
            <DirectoryPagination
              page={page}
              pageCount={pageCount}
              disabled={isFetching}
              onPageChange={setPage}
              label={t("settings:adminUsers.pagination", {
                current: page + 1,
                total: pageCount,
              })}
              previousLabel={t("settings:adminUsers.previous")}
              nextLabel={t("settings:adminUsers.next")}
            />
          ) : null}
        </SettingsCard>
      </SettingsSection>

      <CreateUserDialog
        open={isCreating}
        initialCedula={initialCedula}
        onOpenChange={(next) => {
          setIsCreating(next);
          if (!next) {
            onClearCreateSearch?.();
          }
        }}
        onTemporaryPassword={setTemporaryPasswordPayload}
      />

      <EditUserDialog
        user={editingUser}
        currentUserId={currentUser?.id}
        onUserUpdated={setEditingUser}
        onClose={() => setEditingUser(null)}
        onResetPassword={(user) => {
          setEditingUser(null);
          setPendingAction({ type: "generateTemporaryPassword", user });
        }}
      />

      <UserSecurityDialog
        user={securityUser}
        isSelf={securityUser?.id === currentUser?.id}
        open={isSecurityOpen}
        onOpenChange={setIsSecurityOpen}
      />

      <UserConfirmDialog
        action={pendingAction}
        onClose={() => setPendingAction(null)}
        onTemporaryPassword={setTemporaryPasswordPayload}
      />

      <TemporaryPasswordDialog
        payload={temporaryPasswordPayload}
        onClose={() => setTemporaryPasswordPayload(null)}
      />
    </SettingsPage>
  );
}

export default UserManagementPanel;
