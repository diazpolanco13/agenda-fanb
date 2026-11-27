import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function ReferenceStatusButton({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "relative flex size-11 xl:size-6 -ml-2 xl:-ml-0.5 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default [&_svg]:size-3.5",
        className,
      )}
      {...props}
    />
  );
}
