import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { UnassignedAvatar } from "@/components/common/unassigned-avatar";
import { PersonaFoto } from "@/components/shared/persona-foto";
import { getColumnIcon } from "@/lib/column";
import { getPriorityLabel } from "@/lib/i18n/domain";
import { resolveLabelColor } from "@/lib/label-color";
import { getPriorityIcon } from "@/lib/priority";
import type { OptionMenuItem } from "@/components/common/option-menu/option-menu-item";
import type { BulkActions } from "./use-bulk-actions";

const PRIORITIES = ["urgent", "high", "medium", "low", "no-priority"];

export function useBulkOptions(actions: BulkActions) {
  const { t } = useTranslation();
  const { columns, members, labels } = actions;

  return useMemo(() => {
    const columnOptions: OptionMenuItem[] = columns.map((column) => ({
      value: column.id,
      label: column.name,
      icon: getColumnIcon(column.id, column.isFinal, column.icon),
    }));
    const priorityOptions: OptionMenuItem[] = PRIORITIES.map((priority) => ({
      value: priority,
      label: getPriorityLabel(priority),
      icon: getPriorityIcon(priority),
    }));
    const memberOptions: OptionMenuItem[] = [
      {
        value: "",
        label: t("tasks:assignee.unassigned"),
        icon: <UnassignedAvatar className="size-4 text-[8px]" />,
        pinned: true,
      },
      ...members.map((member) => ({
        value: member.id,
        label: member.name || t("common:people.someone"),
        icon: (
          <PersonaFoto
            userId={member.id}
            name={member.name}
            image={member.image}
            size="xs"
            className="size-4"
            alt=""
          />
        ),
      })),
    ];
    const labelOptions: OptionMenuItem[] = labels.map((label) => ({
      value: label.id,
      label: label.name,
      icon: (
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: resolveLabelColor(label.color) }}
        />
      ),
    }));
    return { columnOptions, priorityOptions, memberOptions, labelOptions };
  }, [columns, members, labels, t]);
}
