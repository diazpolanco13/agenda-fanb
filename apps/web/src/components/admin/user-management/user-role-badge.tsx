import { Badge } from "@/components/ui/badge";
import { useInstanceRoleLabel } from "./use-instance-role-label";

type UserRoleBadgeProps = {
  role: string;
};

export function UserRoleBadge({ role }: UserRoleBadgeProps) {
  const roleLabel = useInstanceRoleLabel();
  const label = roleLabel(role);

  return role === "user" ? (
    <Badge
      variant="secondary"
      title={label}
      className="px-1.5 text-muted-foreground"
    >
      {label}
    </Badge>
  ) : (
    <Badge
      variant="outline"
      title={label}
      className="max-w-full truncate px-1.5"
    >
      {label}
    </Badge>
  );
}
