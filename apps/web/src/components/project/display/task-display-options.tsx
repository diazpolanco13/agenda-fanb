import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SortConfig } from "@/lib/sort-tasks";
import { useUserPreferencesStore } from "@/store/user-preferences";
import { CardFieldToggles } from "./card-field-toggles";
import { CustomFieldToggles } from "./custom-field-toggles";
import { DisplaySection } from "./display-section";
import { ProjectBackgroundSwitch } from "./project-background-switch";
import { MANUAL_SORT } from "./sort-fields";
import { SortOrderControl } from "./sort-order-control";

type TaskDisplayOptionsProps = {
  projectId: string;
  sort: SortConfig;
  onSortChange: (sort: SortConfig) => void;
  layout: "cards" | "rows";
  showBackgroundSwitch?: boolean;
  groupBy?: "status" | "granUnidad";
  onGroupByChange?: (value: "status" | "granUnidad") => void;
};

export function TaskDisplayOptions({
  projectId,
  sort,
  onSortChange,
  layout,
  showBackgroundSwitch = false,
  groupBy = "status",
  onGroupByChange,
}: TaskDisplayOptionsProps) {
  const { t } = useTranslation();
  const resetDisplayPreferences = useUserPreferencesStore(
    (state) => state.resetDisplayPreferences,
  );

  return (
    <>
      <DisplaySection>
        <div className="space-y-2.5">
          <SortOrderControl sort={sort} onSortChange={onSortChange} />
          {onGroupByChange && (
            <div className="flex items-center gap-2">
              <span className="flex-1 text-sm">Agrupar por</span>
              <Select
                value={groupBy}
                onValueChange={(value) => {
                  if (value === "status" || value === "granUnidad") {
                    onGroupByChange(value);
                  }
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-40"
                  aria-label="Agrupar por"
                  data-testid="board-group-by-select"
                >
                  <SelectValue>
                    {groupBy === "granUnidad" ? "Gran Unidad" : "Estado"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="status">Estado</SelectItem>
                  <SelectItem value="granUnidad">Gran Unidad</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </DisplaySection>
      <DisplaySection
        title={
          layout === "cards"
            ? t("tasks:display.showOnCards")
            : t("tasks:display.showOnRows")
        }
      >
        <div className="flex flex-col gap-3">
          <CardFieldToggles />
          <CustomFieldToggles projectId={projectId} />
        </div>
      </DisplaySection>
      {showBackgroundSwitch && (
        <DisplaySection>
          <ProjectBackgroundSwitch />
        </DisplaySection>
      )}
      <div className="flex justify-end px-2 py-1.5">
        <Button
          variant="ghost"
          size="xs"
          onClick={() => {
            resetDisplayPreferences();
            onSortChange(MANUAL_SORT);
            onGroupByChange?.("status");
          }}
        >
          {t("common:actions.reset")}
        </Button>
      </div>
    </>
  );
}
