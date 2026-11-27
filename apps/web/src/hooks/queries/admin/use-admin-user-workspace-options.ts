import { useQuery } from "@tanstack/react-query";
import { getAdminUserWorkspaceOptions } from "@/fetchers/admin/get-admin-user-workspace-options";

export const ADMIN_USER_WORKSPACE_OPTIONS_QUERY_KEY = [
  "admin",
  "user-workspace-options",
] as const;

export function useAdminUserWorkspaceOptions(enabled = true) {
  return useQuery({
    queryKey: ADMIN_USER_WORKSPACE_OPTIONS_QUERY_KEY,
    queryFn: getAdminUserWorkspaceOptions,
    enabled,
  });
}

export default useAdminUserWorkspaceOptions;
