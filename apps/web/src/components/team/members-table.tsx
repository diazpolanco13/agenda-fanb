import { DEFAULT_ROLE_NAMES } from "@kaneo/permissions";
import {
  CopyIcon,
  EllipsisIcon,
  MailIcon,
  PencilIcon,
  ShieldIcon,
  TrashIcon,
  MailXIcon,
  SearchIcon,
  UserMinusIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import useCancelInvitation from "@/hooks/mutations/workspace-user/use-cancel-invitation";
import useDeleteWorkspaceUser from "@/hooks/mutations/workspace-user/use-delete-workspace-user";
import useUpdateWorkspaceUserRole from "@/hooks/mutations/workspace-user/use-update-workspace-user-role";
import useWorkspaceRoles from "@/hooks/queries/workspace/use-workspace-roles";
import useGetMyProjectAccess from "@/hooks/queries/workspace-users/use-get-my-project-access";
import useGetWorkspaceProjectAccess from "@/hooks/queries/workspace-users/use-get-workspace-project-access";
import { useCopyInvitationLink } from "@/hooks/use-copy-invitation-link";
import { useInvitacionesPorCorreo } from "@/hooks/use-alta-usuarios-access";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { cn } from "@/lib/cn";
import { formatDateMedium } from "@/lib/format";
import { toast } from "@/lib/toast";
import type {
  WorkspaceUser,
  WorkspaceUserInvitation,
} from "@/types/workspace-user";
import { useAuth } from "../providers/auth-provider/hooks/use-auth";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "../ui/input-group";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import MemberProjectAccessDialog from "./member-project-access-dialog";
import {
  ALL_PROJECTS_ACCESS,
  type ProjectAccessValue,
} from "./project-access/project-access-value";
import { findMemberProjectAccess } from "./project-access/find-member-project-access";
import { getInvitationProjectAccess } from "./project-access/get-invitation-project-access";

type Props = {
  workspaceId: string;
  invitations: WorkspaceUserInvitation[];
  users: WorkspaceUser[];
};

// Names that are NOT "truly custom": viewer/member/admin are seeded as
// editable workspace_role rows on every workspace creation, and owner is a
// static built-in. The Select already lists them as built-ins, so we filter
// them out of the custom-roles tail to avoid duplicate options.
const RESERVED_ROLE_NAMES = new Set<string>([...DEFAULT_ROLE_NAMES, "owner"]);

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function useIsCompactViewport(maxWidth = 1279): boolean {
  const [isCompact, setIsCompact] = useState(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return false;
    }
    return window.matchMedia(`(max-width: ${maxWidth}px)`).matches;
  });

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mql = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const onChange = () => setIsCompact(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [maxWidth]);

  return isCompact;
}

function MembersTable({ workspaceId, invitations, users }: Props) {
  const { t } = useTranslation();
  const isCompact = useIsCompactViewport();
  const [memberToDelete, setMemberToDelete] = useState<WorkspaceUser | null>(
    null,
  );
  const [invitationToCancel, setInvitationToCancel] =
    useState<WorkspaceUserInvitation | null>(null);
  const [accessTarget, setAccessTarget] = useState<{
    userId: string;
    name: string;
    access: ProjectAccessValue;
  } | null>(null);
  const [isAccessDialogOpen, setIsAccessDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  const { user: currentUser } = useAuth();
  const { mutateAsync: deleteWorkspaceUser, isPending: isDeleting } =
    useDeleteWorkspaceUser();
  const { mutateAsync: cancelInvitation, isPending: isCancelling } =
    useCancelInvitation();
  const { mutateAsync: updateMemberRole } = useUpdateWorkspaceUserRole();
  const { copy: copyInvitationLink } = useCopyInvitationLink();
  const { data: allWorkspaceRoles = [] } = useWorkspaceRoles(workspaceId);
  const { canManageTeam, canUpdateMembers, canRemoveMembers, canInviteUsers } =
    useWorkspacePermission();
  const canChangeRoles = Boolean(canManageTeam());
  const canManageProjectAccess = Boolean(canUpdateMembers());
  const canRemove = Boolean(canRemoveMembers());
  const canInvite = Boolean(canInviteUsers());
  const invitacionesPorCorreo = useInvitacionesPorCorreo();
  const { data: projectAccessEntries } = useGetWorkspaceProjectAccess(
    workspaceId,
    canManageProjectAccess,
  );
  const { data: myAccess } = useGetMyProjectAccess(
    workspaceId,
    canManageProjectAccess,
  );
  const managerLimited = myAccess?.projectAccess === "selected";
  const columnCount = canManageProjectAccess ? 5 : 4;

  const describeAccess = (access: ProjectAccessValue) =>
    access.projectAccess === "all"
      ? t("team:projectAccess.allProjects")
      : t("team:projectAccess.projectCount", {
          count: access.projectIds.length,
        });

  const customRoles = allWorkspaceRoles.filter(
    (role) => !RESERVED_ROLE_NAMES.has(role.role),
  );

  // Owner first, then everyone else (stable on ties so the original
  // listMembers order is preserved within each group).
  const sortedUsers = [...users].sort((a, b) => {
    if (a.role === b.role) return 0;
    if (a.role === "owner") return -1;
    if (b.role === "owner") return 1;
    return 0;
  });

  const pendingInvitations = invitations.filter(
    (inv) => inv.status !== "accepted" && inv.status !== "canceled",
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasFilters = normalizedQuery.length > 0 || roleFilter !== "all";
  const hasAnyRecords = users.length > 0 || pendingInvitations.length > 0;

  const availableRoleFilters = useMemo(() => {
    const rolesInTable = new Set<string>();
    for (const member of sortedUsers) {
      if (member.role) rolesInTable.add(member.role);
    }
    for (const inv of pendingInvitations) {
      if (inv.role) rolesInTable.add(inv.role);
    }
    for (const r of customRoles) {
      if (r.role) rolesInTable.add(r.role);
    }
    const baseOrder = ["owner", "admin", "member", "viewer"];
    const ordered = baseOrder.filter((r) => rolesInTable.has(r));
    const extras = [...rolesInTable].filter((r) => !baseOrder.includes(r));
    return [...ordered, ...extras];
  }, [sortedUsers, pendingInvitations, customRoles]);

  const filteredUsers = useMemo(() => {
    return sortedUsers.filter((member) => {
      if (roleFilter !== "all" && member.role !== roleFilter) return false;
      if (!normalizedQuery) return true;
      const name = (member.user.name ?? "").toLowerCase();
      const email = (member.user.email ?? "").toLowerCase();
      return name.includes(normalizedQuery) || email.includes(normalizedQuery);
    });
  }, [sortedUsers, roleFilter, normalizedQuery]);

  const filteredInvitations = useMemo(() => {
    return pendingInvitations.filter((invitation) => {
      if (roleFilter !== "all" && invitation.role !== roleFilter) return false;
      if (!normalizedQuery) return true;
      return invitation.email.toLowerCase().includes(normalizedQuery);
    });
  }, [pendingInvitations, roleFilter, normalizedQuery]);

  const handleChangeRole = async (member: WorkspaceUser, role: string) => {
    if (role === member.role) return;
    try {
      await updateMemberRole({ workspaceId, memberId: member.id, role });
      toast.success(t("team:membersTable.roleUpdateSuccess"), {
        icon: ShieldCheckIcon,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("team:membersTable.roleUpdateError"),
      );
    }
  };

  const handleDeleteMember = async () => {
    if (!memberToDelete) return;
    try {
      await deleteWorkspaceUser({
        workspaceId,
        userId: memberToDelete.user.email,
      });
      toast.success(t("team:membersTable.removeSuccess"), {
        icon: UserMinusIcon,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("team:membersTable.removeError"),
      );
    } finally {
      setMemberToDelete(null);
    }
  };

  const handleCancelInvitation = async () => {
    if (!invitationToCancel) return;
    try {
      await cancelInvitation({
        invitationId: invitationToCancel.id,
        workspaceId,
      });
      toast.success(t("team:membersTable.cancelInviteSuccess"), {
        icon: MailXIcon,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("team:membersTable.cancelInviteError"),
      );
    } finally {
      setInvitationToCancel(null);
    }
  };

  const renderMemberRoleControl = (
    member: WorkspaceUser,
    showRoleSelect: boolean,
    triggerWidthClass: string,
  ) => {
    if (member.role === "owner") {
      return (
        <Badge variant="outline" className="gap-1 whitespace-nowrap">
          <ShieldIcon className="size-3" />
          {t("team:roles.owner", { defaultValue: "Owner" })}
        </Badge>
      );
    }
    if (showRoleSelect) {
      return (
        <Select
          value={member.role}
          onValueChange={(value) => {
            if (typeof value === "string" && value) {
              handleChangeRole(member, value);
            }
          }}
        >
          <SelectTrigger
            size="sm"
            className={cn(
              "min-h-11 h-11 sm:min-h-11 sm:h-11 xl:min-h-8 xl:h-8",
              triggerWidthClass,
            )}
          >
            <SelectValue>
              {t(`team:roles.${member.role}`, {
                defaultValue: capitalize(member.role),
              })}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="viewer">
              {t("team:roles.viewer", { defaultValue: "Viewer" })}
            </SelectItem>
            <SelectItem value="member">
              {t("team:roles.member", { defaultValue: "Member" })}
            </SelectItem>
            <SelectItem value="admin">
              {t("team:roles.admin", { defaultValue: "Admin" })}
            </SelectItem>
            {/* Owner is intentionally NOT offered here: the better-auth
                organization plugin requires an explicit ownership
                transfer flow (a workspace must have exactly one owner).
                That UI lives in workspace settings (TODO). */}
            {customRoles.map((r) => (
              <SelectItem key={r.id} value={r.role}>
                {capitalize(r.role)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    return (
      <Badge variant="secondary" className="capitalize whitespace-nowrap">
        {t(`team:roles.${member.role}`, {
          defaultValue: capitalize(member.role),
        })}
      </Badge>
    );
  };

  const renderMemberAccessControl = (
    member: WorkspaceUser,
    memberName: string,
    access: ProjectAccessValue,
    showAccessEdit: boolean,
    accessLabel: string,
  ) => {
    if (!projectAccessEntries) return "–";
    if (!showAccessEdit) {
      return <span className="whitespace-nowrap">{accessLabel}</span>;
    }
    return (
      <Button
        variant="ghost"
        size="sm"
        className="min-h-11 h-11 sm:min-h-11 sm:h-11 gap-1.5 px-2.5 whitespace-nowrap text-muted-foreground xl:min-h-8 xl:h-8 xl:px-2"
        aria-label={t("team:projectAccess.editAria", {
          name: memberName,
          access: accessLabel,
        })}
        onClick={() => {
          setAccessTarget({
            userId: member.userId,
            name: memberName,
            access,
          });
          setIsAccessDialogOpen(true);
        }}
      >
        {accessLabel}
        <PencilIcon className="size-3" />
      </Button>
    );
  };

  const renderMemberMenu = (member: WorkspaceUser, isSelf: boolean) => {
    if (isSelf || !canRemove) return null;
    return (
      <Menu>
        <MenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-11 sm:size-11 shrink-0 text-muted-foreground xl:size-8"
              aria-label={t("team:membersTable.ariaRemoveMember")}
            />
          }
        >
          <EllipsisIcon className="size-4" />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem onClick={() => setMemberToDelete(member)}>
            <TrashIcon className="size-4" />
            {t("team:membersTable.removeMember")}
          </MenuItem>
        </MenuPopup>
      </Menu>
    );
  };

  const renderInvitationMenu = (invitation: WorkspaceUserInvitation) => {
    if (!canInvite) return null;
    return (
      <Menu>
        <MenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-11 sm:size-11 shrink-0 text-muted-foreground xl:size-8"
              aria-label={t("team:membersTable.ariaInvitationActions")}
            />
          }
        >
          <EllipsisIcon className="size-4" />
        </MenuTrigger>
        <MenuPopup align="end">
          {invitacionesPorCorreo ? (
            <MenuItem onClick={() => copyInvitationLink(invitation.id)}>
              <CopyIcon className="size-4" />
              {t("team:invitations.copyLink")}
            </MenuItem>
          ) : null}
          <MenuItem onClick={() => setInvitationToCancel(invitation)}>
            <TrashIcon className="size-4" />
            {t("team:membersTable.cancelInvitation")}
          </MenuItem>
        </MenuPopup>
      </Menu>
    );
  };

  const getMemberRowState = (member: WorkspaceUser) => {
    const isSelf = currentUser?.id === member.userId;
    const showRoleSelect = canChangeRoles && !isSelf && member.role !== "owner";
    const access =
      member.role === "owner"
        ? ALL_PROJECTS_ACCESS
        : findMemberProjectAccess(projectAccessEntries, member.userId);
    const showAccessEdit =
      canManageProjectAccess &&
      !isSelf &&
      member.role !== "owner" &&
      !(managerLimited && access.projectAccess === "all");
    return {
      isSelf,
      showRoleSelect,
      access,
      showAccessEdit,
      accessLabel: describeAccess(access),
      memberName: member.user.name || member.user.email,
    };
  };

  const isFilteredEmpty =
    hasAnyRecords &&
    filteredUsers.length === 0 &&
    filteredInvitations.length === 0;

  return (
    <div className="@container/members min-w-0 space-y-3">
      {hasAnyRecords ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pt-3 sm:px-6">
          <InputGroup className="w-full sm:w-64 [&_input]:min-h-11 sm:[&_input]:min-h-11 xl:[&_input]:min-h-8">
            <InputGroupInput
              size="sm"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t("settings:adminUsers.searchPlaceholder")}
              aria-label={t("settings:adminUsers.searchPlaceholder")}
            />
            <InputGroupAddon align="inline-start">
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
          </InputGroup>
          {availableRoleFilters.length > 1 ? (
            <Select
              value={roleFilter}
              onValueChange={(value) => {
                if (typeof value === "string" && value) setRoleFilter(value);
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label={t("settings:adminUsers.filters.role")}
                className="min-h-11 h-11 sm:min-h-11 sm:h-11 w-full sm:w-44 xl:min-h-8 xl:h-8"
              >
                <SelectValue>
                  {roleFilter === "all"
                    ? t("settings:adminUsers.filters.anyRole")
                    : t(`team:roles.${roleFilter}`, {
                        defaultValue: capitalize(roleFilter),
                      })}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("settings:adminUsers.filters.anyRole")}
                </SelectItem>
                {availableRoleFilters.map((role) => (
                  <SelectItem key={role} value={role}>
                    {t(`team:roles.${role}`, {
                      defaultValue: capitalize(role),
                    })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 sm:min-h-11 text-muted-foreground xl:min-h-8"
              onClick={() => {
                setSearchQuery("");
                setRoleFilter("all");
              }}
            >
              {t("settings:adminUsers.filters.clear")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {isCompact ? (
        <div className="space-y-3 px-4 pb-4 sm:px-6">
          {filteredUsers.map((member) => {
            const {
              isSelf,
              showRoleSelect,
              access,
              showAccessEdit,
              accessLabel,
              memberName,
            } = getMemberRowState(member);
            return (
              <div
                key={member.user.email}
                className="space-y-3 rounded-xl border border-border/80 bg-card p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <PersonaFoto
                      userId={member.userId}
                      name={member.user.name || member.user.email}
                      image={member.user.image}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="truncate text-sm font-medium"
                          title={member.user.name || undefined}
                        >
                          {member.user.name}
                        </span>
                        {isSelf ? (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            ({t("team:members.you", { defaultValue: "You" })})
                          </span>
                        ) : null}
                        {(member.user as { banned?: boolean | null }).banned ? (
                          <Badge
                            variant="outline"
                            size="sm"
                            className="shrink-0 border-rose-600/35 bg-rose-500/10 text-[10px] text-rose-800 dark:border-rose-400/35 dark:bg-rose-400/15 dark:text-rose-300"
                          >
                            {t("team:membersTable.inactiveBadge", {
                              defaultValue: "Cuenta inactiva",
                            })}
                          </Badge>
                        ) : null}
                      </div>
                      <div
                        className="truncate text-xs text-muted-foreground"
                        title={member.user.email}
                      >
                        {member.user.email}
                      </div>
                    </div>
                  </div>
                  {renderMemberMenu(member, isSelf)}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {renderMemberRoleControl(member, showRoleSelect, "w-36")}
                    {canManageProjectAccess ? (
                      <div className="text-sm text-muted-foreground">
                        {renderMemberAccessControl(
                          member,
                          memberName,
                          access,
                          showAccessEdit,
                          accessLabel,
                        )}
                      </div>
                    ) : null}
                  </div>
                  <span className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                    {member.createdAt
                      ? formatDateMedium(member.createdAt)
                      : "–"}
                  </span>
                </div>
              </div>
            );
          })}

          {filteredInvitations.map((invitation) => (
            <div
              key={`invite-${invitation.id}`}
              className="space-y-3 rounded-xl border border-border/80 bg-card p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <MailIcon className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="truncate text-sm font-medium"
                        title={invitation.email}
                      >
                        {invitation.email}
                      </span>
                      <Badge
                        variant="outline"
                        size="sm"
                        className="shrink-0 font-mono text-[9px] uppercase tracking-wider"
                      >
                        {t("team:invitations.pendingBadge", {
                          defaultValue: "pending",
                        })}
                      </Badge>
                    </div>
                    <div className="whitespace-nowrap text-xs text-muted-foreground">
                      {invitation.expiresAt
                        ? t("team:invitations.expires", {
                            defaultValue: "Expires {{date}}",
                            date: formatDateMedium(invitation.expiresAt),
                          })
                        : "–"}
                    </div>
                  </div>
                </div>
                {renderInvitationMenu(invitation)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="capitalize">
                    {t(`team:roles.${invitation.role}`, {
                      defaultValue: capitalize(invitation.role),
                    })}
                  </Badge>
                  {canManageProjectAccess ? (
                    <span className="whitespace-nowrap text-xs text-muted-foreground">
                      {describeAccess(getInvitationProjectAccess(invitation))}
                    </span>
                  ) : null}
                </div>
                <span className="whitespace-nowrap text-xs text-muted-foreground">
                  –
                </span>
              </div>
            </div>
          ))}

          {!hasAnyRecords ? (
            <div className="rounded-xl border border-dashed border-border/80 px-4 py-14 text-center">
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <p className="text-sm font-medium text-foreground">
                  {t("team:membersTable.emptyTitle")}
                </p>
                <p className="text-xs">
                  {invitacionesPorCorreo
                    ? t("team:membersTable.emptyDescription")
                    : t("team:membersTable.emptyDescriptionCedula", {
                        defaultValue:
                          "Los usuarios se incorporan al espacio al darlos de alta por cédula en Administración › Usuarios.",
                      })}
                </p>
              </div>
            </div>
          ) : isFilteredEmpty ? (
            <div className="rounded-xl border border-dashed border-border/80 px-4 py-12 text-center">
              <div className="flex flex-col items-center gap-3 text-muted-foreground">
                <p className="text-sm font-medium text-foreground">
                  {t("settings:adminUsers.emptyTitle")}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 sm:min-h-11 xl:min-h-8"
                  onClick={() => {
                    setSearchQuery("");
                    setRoleFilter("all");
                  }}
                >
                  {t("settings:adminUsers.filters.clear")}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="w-full min-w-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="ps-4 sm:ps-6 text-foreground font-medium">
                  {t("team:membersTable.columns.name", {
                    defaultValue: "Member",
                  })}
                </TableHead>
                <TableHead className="text-foreground font-medium">
                  {t("team:membersTable.columns.role", {
                    defaultValue: "Role",
                  })}
                </TableHead>
                {canManageProjectAccess ? (
                  <TableHead className="text-foreground font-medium">
                    {t("team:membersTable.columns.projects")}
                  </TableHead>
                ) : null}
                <TableHead className="hidden @[50rem]/members:table-cell whitespace-nowrap text-foreground font-medium">
                  {t("team:membersTable.columns.joined", {
                    defaultValue: "Joined",
                  })}
                </TableHead>
                <TableHead className="w-px pe-4 sm:pe-6" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.map((member) => {
                const {
                  isSelf,
                  showRoleSelect,
                  access,
                  showAccessEdit,
                  accessLabel,
                  memberName,
                } = getMemberRowState(member);
                return (
                  <TableRow key={member.user.email}>
                    <TableCell className="ps-4 sm:ps-6 py-3">
                      <div className="flex items-center gap-3">
                        <PersonaFoto
                          userId={member.userId}
                          name={member.user.name || member.user.email}
                          image={member.user.image}
                          size="md"
                        />
                        <div className="min-w-0 max-w-[14rem] xl:max-w-none">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="truncate text-sm font-medium"
                              title={member.user.name || undefined}
                            >
                              {member.user.name}
                            </span>
                            {isSelf ? (
                              <span className="shrink-0 text-xs text-muted-foreground">
                                (
                                {t("team:members.you", { defaultValue: "You" })}
                                )
                              </span>
                            ) : null}
                            {(member.user as { banned?: boolean | null })
                              .banned ? (
                              <Badge
                                variant="outline"
                                size="sm"
                                className="shrink-0 border-rose-600/35 bg-rose-500/10 text-[10px] text-rose-800 dark:border-rose-400/35 dark:bg-rose-400/15 dark:text-rose-300"
                              >
                                {t("team:membersTable.inactiveBadge", {
                                  defaultValue: "Cuenta inactiva",
                                })}
                              </Badge>
                            ) : null}
                          </div>
                          <div
                            className="truncate text-xs text-muted-foreground"
                            title={member.user.email}
                          >
                            {member.user.email}
                          </div>
                          <div className="block @[50rem]/members:hidden text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                            {member.createdAt
                              ? formatDateMedium(member.createdAt)
                              : "–"}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      {renderMemberRoleControl(member, showRoleSelect, "w-32")}
                    </TableCell>
                    {canManageProjectAccess ? (
                      <TableCell className="py-3 text-sm text-muted-foreground">
                        {renderMemberAccessControl(
                          member,
                          memberName,
                          access,
                          showAccessEdit,
                          accessLabel,
                        )}
                      </TableCell>
                    ) : null}
                    <TableCell className="hidden @[50rem]/members:table-cell whitespace-nowrap py-3 text-sm text-muted-foreground tabular-nums">
                      <span className="whitespace-nowrap tabular-nums">
                        {member.createdAt
                          ? formatDateMedium(member.createdAt)
                          : "–"}
                      </span>
                    </TableCell>
                    <TableCell className="pe-4 sm:pe-6 py-3 text-right">
                      {renderMemberMenu(member, isSelf)}
                    </TableCell>
                  </TableRow>
                );
              })}

              {filteredInvitations.map((invitation) => (
                <TableRow key={`invite-${invitation.id}`}>
                  <TableCell className="ps-4 sm:ps-6 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <MailIcon className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="truncate text-sm font-medium"
                            title={invitation.email}
                          >
                            {invitation.email}
                          </span>
                          <Badge
                            variant="outline"
                            size="sm"
                            className="font-mono text-[9px] uppercase tracking-wider"
                          >
                            {t("team:invitations.pendingBadge", {
                              defaultValue: "pending",
                            })}
                          </Badge>
                        </div>
                        <div className="whitespace-nowrap text-xs text-muted-foreground">
                          {invitation.expiresAt
                            ? t("team:invitations.expires", {
                                defaultValue: "Expires {{date}}",
                                date: formatDateMedium(invitation.expiresAt),
                              })
                            : "–"}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="py-3">
                    <Badge variant="outline" className="capitalize">
                      {t(`team:roles.${invitation.role}`, {
                        defaultValue: capitalize(invitation.role),
                      })}
                    </Badge>
                  </TableCell>
                  {canManageProjectAccess ? (
                    <TableCell className="py-3 text-sm text-muted-foreground">
                      <span className="whitespace-nowrap">
                        {describeAccess(getInvitationProjectAccess(invitation))}
                      </span>
                    </TableCell>
                  ) : null}
                  <TableCell className="hidden @[50rem]/members:table-cell whitespace-nowrap py-3 text-sm text-muted-foreground">
                    –
                  </TableCell>
                  <TableCell className="pe-4 sm:pe-6 py-3 text-right">
                    {renderInvitationMenu(invitation)}
                  </TableCell>
                </TableRow>
              ))}

              {!hasAnyRecords ? (
                <TableRow>
                  <TableCell
                    colSpan={columnCount}
                    className="py-16 text-center"
                  >
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <p className="text-sm font-medium text-foreground">
                        {t("team:membersTable.emptyTitle")}
                      </p>
                      <p className="text-xs">
                        {invitacionesPorCorreo
                          ? t("team:membersTable.emptyDescription")
                          : t("team:membersTable.emptyDescriptionCedula", {
                              defaultValue:
                                "Los usuarios se incorporan al espacio al darlos de alta por cédula en Administración › Usuarios.",
                            })}
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : isFilteredEmpty ? (
                <TableRow>
                  <TableCell
                    colSpan={columnCount}
                    className="py-12 text-center"
                  >
                    <div className="flex flex-col items-center gap-3 text-muted-foreground">
                      <p className="text-sm font-medium text-foreground">
                        {t("settings:adminUsers.emptyTitle")}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 sm:min-h-11 xl:min-h-8"
                        onClick={() => {
                          setSearchQuery("");
                          setRoleFilter("all");
                        }}
                      >
                        {t("settings:adminUsers.filters.clear")}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      )}

      <MemberProjectAccessDialog
        workspaceId={workspaceId}
        open={isAccessDialogOpen}
        member={accessTarget}
        access={accessTarget?.access ?? ALL_PROJECTS_ACCESS}
        onOpenChange={setIsAccessDialogOpen}
      />

      <AlertDialog
        open={!!memberToDelete}
        onOpenChange={(open) => !open && setMemberToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("team:membersTable.removeDialogTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("team:membersTable.removeDialogDescription", {
                name:
                  memberToDelete?.user.name || memberToDelete?.user.email || "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose
              render={
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 xl:min-h-8"
                  disabled={isDeleting}
                />
              }
            >
              {t("common:actions.cancel")}
            </AlertDialogClose>
            <AlertDialogClose
              render={
                <Button
                  variant="destructive"
                  size="sm"
                  className="min-h-11 xl:min-h-8"
                  disabled={isDeleting}
                  onClick={handleDeleteMember}
                />
              }
            >
              <TrashIcon className="mr-2 size-4" />
              {t("team:membersTable.removeMember")}
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!invitationToCancel}
        onOpenChange={(open) => !open && setInvitationToCancel(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("team:membersTable.cancelDialogTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("team:membersTable.cancelDialogDescription", {
                email: invitationToCancel?.email ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose
              render={
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 xl:min-h-8"
                  disabled={isCancelling}
                />
              }
            >
              {t("common:actions.cancel")}
            </AlertDialogClose>
            <AlertDialogClose
              render={
                <Button
                  variant="destructive"
                  size="sm"
                  className="min-h-11 xl:min-h-8"
                  disabled={isCancelling}
                  onClick={handleCancelInvitation}
                />
              }
            >
              <TrashIcon className="mr-2 size-4" />
              {t("team:membersTable.cancelInvitation")}
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default MembersTable;
