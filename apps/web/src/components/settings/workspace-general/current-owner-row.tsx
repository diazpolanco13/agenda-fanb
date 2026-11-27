import { useTranslation } from "react-i18next";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { Badge } from "@/components/ui/badge";

type CurrentOwnerRowProps = {
  name: string;
  email: string;
  image?: string | null;
};

export function CurrentOwnerRow({ name, email, image }: CurrentOwnerRowProps) {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-3.5 px-4 py-3.5">
      <PersonaFoto name={name || email} image={image} size="md" alt="" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="truncate text-sm font-medium">{name || email}</p>
        <p className="truncate text-xs text-muted-foreground">{email}</p>
      </div>
      <Badge variant="outline" className="shrink-0">
        {t("team:roles.owner")}
      </Badge>
    </div>
  );
}
