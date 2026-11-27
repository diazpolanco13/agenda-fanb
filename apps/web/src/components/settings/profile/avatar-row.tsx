import { Loader2, ImageMinusIcon, ImageUpIcon } from "lucide-react";
import { type ChangeEvent, type ReactNode, useRef } from "react";
import { useTranslation } from "react-i18next";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { Button } from "@/components/ui/button";
import useRemoveUserAvatar from "@/hooks/mutations/use-remove-user-avatar";
import useUpdateUserAvatar from "@/hooks/mutations/use-update-user-avatar";
import { ACCEPTED_AVATAR_TYPES } from "@/lib/prepare-avatar-image";
import { toast } from "@/lib/toast";

type AvatarRowProps = {
  name: string | undefined;
  image: string | null | undefined;
  refetchUser: () => Promise<unknown>;
  managedNote?: ReactNode;
};

export function AvatarRow({
  name,
  image,
  refetchUser,
  managedNote,
}: AvatarRowProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const { mutateAsync: updateAvatar, isPending: isUploading } =
    useUpdateUserAvatar();
  const { mutateAsync: removeAvatar, isPending: isRemoving } =
    useRemoveUserAvatar();
  const isBusy = isUploading || isRemoving;
  // With a managed picture, only an earlier Kaneo upload can be removed.
  const canRemove = managedNote
    ? Boolean(image?.startsWith("/api/user/avatar/"))
    : Boolean(image);

  const handleSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      await updateAvatar(file);
      await refetchUser();
      toast.success(t("settings:informationPage.avatar.updateSuccess"), {
        icon: ImageUpIcon,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:informationPage.avatar.updateError"),
      );
    }
  };

  const handleRemove = async () => {
    try {
      await removeAvatar();
      await refetchUser();
      toast.success(t("settings:informationPage.avatar.removeSuccess"), {
        icon: ImageMinusIcon,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:informationPage.avatar.removeError"),
      );
    }
  };

  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <PersonaFoto
          name={name}
          image={image}
          size="md"
          className="size-10"
          alt=""
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="break-words leading-snug text-sm font-medium">
            {t("settings:informationPage.profilePicture")}
          </p>
          <p className="text-xs text-muted-foreground">
            {managedNote ?? t("settings:informationPage.avatar.hint")}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canRemove ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 text-muted-foreground xl:min-h-8"
            disabled={isBusy}
            onClick={handleRemove}
          >
            {t("settings:informationPage.avatar.remove")}
          </Button>
        ) : null}
        {managedNote ? null : (
          <>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_AVATAR_TYPES}
              className="hidden"
              onChange={handleSelected}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 w-28 xl:min-h-8 xl:w-24"
              disabled={isBusy}
              onClick={() => inputRef.current?.click()}
            >
              {isUploading ? <Loader2 className="animate-spin" /> : null}
              {t("settings:informationPage.avatar.upload")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
