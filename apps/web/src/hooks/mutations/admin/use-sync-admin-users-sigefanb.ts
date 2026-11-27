import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCwIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { syncAdminUsersSigefanb } from "@/fetchers/admin/sync-admin-users-sigefanb";
import { ADMIN_USERS_QUERY_KEY } from "@/hooks/queries/admin/use-admin-users";
import { toast } from "@/lib/toast";

function useSyncAdminUsersSigefanb() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: syncAdminUsersSigefanb,
    onSuccess: (result) => {
      if (result.degraded) {
        toast.warning(t("settings:adminUsers.sigefanb.syncDegraded"));
      } else {
        toast.success(
          t("settings:adminUsers.sigefanb.syncSuccess", {
            profiles: result.updatedProfiles,
            personas: result.updatedPersonas,
          }),
          { icon: RefreshCwIcon },
        );
      }
      queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY });
    },
    onError: (error) => {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t("settings:adminUsers.sigefanb.syncError"),
      );
    },
  });
}

export default useSyncAdminUsersSigefanb;
