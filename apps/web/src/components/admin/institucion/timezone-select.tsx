import { useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatTimeZoneOptionLabel,
  getAvailableIanaTimeZones,
} from "@/lib/timezone";

type Props = {
  id?: string;
  value: string;
  onChange: (nextTimeZone: string) => void;
  ariaLabel?: string;
  className?: string;
};

export function TimezoneSelect({
  id,
  value,
  onChange,
  ariaLabel = "Zona horaria IANA",
  className = "min-h-11 w-full sm:w-80 xl:min-h-8",
}: Props) {
  const normalized = value.trim() || "UTC";

  const options = useMemo(
    () =>
      getAvailableIanaTimeZones(normalized).map((tz) => ({
        value: tz,
        label: formatTimeZoneOptionLabel(tz),
      })),
    [normalized],
  );

  const selectedLabel =
    options.find((item) => item.value === normalized)?.label ??
    formatTimeZoneOptionLabel(normalized);

  return (
    <Select
      value={normalized}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
    >
      <SelectTrigger
        id={id}
        size="sm"
        className={className}
        aria-label={ariaLabel}
      >
        <SelectValue>{selectedLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
