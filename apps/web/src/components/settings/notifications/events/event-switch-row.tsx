import { useId } from "react";
import { SettingsRow } from "@/components/settings/settings-row";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type EventSwitchRowProps = {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

export function EventSwitchRow({
  title,
  description,
  checked,
  onCheckedChange,
}: EventSwitchRowProps) {
  const id = useId();

  return (
    <SettingsRow
      title={<Label htmlFor={id}>{title}</Label>}
      description={description}
    >
      <Switch
        id={id}
        aria-label={title}
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
    </SettingsRow>
  );
}
