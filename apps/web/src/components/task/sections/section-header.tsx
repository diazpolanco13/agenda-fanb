import type { ReactNode } from "react";

type SectionHeaderProps = {
  title: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
};

export function SectionHeader({ title, meta, action }: SectionHeaderProps) {
  return (
    <div className="flex min-h-11 shrink-0 items-center gap-2 xl:h-7 xl:min-h-0">
      <h3 className="font-medium text-[13px] text-foreground">{title}</h3>
      {meta}
      <span className="flex-1" />
      {action}
    </div>
  );
}
