import { CircleAlertIcon, RefreshCwIcon } from "lucide-react";
import { SettingsRow } from "@/components/settings/settings-row";
import { Button } from "@/components/ui/button";

type DirectoryErrorRowProps = {
  message: string;
  retryLabel: string;
  onRetry: () => void;
};

export function DirectoryErrorRow({
  message,
  retryLabel,
  onRetry,
}: DirectoryErrorRowProps) {
  return (
    <SettingsRow icon={<CircleAlertIcon />} title={message}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 xl:min-h-8"
        onClick={onRetry}
      >
        <RefreshCwIcon aria-hidden="true" />
        {retryLabel}
      </Button>
    </SettingsRow>
  );
}
