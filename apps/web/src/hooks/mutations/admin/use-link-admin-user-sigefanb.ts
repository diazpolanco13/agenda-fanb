import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import useAuth from "@/components/providers/auth-provider/hooks/use-auth";
import { linkAdminUserSigefanb } from "@/fetchers/admin/link-admin-user-sigefanb";
import { invalidateUserProfileQueries } from "@/hooks/mutations/invalidate-user-profile-queries";
import { ADMIN_USERS_QUERY_KEY } from "@/hooks/queries/admin/use-admin-users";
import { toast } from "@/lib/toast";

function useLinkAdminUserSigefanb() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { user: authUser, refetchUser } = useAuth();

  return useMutation({
    mutationFn: linkAdminUserSigefanb,
    onSuccess: async (updatedUser) => {
      toast.success(t("settings:adminUsers.linkSigefanb.toastSuccess"));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["current-user"] }),
        invalidateUserProfileQueries(queryClient),
      ]);
      if (updatedUser.id === authUser?.id) {
        await refetchUser();
      }
    },
    onError: (error) => {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t("settings:adminUsers.linkSigefanb.toastError"),
      );
    },
  });
}

export default useLinkAdminUserSigefanb;
