import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import useAdminAccess from "@/hooks/queries/admin/use-admin-access";
import useAdminRoles from "@/hooks/queries/admin/use-admin-roles";
import { getAssignableRoles } from "./get-assignable-roles";
import { useInstanceRoleLabel } from "./use-instance-role-label";

type InstanceRoleSelectProps = {
  id: string;
  value: string;
  disabled?: boolean;
  onValueChange: (role: string) => void;
};

export function InstanceRoleSelect({
  id,
  value,
  disabled,
  onValueChange,
}: InstanceRoleSelectProps) {
  const { permissions } = useAdminAccess();
  const { data: roles = [] } = useAdminRoles();
  const roleLabel = useInstanceRoleLabel();
  const assignable = getAssignableRoles(roles, permissions, value);
  const names =
    value && !assignable.includes(value) ? [...assignable, value] : assignable;

  return (
    <Select
      items={Object.fromEntries(names.map((name) => [name, roleLabel(name)]))}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next);
      }}
    >
      <SelectTrigger id={id} className="min-h-11 xl:min-h-8">
        <SelectValue>{roleLabel(value)}</SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {names.map((name) => (
          <SelectItem key={name} value={name}>
            {roleLabel(name)}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
