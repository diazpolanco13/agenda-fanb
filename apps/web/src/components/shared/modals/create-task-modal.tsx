import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useParams } from "@tanstack/react-router";
import { addDays, isBefore, startOfDay } from "date-fns";
import { produce } from "immer";
import {
  CalendarIcon,
  Check,
  ChevronDown,
  CircleAlert,
  FolderKanban,
  Lock,
  Plus,
  ScrollText,
  Search,
  Shield,
  ShieldAlert,
  SquarePlusIcon,
  Tag,
  TagIcon,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DatePickerMenu } from "@/components/common/date-picker/date-picker-menu";
import {
  CONFIDENTIALITY_LABELS,
  type ConfidentialityLevel,
} from "@/components/confidentiality/confidentiality-badge";
import { CustomFieldChip } from "@/components/custom-fields/custom-field-chip";
import {
  EjeObjetivoSelector,
  type EjeObjetivoValue,
} from "@/components/grandes-unidades/eje-objetivo-selector";
import { UnidadesMultiSelect } from "@/components/grandes-unidades/unidades-multi-select";
import {
  findMissingRequiredFields,
  isCustomFieldValueEmpty,
} from "@/components/custom-fields/missing-required-fields";
import type { CustomFieldDefinition } from "@/components/project/custom-fields/types";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import { ResponsableTypeBadge } from "@/components/responsables/responsable-type-badge";
import { SigefanbPersonSearch } from "@/components/sigefanb/sigefanb-person-search";
import TaskDescriptionEditor from "@/components/task/task-description-editor";
import TaskDueDatePicker from "@/components/task/task-due-date-picker";
import { TaskRecurrenceBadge } from "@/components/task/task-recurrence-badge";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import icons from "@/constants/project-icons";
import { getApiUrl } from "@/fetchers/get-api-url";
import { upsertPersonaSigefanb } from "@/fetchers/personas";
import type { SigefanbPersonalItem } from "@/fetchers/sigefanb";
import useAttachLabelToTask from "@/hooks/mutations/label/use-attach-label-to-task";
import useCreateLabel from "@/hooks/mutations/label/use-create-label";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import useGetCustomFieldsByProject from "@/hooks/queries/custom-field/use-get-custom-fields-by-project";
import { useGrandesUnidades } from "@/hooks/queries/grandes-unidades/use-grandes-unidades";
import useGetLabelsByWorkspace from "@/hooks/queries/label/use-get-labels-by-workspace";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useAutoGrowTextarea } from "@/hooks/use-auto-grow-textarea";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { getColumnIcon } from "@/lib/column";
import { formatDateMedium } from "@/lib/format";
import { getStatusDisplayLabel } from "@/lib/i18n/domain";
import { resolveLabelColor } from "@/lib/label-color";
import { rankInsignia } from "@/lib/military-assets";
import { getPriorityIcon } from "@/lib/priority";
import { stripLineBreaks } from "@/lib/strip-line-breaks";
import { toast } from "@/lib/toast";
import { uploadDraftAsset } from "@/lib/upload-draft-asset";
import useProjectStore from "@/store/project";
import type Task from "@/types/task";
import type { TaskRecurrence } from "@/types/task/recurrence";
import { getInitialTaskColumn } from "./initial-task-column";

type CreateTaskModalProps = {
  open: boolean;
  onClose: () => void;
  status?: string;
  projectId?: string;
  instant?: boolean;
};

type Priority = "no-priority" | "low" | "medium" | "high" | "urgent";

type LabelColor =
  | "gray"
  | "dark-gray"
  | "purple"
  | "teal"
  | "green"
  | "yellow"
  | "orange"
  | "pink"
  | "red"
  | "blue"
  | "sky"
  | "cyan"
  | "fuchsia";

type Label = {
  id: string;
  name: string;
  color: string;
  taskId: string | null;
  workspaceId: string;
  createdAt: string;
};

type AssigneeOption = {
  id: string;
  userId?: string | null;
  personaId?: string | null;
  esExterno?: boolean;
  name: string;
  fotoUrl?: string | null;
  image: string | null;
  cedula?: string | null;
  nacionalidad?: string | null;
  grado?: string | null;
  componente?: string | null;
  unidad?: string | null;
  cargo?: string | null;
  telefono?: string | null;
  correo?: string | null;
};

type PopoverStep = "select" | "color";

const primaryFieldButtonClass =
  "flex min-h-11 xl:min-h-9.5 w-full min-w-0 items-center justify-start gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60";

const secondaryChipButtonClass =
  "inline-flex min-h-11 xl:min-h-8 items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function normalizeTask(
  task: Partial<Task> &
    Pick<Task, "id" | "title" | "status" | "projectId" | "createdAt">,
): Task {
  return {
    ...task,
    number: task.number ?? null,
    description: task.description ?? null,
    priority: task.priority ?? null,
    startDate: task.startDate ?? null,
    dueDate: task.dueDate ?? null,
    position: task.position ?? 0,
    userId: task.userId ?? null,
    assigneeId: task.assigneeId ?? task.userId ?? null,
    assigneeName: task.assigneeName ?? null,
    assigneeImage: task.assigneeImage ?? null,
    labels: task.labels ?? [],
    externalLinks: task.externalLinks ?? [],
  };
}

function CreateTaskModalContent({
  open,
  onClose,
  status,
  projectId,
  instant = false,
}: CreateTaskModalProps) {
  const { t } = useTranslation();
  const { project, setProject } = useProjectStore();

  const labelColors = useMemo(
    () =>
      [
        {
          value: "gray" as LabelColor,
          labelKey: "stone" as const,
          color: "var(--color-stone-500)",
        },
        {
          value: "dark-gray" as LabelColor,
          labelKey: "slate" as const,
          color: "var(--color-slate-500)",
        },
        {
          value: "purple" as LabelColor,
          labelKey: "lavender" as const,
          color: "var(--color-violet-500)",
        },
        {
          value: "teal" as LabelColor,
          labelKey: "sage" as const,
          color: "var(--color-emerald-600)",
        },
        {
          value: "green" as LabelColor,
          labelKey: "forest" as const,
          color: "var(--color-green-600)",
        },
        {
          value: "yellow" as LabelColor,
          labelKey: "amber" as const,
          color: "var(--color-amber-600)",
        },
        {
          value: "orange" as LabelColor,
          labelKey: "terracotta" as const,
          color: "var(--color-orange-600)",
        },
        {
          value: "pink" as LabelColor,
          labelKey: "rose" as const,
          color: "var(--color-rose-600)",
        },
        {
          value: "red" as LabelColor,
          labelKey: "crimson" as const,
          color: "var(--color-red-600)",
        },
        {
          value: "blue" as LabelColor,
          labelKey: "ocean" as const,
          color: "var(--color-blue-600)",
        },
        {
          value: "sky" as LabelColor,
          labelKey: "sky" as const,
          color: "var(--color-sky-500)",
        },
        {
          value: "cyan" as LabelColor,
          labelKey: "lagoon" as const,
          color: "var(--color-cyan-600)",
        },
        {
          value: "fuchsia" as LabelColor,
          labelKey: "orchid" as const,
          color: "var(--color-fuchsia-600)",
        },
      ].map(({ labelKey, ...rest }) => ({
        ...rest,
        label: t(`common:modals.createTask.labelColors.${labelKey}`),
      })),
    [t],
  );
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: workspace } = useActiveWorkspace();
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(
    workspace?.id || "",
  );
  const { mutateAsync: createLabel } = useCreateLabel();
  const { mutateAsync: attachLabel } = useAttachLabelToTask();
  const { data: workspaceLabels = [] } = useGetLabelsByWorkspace(
    workspace?.id || "",
  );
  const workspacePermission = useWorkspacePermission();
  const { canCreateTasks, canCreateLabels, canAssignTasks } =
    workspacePermission;
  const canCreateTaskCapability = canCreateTasks();
  const canCreateLabelCapability = canCreateLabels();
  const canUpdateLabelCapability =
    workspacePermission.canUpdateLabels?.() ?? true;
  const canAssignTaskCapability = canAssignTasks();

  const [title, setTitle] = useState("");
  const titleRef = useAutoGrowTextarea(title);
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("no-priority");
  const [selectedStatus, setSelectedStatus] = useState<string | undefined>(
    undefined,
  );
  const [assigneeId, setAssigneeId] = useState("");
  const [responsablePersonaId, setResponsablePersonaId] = useState<
    string | null
  >(null);
  const [provisionedAssignee, setProvisionedAssignee] =
    useState<AssigneeOption | null>(null);
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [recurrence, setRecurrence] = useState<TaskRecurrence | null>(null);
  const [startDateOpen, setStartDateOpen] = useState(false);
  const [dueDateOpen, setDueDateOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState("");
  const [statusOpen, setStatusOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [assigneeTab, setAssigneeTab] = useState<"members" | "sigefanb">(() =>
    canAssignTaskCapability ? "sigefanb" : "members",
  );
  const [isProvisioningAssignee, setIsProvisioningAssignee] = useState(false);
  const [createMore, setCreateMore] = useState(false);
  const [labels, setLabels] = useState<Label[]>([]);
  const [discardConfirmationOpen, setDiscardConfirmationOpen] = useState(false);

  const [labelsOpen, setLabelsOpen] = useState(false);
  const [labelsStep, setLabelsStep] = useState<PopoverStep>("select");
  const [searchValue, setSearchValue] = useState("");
  const [selectedColor, setSelectedColor] = useState<LabelColor>("blue");
  const [newLabelName, setNewLabelName] = useState("");
  const [isCreatingLabel, setIsCreatingLabel] = useState(false);
  const [confidentialityLevel, setConfidentialityLevel] =
    useState<ConfidentialityLevel>("publica_interna");
  const [confidentialityOpen, setConfidentialityOpen] = useState(false);
  const [isOrder, setIsOrder] = useState(false);
  const [orderOrigin, setOrderOrigin] = useState<
    "discurso" | "audiencia" | "verbal" | "escrita"
  >("audiencia");
  const [orderQuote, setOrderQuote] = useState("");
  const [granUnidadIds, setGranUnidadIds] = useState<string[]>([]);
  const [clasificacion, setClasificacion] = useState<EjeObjetivoValue>({
    ejeId: null,
    ejeAccion: null,
    objetivoId: null,
    objetivoEstrategico: null,
  });
  const { data: grandesUnidadesData } = useGrandesUnidades(workspace?.id);

  const routeProjectId =
    location.pathname.match(/\/project\/([^/]+)/)?.[1] ?? null;
  const explicitProjectId = projectId || routeProjectId || "";
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const { data: workspaceProjects } = useGetProjects({
    workspaceId: workspace?.id || "",
  });
  // Only a project from this workspace's query may receive new content.
  // The global project store can still contain the last visited workspace.
  const resolvedProject = workspaceProjects?.find(
    (candidate) => candidate.id === (explicitProjectId || selectedProjectId),
  );
  const resolvedProjectId = resolvedProject?.id ?? "";
  const filteredProjects = useMemo(() => {
    const list = workspaceProjects ?? [];
    const needle = projectSearch.trim().toLowerCase();
    if (!needle) return list;
    return list.filter(
      (candidate) =>
        candidate.name.toLowerCase().includes(needle) ||
        candidate.slug.toLowerCase().includes(needle),
    );
  }, [workspaceProjects, projectSearch]);

  const { data: projectMembers } = useGetProjectMembers({
    workspaceId: workspace?.id || "",
    projectId: resolvedProjectId,
  });
  const workspaceAssigneeOptions = useMemo<AssigneeOption[]>(
    () =>
      (workspaceUsers?.members ?? [])
        .filter((member) => {
          const user = member.user as
            | (typeof member.user & { banned?: boolean | null })
            | undefined;
          return !user?.banned;
        })
        .map((member) => {
          const user = member.user as
            | (typeof member.user & Partial<AssigneeOption>)
            | undefined;
          return {
            id: member.userId,
            name: user?.name ?? "",
            fotoUrl: user?.fotoUrl ?? null,
            image: user?.image ?? null,
            cedula: user?.cedula ?? null,
            nacionalidad: user?.nacionalidad ?? null,
            grado: user?.grado ?? null,
            componente: user?.componente ?? null,
            unidad: user?.unidad ?? null,
          };
        }),
    [workspaceUsers?.members],
  );
  const projectMembersPending =
    Boolean(resolvedProjectId) && projectMembers === undefined;
  const assigneeUnconfirmed =
    Boolean(assigneeId) && !responsablePersonaId && projectMembersPending;
  const assigneeOptions = useMemo<AssigneeOption[]>(
    () =>
      resolvedProjectId
        ? (projectMembers ?? []).map((member) => {
            const meta = member as typeof member & Partial<AssigneeOption>;
            return {
              id: member.id,
              userId: member.id,
              esExterno: false,
              name: member.name,
              fotoUrl: meta.fotoUrl ?? null,
              image: member.image,
              cedula: meta.cedula ?? null,
              nacionalidad: meta.nacionalidad ?? null,
              grado: meta.grado ?? null,
              componente: meta.componente ?? null,
              unidad: meta.unidad ?? null,
            };
          })
        : workspaceAssigneeOptions.map((member) => ({
            ...member,
            userId: member.id,
            esExterno: false,
          })),
    [resolvedProjectId, projectMembers, workspaceAssigneeOptions],
  );
  const baseSelectedUser =
    (assigneeId
      ? assigneeOptions.find((option) => option.id === assigneeId)
      : undefined) ??
    (provisionedAssignee &&
    ((assigneeId && provisionedAssignee.userId === assigneeId) ||
      (responsablePersonaId &&
        provisionedAssignee.personaId === responsablePersonaId) ||
      (assigneeId && provisionedAssignee.id === assigneeId))
      ? provisionedAssignee
      : undefined) ??
    (projectMembersPending && assigneeId
      ? workspaceAssigneeOptions.find((option) => option.id === assigneeId)
      : undefined);
  const selectedUser = useMemo<AssigneeOption | undefined>(() => {
    if (!baseSelectedUser) return undefined;
    if (
      provisionedAssignee &&
      (provisionedAssignee.id === baseSelectedUser.id ||
        (responsablePersonaId &&
          provisionedAssignee.personaId === responsablePersonaId))
    ) {
      return {
        ...baseSelectedUser,
        userId: baseSelectedUser.userId ?? provisionedAssignee.userId ?? null,
        personaId:
          baseSelectedUser.personaId ?? provisionedAssignee.personaId ?? null,
        esExterno:
          provisionedAssignee.esExterno ?? baseSelectedUser.esExterno ?? false,
        fotoUrl:
          baseSelectedUser.fotoUrl ?? provisionedAssignee.fotoUrl ?? null,
        cedula: baseSelectedUser.cedula ?? provisionedAssignee.cedula,
        nacionalidad:
          baseSelectedUser.nacionalidad ?? provisionedAssignee.nacionalidad,
        grado: baseSelectedUser.grado ?? provisionedAssignee.grado,
        componente:
          baseSelectedUser.componente ?? provisionedAssignee.componente,
        unidad: baseSelectedUser.unidad ?? provisionedAssignee.unidad,
        cargo: baseSelectedUser.cargo ?? provisionedAssignee.cargo,
        telefono: baseSelectedUser.telefono ?? provisionedAssignee.telefono,
        correo: baseSelectedUser.correo ?? provisionedAssignee.correo,
      };
    }
    return baseSelectedUser;
  }, [baseSelectedUser, provisionedAssignee, responsablePersonaId]);

  const {
    data: projectColumns,
    isError: columnsError,
    refetch: refetchColumns,
    isFetching: columnsFetching,
  } = useGetColumns(open ? resolvedProjectId : "", { refreshOnMount: true });
  const initialColumn = getInitialTaskColumn(projectColumns, status);
  const activeColumn =
    (selectedStatus
      ? projectColumns?.find((column) => column.slug === selectedStatus)
      : undefined) ?? initialColumn;
  const taskStatus =
    selectedStatus ?? status ?? initialColumn?.slug ?? "planned";
  const canSetRecurrence = !activeColumn?.isFinal;
  useEffect(() => {
    if (!canSetRecurrence) setRecurrence(null);
  }, [canSetRecurrence]);
  const awaitingColumns =
    !status &&
    Boolean(resolvedProjectId) &&
    (!projectColumns || columnsFetching || columnsError);

  const formRef = useRef<HTMLFormElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const stagedAssetsRef = useRef<string[]>([]);
  const pendingUploadsRef = useRef(0);
  const activeRef = useRef(true);
  const submittingRef = useRef(false);
  const [isPreparingDraft, setIsPreparingDraft] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const didSubmitRef = useRef(false);

  const { mutateAsync: createTask } = useCreateTask();

  const { data: rawCustomFields } = useGetCustomFieldsByProject(
    resolvedProjectId,
  ) as { data: CustomFieldDefinition[] | undefined };

  const customFields = useMemo(() => rawCustomFields ?? [], [rawCustomFields]);

  const [customFieldValues, setCustomFieldValues] = useState<
    Record<string, string>
  >({});

  const [showMissingRequired, setShowMissingRequired] = useState(false);
  const missingRequired = findMissingRequiredFields(
    customFields,
    customFieldValues,
  );

  const handleCustomFieldChange = (fieldId: string, value: string) => {
    setCustomFieldValues((prev) => ({
      ...prev,
      [fieldId]: value,
    }));
  };

  useEffect(() => {
    setCustomFieldValues((previousValues) =>
      Object.fromEntries(
        customFields.map((field) => [
          field.id,
          previousValues[field.id] ?? field.defaultValue ?? "",
        ]),
      ),
    );
  }, [customFields]);

  const trimmedLabelSearch = searchValue.trim();

  const dedupedWorkspaceLabels = (() => {
    const labelMap = new Map<string, (typeof workspaceLabels)[0]>();
    for (const label of workspaceLabels) {
      const key = label.name.trim().toLowerCase();
      const existing = labelMap.get(key);
      if (!existing || (label.taskId === null && existing.taskId !== null)) {
        labelMap.set(key, label);
      }
    }
    return Array.from(labelMap.values());
  })();

  const exactMatchingLabel = trimmedLabelSearch
    ? dedupedWorkspaceLabels.find(
        (label) =>
          label.name.trim().toLowerCase() === trimmedLabelSearch.toLowerCase(),
      )
    : undefined;

  const filteredLabels = (() => {
    const needle = trimmedLabelSearch.toLowerCase();
    const matched = needle
      ? dedupedWorkspaceLabels.filter((label) =>
          label.name.toLowerCase().includes(needle),
        )
      : dedupedWorkspaceLabels;

    if (!exactMatchingLabel) return matched;
    return [
      exactMatchingLabel,
      ...matched.filter((label) => label.id !== exactMatchingLabel.id),
    ];
  })();

  const isCreatingNewLabel = Boolean(trimmedLabelSearch) && !exactMatchingLabel;

  const buildDefaultCustomFieldValues = useCallback(() => {
    return customFields.reduce<Record<string, string>>((acc, field) => {
      acc[field.id] = field.defaultValue ?? "";
      return acc;
    }, {});
  }, [customFields]);

  const hasCustomFieldChanges = Object.entries(customFieldValues).some(
    ([fieldId, value]) => {
      const field = customFields.find((f) => f.id === fieldId);
      const defaultValue = field?.defaultValue ?? "";
      return value !== defaultValue;
    },
  );

  const hasUnsavedChanges = Boolean(
    title.trim() ||
    description.trim() ||
    priority !== "no-priority" ||
    selectedStatus ||
    assigneeId ||
    responsablePersonaId ||
    startDate ||
    dueDate ||
    recurrence ||
    selectedProjectId ||
    labels.length > 0 ||
    confidentialityLevel !== "publica_interna" ||
    isOrder ||
    orderQuote.trim() ||
    granUnidadIds.length > 0 ||
    Boolean(clasificacion.ejeId) ||
    Boolean(clasificacion.ejeAccion) ||
    Boolean(clasificacion.objetivoId) ||
    stagedAssetsRef.current.length > 0 ||
    hasCustomFieldChanges,
  );

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const handleClose = () => {
    activeRef.current = false;

    onClose();
  };

  const closeAndReset = () => {
    setDiscardConfirmationOpen(false);
    handleClose();
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) return;

    if (hasUnsavedChanges && !didSubmitRef.current) {
      setDiscardConfirmationOpen(true);
      return;
    }

    closeAndReset();
  };

  const syncTaskIntoProject = useCallback(
    (task: Task) => {
      if (!activeRef.current || project?.id !== task.projectId) return;

      const updatedProject = produce(project, (draft) => {
        let existingTask:
          | (typeof draft.columns)[number]["tasks"][number]
          | undefined;

        for (const column of draft.columns ?? []) {
          const taskIndex = column.tasks.findIndex(
            (columnTask) => columnTask.id === task.id,
          );

          if (taskIndex !== -1) {
            existingTask = column.tasks[taskIndex];
            column.tasks.splice(taskIndex, 1);
            break;
          }
        }

        if (task.status === "planned" || task.status === "archived") {
          return;
        }

        const targetColumn = draft.columns?.find(
          (column) => column.id === task.status,
        );
        if (!targetColumn) return;

        targetColumn.tasks.push({
          ...existingTask,
          ...task,
          assigneeId: task.userId,
          assigneeName:
            workspaceUsers?.members?.find(
              (member) => member.userId === task.userId,
            )?.user?.name ??
            task.assigneeName ??
            selectedUser?.name ??
            existingTask?.assigneeName ??
            null,
          assigneeImage:
            workspaceUsers?.members?.find(
              (member) => member.userId === task.userId,
            )?.user?.image ??
            task.assigneeImage ??
            selectedUser?.image ??
            existingTask?.assigneeImage ??
            null,
          assigneeEsExterno:
            task.assigneeEsExterno ?? selectedUser?.esExterno ?? false,
          assigneeCedula: task.assigneeCedula ?? selectedUser?.cedula ?? null,
          assigneeGrado: task.assigneeGrado ?? selectedUser?.grado ?? null,
          assigneeComponente:
            task.assigneeComponente ?? selectedUser?.componente ?? null,
          assigneeUnidad: task.assigneeUnidad ?? selectedUser?.unidad ?? null,
          assigneeTelefono:
            task.assigneeTelefono ?? selectedUser?.telefono ?? null,
          assigneeCorreo: task.assigneeCorreo ?? selectedUser?.correo ?? null,
          position: task.position ?? 0,
        });
      });

      setProject(updatedProject);
    },
    [project, setProject, selectedUser, workspaceUsers?.members],
  );

  const stageAsset = useCallback(
    async (file: File) => {
      if (!activeRef.current || submittingRef.current || !resolvedProjectId) {
        throw new Error(t("common:modals.createTask.chooseProjectForImages"));
      }
      pendingUploadsRef.current += 1;
      setIsPreparingDraft(true);
      try {
        const asset = await uploadDraftAsset(resolvedProjectId, file);
        if (!activeRef.current)
          throw new Error(t("common:modals.createTask.prepareTaskError"));
        stagedAssetsRef.current.push(asset.id);
        return asset;
      } finally {
        pendingUploadsRef.current -= 1;
        if (activeRef.current)
          setIsPreparingDraft(pendingUploadsRef.current > 0);
      }
    },
    [resolvedProjectId, t],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !activeRef.current ||
      submittingRef.current ||
      pendingUploadsRef.current > 0 ||
      !canCreateTaskCapability ||
      awaitingColumns ||
      !title.trim() ||
      !resolvedProjectId ||
      assigneeUnconfirmed ||
      !workspace?.id
    )
      return;

    if (missingRequired.length > 0) {
      setShowMissingRequired(true);
      e.currentTarget
        .querySelector<HTMLElement>(
          `[data-custom-field="${missingRequired[0].id}"]`,
        )
        ?.focus();
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      let submitStatus = taskStatus;
      if (!status) {
        const workflow = await refetchColumns();
        if (!activeRef.current) return;
        if (workflow.isError || !workflow.data)
          throw new Error(t("common:modals.createTask.statusLoadError"));
        if (
          selectedStatus &&
          workflow.data.some((column) => column.slug === selectedStatus)
        ) {
          submitStatus = selectedStatus;
        } else {
          submitStatus = getInitialTaskColumn(workflow.data)?.slug ?? "planned";
        }
      }
      didSubmitRef.current = true;
      const createdResponse = await createTask({
        title: title.trim(),
        description: description.trim() || "",
        userId: selectedUser?.esExterno
          ? ""
          : (selectedUser?.userId ?? (assigneeId || "")),
        ...(responsablePersonaId ? { responsablePersonaId } : {}),
        priority,
        projectId: resolvedProjectId,
        startDate: startDate ? startDate.toISOString() : undefined,
        dueDate: dueDate ? dueDate.toISOString() : undefined,
        recurrence: canSetRecurrence ? (recurrence ?? undefined) : undefined,
        status: submitStatus,
        ...(confidentialityLevel !== "publica_interna"
          ? { confidentialityLevel }
          : {}),
        ...(isOrder
          ? {
              isOrder: true,
              orderOrigin,
              ...(orderQuote.trim() ? { orderQuote: orderQuote.trim() } : {}),
            }
          : {}),
        ...(granUnidadIds.length > 0 ? { granUnidadIds } : {}),
        ...(clasificacion.ejeId ? { ejeId: clasificacion.ejeId } : {}),
        ...(clasificacion.objetivoId
          ? { objetivoId: clasificacion.objetivoId }
          : {}),
        ...(clasificacion.ejeAccion
          ? { ejeAccion: clasificacion.ejeAccion }
          : {}),
        ...(clasificacion.objetivoEstrategico
          ? { objetivoEstrategico: clasificacion.objetivoEstrategico }
          : {}),
        draftAssetIds: stagedAssetsRef.current.filter((id) =>
          description.includes(`/asset/${id}`),
        ),
        customFields: customFields
          .filter(
            (field) =>
              !isCustomFieldValueEmpty(
                field.type,
                customFieldValues[field.id] ?? "",
              ),
          )
          .map((field) => ({
            fieldId: field.id,
            value: customFieldValues[field.id] ?? "",
          })),
      });

      const savedTask = normalizeTask(createdResponse);

      if (isOrder && !savedTask.orderFolio) {
        try {
          const orderResponse = await fetch(
            getApiUrl(`/ordenes/${encodeURIComponent(savedTask.id)}/marcar`),
            {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                origin: orderOrigin,
                quote: orderQuote.trim() || null,
              }),
            },
          );
          if (orderResponse.ok) {
            const marked = (await orderResponse.json()) as {
              isOrder?: boolean;
              orderFolio?: string | null;
              orderOrigin?: string | null;
              orderQuote?: string | null;
            };
            savedTask.isOrder = marked.isOrder ?? true;
            savedTask.orderFolio = marked.orderFolio ?? null;
            savedTask.orderOrigin = marked.orderOrigin ?? orderOrigin;
            savedTask.orderQuote =
              marked.orderQuote ?? (orderQuote.trim() || null);
            void queryClient.invalidateQueries({ queryKey: ["ordenes"] });
            void queryClient.invalidateQueries({
              queryKey: ["tasks", resolvedProjectId],
            });
          } else {
            toast.error(
              "La tarea se creó, pero no se pudo marcar como orden oficial.",
            );
          }
        } catch {
          toast.error(
            "La tarea se creó, pero no se pudo marcar como orden oficial.",
          );
        }
      }

      const appliedLabels: NonNullable<Task["labels"]> = [];
      for (const label of labels) {
        try {
          if (
            !canCreateLabelCapability &&
            canUpdateLabelCapability &&
            label.id &&
            !label.id.startsWith("pending:")
          ) {
            const attached = await attachLabel({
              labelId: label.id,
              taskId: savedTask.id,
            });
            appliedLabels.push({
              id: attached?.id ?? label.id,
              name: attached?.name ?? label.name,
              color: attached?.color ?? label.color,
            });
          } else {
            const createdTaskLabel = await createLabel({
              name: label.name,
              color: label.color,
              taskId: savedTask.id,
              workspaceId: workspace.id,
            });
            appliedLabels.push({
              id: createdTaskLabel?.id ?? label.id,
              name: createdTaskLabel?.name ?? label.name,
              color: createdTaskLabel?.color ?? label.color,
            });
          }
        } catch (error) {
          console.error("Failed to attach label to task:", error);
        }
      }

      if (appliedLabels.length > 0) {
        savedTask.labels = appliedLabels;
        void Promise.all([
          queryClient.invalidateQueries({
            queryKey: ["tasks", resolvedProjectId],
          }),
          queryClient.invalidateQueries({
            queryKey: ["labels", savedTask.id],
          }),
          queryClient.invalidateQueries({
            queryKey: ["task-detail", savedTask.id],
          }),
        ]);
      }

      stagedAssetsRef.current = [];
      if (!activeRef.current) return;
      syncTaskIntoProject(savedTask);
      toast.success(t("common:modals.createTask.successCreated"), {
        icon: SquarePlusIcon,
      });

      if (createMore) {
        setTitle("");
        setDescription("");
        setPriority("no-priority");
        setSelectedStatus(undefined);
        setAssigneeId("");
        setResponsablePersonaId(null);
        setProvisionedAssignee(null);
        setAssigneeTab(canAssignTaskCapability ? "sigefanb" : "members");
        setStartDate(undefined);
        setDueDate(undefined);
        setRecurrence(null);
        setLabels([]);
        setLabelsStep("select");
        setSearchValue("");
        setSelectedColor("gray");
        setNewLabelName("");
        setConfidentialityLevel("publica_interna");
        setIsOrder(false);
        setOrderOrigin("audiencia");
        setOrderQuote("");
        setGranUnidadIds([]);
        setClasificacion({
          ejeId: null,
          ejeAccion: null,
          objetivoId: null,
          objetivoEstrategico: null,
        });
        stagedAssetsRef.current = [];
        setEditorVersion((version) => version + 1);
        didSubmitRef.current = false;

        setCustomFieldValues(buildDefaultCustomFieldValues());
        setShowMissingRequired(false);
      } else {
        closeAndReset();
      }
    } catch (error) {
      didSubmitRef.current = false;
      if (!activeRef.current) {
        return;
      }
      toast.error(
        error instanceof Error
          ? error.message
          : t("common:modals.createTask.createError"),
      );
    } finally {
      submittingRef.current = false;
      if (activeRef.current) setIsSubmitting(false);
    }
  };

  const priorityOptions = useMemo(
    () =>
      (["no-priority", "low", "medium", "high", "urgent"] as const).map(
        (value) => ({
          value,
          label: t(`tasks:priority.${value}`),
        }),
      ),
    [t],
  );

  const selectedPriority = priorityOptions.find((p) => p.value === priority);
  const statusLabel = getStatusDisplayLabel(taskStatus, activeColumn?.name);
  const hasProjectColumns = (projectColumns?.length ?? 0) > 0;

  useEffect(() => {
    if (labelsOpen && labelsStep === "select" && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 100);
    }
  }, [labelsOpen, labelsStep]);

  const submitViaShortcut = useCallback(() => {
    if (
      !open ||
      discardConfirmationOpen ||
      isSubmitting ||
      awaitingColumns ||
      isPreparingDraft ||
      !title.trim() ||
      !resolvedProjectId ||
      !workspace?.id
    ) {
      return;
    }
    formRef.current?.requestSubmit();
  }, [
    open,
    discardConfirmationOpen,
    isSubmitting,
    awaitingColumns,
    isPreparingDraft,
    title,
    resolvedProjectId,
    workspace?.id,
  ]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!open || discardConfirmationOpen) return;

      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        submitViaShortcut();
      }
    },
    [open, discardConfirmationOpen, submitViaShortcut],
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const resetLabelsPopover = () => {
    setLabelsStep("select");
    setSearchValue("");
    setNewLabelName("");
  };

  const handleLabelsClose = () => {
    setLabelsOpen(false);
    setTimeout(resetLabelsPopover, 200);
  };

  const selectExistingLabel = (
    workspaceLabel: (typeof workspaceLabels)[number],
  ) => {
    setLabels((prev) => {
      if (
        prev.some(
          (l) =>
            l.name.trim().toLowerCase() ===
            workspaceLabel.name.trim().toLowerCase(),
        )
      ) {
        return prev;
      }
      return [
        ...prev,
        {
          id: workspaceLabel.id,
          name: workspaceLabel.name,
          color: workspaceLabel.color,
          taskId: null,
          workspaceId: workspaceLabel.workspaceId || workspace?.id || "",
          createdAt: workspaceLabel.createdAt,
        },
      ];
    });
    setSearchValue("");
  };

  const toggleLabel = (labelName: string) => {
    const normalized = labelName.trim().toLowerCase();
    const existingLabel = labels.find(
      (l) => l.name.trim().toLowerCase() === normalized,
    );
    if (existingLabel) {
      setLabels((prev) =>
        prev.filter((l) => l.name.trim().toLowerCase() !== normalized),
      );
    } else {
      const workspaceLabel = dedupedWorkspaceLabels.find(
        (l) => l.name.trim().toLowerCase() === normalized,
      );
      if (workspaceLabel) {
        selectExistingLabel(workspaceLabel);
      }
    }
  };

  const createAndSelectLabel = async (
    rawName: string,
    color: LabelColor = selectedColor,
  ) => {
    const trimmed = rawName.trim();
    if (!trimmed || !workspace?.id || isCreatingLabel) return;

    const existingWorkspaceLabel = dedupedWorkspaceLabels.find(
      (label) => label.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (existingWorkspaceLabel) {
      selectExistingLabel(existingWorkspaceLabel);
      return;
    }

    setIsCreatingLabel(true);
    try {
      const createdLabel = await createLabel({
        name: trimmed,
        color,
        workspaceId: workspace.id,
      });

      const newLabel: Label = {
        id: createdLabel?.id ?? `pending:${trimmed.toLowerCase()}`,
        name: createdLabel?.name ?? trimmed,
        color: createdLabel?.color ?? color,
        taskId: createdLabel?.taskId ?? null,
        workspaceId: createdLabel?.workspaceId ?? workspace.id,
        createdAt: createdLabel?.createdAt ?? new Date().toISOString(),
      };

      setLabels((prev) =>
        prev.some(
          (l) =>
            l.name.trim().toLowerCase() === newLabel.name.trim().toLowerCase(),
        )
          ? prev
          : [...prev, newLabel],
      );
      toast.success(t("common:modals.createTask.labelCreated"), {
        icon: TagIcon,
      });
      handleLabelsClose();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("common:modals.createTask.labelCreateError"),
      );
    } finally {
      setIsCreatingLabel(false);
    }
  };

  const handleColorSelect = async (color: LabelColor) => {
    setSelectedColor(color);
    await createAndSelectLabel(newLabelName, color);
  };

  const removeLabel = (labelName: string) => {
    setLabels((prev) => prev.filter((l) => l.name !== labelName));
  };

  const handleAssigneeOpenChange = (nextOpen: boolean) => {
    setAssigneeOpen(nextOpen);
    if (nextOpen) {
      setAssigneeTab(canAssignTaskCapability ? "sigefanb" : "members");
    }
  };

  const handleSelectSigefanbAssignee = async (item: SigefanbPersonalItem) => {
    if (isProvisioningAssignee || !workspace?.id) return;
    setIsProvisioningAssignee(true);
    try {
      const result = await upsertPersonaSigefanb({
        ...(item.personaToken
          ? { personaToken: item.personaToken }
          : { cedula: item.cedula }),
        workspaceId: workspace.id,
        ...(item.telefono ? { telefono: item.telefono } : {}),
        ...(item.correo ? { correo: item.correo } : {}),
      });
      if (result.tipo === "usuario" && result.userId) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ["workspace-users", workspace.id],
          }),
          queryClient.invalidateQueries({
            queryKey: ["active-workspace-users", workspace.id],
          }),
          queryClient.invalidateQueries({
            queryKey: ["projects", workspace.id],
          }),
        ]);
      }
      const esExterno = result.tipo === "externo" || !result.userId;
      setProvisionedAssignee({
        id: result.userId ?? result.persona.id,
        userId: result.userId,
        personaId: result.persona.id,
        esExterno,
        name: result.persona.nombreCompleto,
        fotoUrl: result.persona.fotoUrl,
        image: result.persona.fotoUrl,
        cedula: result.persona.cedula,
        nacionalidad: result.persona.nacionalidad ?? item.nacionalidad,
        grado: result.persona.grado ?? item.grado,
        componente: result.persona.componente ?? item.componente,
        unidad: result.persona.unidad ?? item.unidad,
        cargo: result.persona.cargo ?? item.cargo ?? null,
        telefono: result.persona.telefono ?? item.telefono ?? null,
        correo: result.persona.correo ?? item.correo ?? null,
      });
      setAssigneeId(result.userId ?? "");
      setResponsablePersonaId(result.persona.id);
      setAssigneeOpen(false);
      toast.success(
        `Responsable asignado: ${result.persona.grado ? `${result.persona.grado} ` : ""}${result.persona.nombreCompleto}`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.assignee.updateError"),
      );
    } finally {
      setIsProvisioningAssignee(false);
    }
  };

  const quickDueDates = useMemo(() => {
    const today = startOfDay(new Date());
    const minDay = startDate ? startOfDay(startDate) : null;
    return [
      { id: "hoy", label: "Hoy", date: today },
      { id: "manana", label: "Mañana", date: addDays(today, 1) },
      { id: "semana", label: "+7 días", date: addDays(today, 7) },
    ].map((item) => ({
      ...item,
      disabled: Boolean(minDay && isBefore(item.date, minDay)),
    }));
  }, [startDate]);

  const ResolvedProjectIcon =
    icons[resolvedProject?.icon as keyof typeof icons] || FolderKanban;

  const selectedAssigneeInsignia = selectedUser?.grado
    ? rankInsignia(
        selectedUser.grado,
        selectedUser.componente,
        selectedUser.unidad,
      )
    : null;

  const memberListContent = (
    <div className="max-h-64 space-y-1 overflow-y-auto p-1.5">
      <button
        type="button"
        className="flex min-h-11 xl:min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent/50"
        onClick={() => {
          setAssigneeId("");
          setResponsablePersonaId(null);
          setProvisionedAssignee(null);
          setAssigneeOpen(false);
        }}
      >
        <ResponsableAvatar
          assigned={false}
          size="sm"
          className="border border-border"
        />
        <span className="text-sm">
          {t("common:modals.createTask.assignUnassigned")}
        </span>
        {!selectedUser && <Check className="ml-auto h-4 w-4 shrink-0" />}
      </button>
      {assigneeOptions.map((member) => (
        <button
          key={member.id}
          type="button"
          className="flex min-h-11 xl:min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent/50"
          onClick={() => {
            setAssigneeId(member.id);
            setResponsablePersonaId(null);
            setProvisionedAssignee(null);
            setAssigneeOpen(false);
          }}
        >
          <ResponsableAvatar
            size="sm"
            userId={member.id}
            name={member.name}
            fotoUrl={member.fotoUrl}
            image={member.image}
            cedula={member.cedula}
            nacionalidad={member.nacionalidad}
            grado={member.grado}
            componente={member.componente}
            unidad={member.unidad}
          />
          <div className="min-w-0 flex-1">
            <span className="block truncate text-sm">{member.name}</span>
            {member.grado ? (
              <span className="block truncate text-[11px] text-muted-foreground">
                {member.grado}
              </span>
            ) : null}
          </div>
          {!selectedUser?.esExterno && selectedUser?.userId === member.id && (
            <Check className="ml-auto h-4 w-4 shrink-0" />
          )}
        </button>
      ))}
    </div>
  );

  // Defense-in-depth: if the user lacks task-create permission, don't render
  // the modal even if a stale trigger somehow opens it (e.g., keyboard
  // shortcut after the capability has changed).
  if (!canCreateTaskCapability) return null;

  const projectTrigger = (
    <Popover
      open={projectOpen}
      onOpenChange={(next) => {
        setProjectOpen(next);
        if (!next) setProjectSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title={resolvedProject?.name}
          className={cn(
            primaryFieldButtonClass,
            resolvedProjectId
              ? "bg-accent/25 text-foreground"
              : "text-muted-foreground",
          )}
        >
          <ResolvedProjectIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">
            {resolvedProject?.name ||
              t("common:modals.createTask.selectProject")}
          </span>
          <ChevronDown className="size-3.5 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[min(24rem,calc(100vw-2rem))] p-1.5"
        align="start"
      >
        {(workspaceProjects?.length ?? 0) > 4 ? (
          <div className="mb-1.5 flex min-h-10 xl:min-h-8.5 items-center gap-2 border-border/80 border-b px-2 pb-1">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <input
              type="search"
              value={projectSearch}
              onChange={(event) => setProjectSearch(event.target.value)}
              placeholder="Buscar proyecto..."
              aria-label="Buscar proyecto"
              className="w-full min-w-0 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
        ) : null}
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {filteredProjects.map((workspaceProject) => {
            const ProjectIcon =
              icons[workspaceProject.icon as keyof typeof icons] ||
              FolderKanban;
            return (
              <button
                key={workspaceProject.id}
                type="button"
                className="flex min-h-11 xl:min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent/60"
                disabled={
                  isPreparingDraft ||
                  stagedAssetsRef.current.length > 0 ||
                  isSubmitting
                }
                onClick={() => {
                  if (
                    pendingUploadsRef.current === 0 &&
                    stagedAssetsRef.current.length === 0 &&
                    !submittingRef.current
                  ) {
                    setSelectedProjectId(workspaceProject.id);
                    setSelectedStatus(undefined);
                    setProjectOpen(false);
                    setProjectSearch("");
                  }
                }}
              >
                <ProjectIcon className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 whitespace-normal line-clamp-2 text-sm leading-snug">
                  {workspaceProject.name}
                </span>
                <Badge
                  variant="secondary"
                  size="sm"
                  className="shrink-0 font-mono text-[10px] uppercase"
                >
                  {workspaceProject.slug}
                </Badge>
                {resolvedProjectId === workspaceProject.id && (
                  <Check className="h-4 w-4 shrink-0" />
                )}
              </button>
            );
          })}
          {filteredProjects.length === 0 ? (
            <p className="px-2.5 py-4 text-center text-xs text-muted-foreground">
              No se encontraron proyectos.
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="kaneo-create-task-modal flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-3xl flex-col overflow-hidden sm:w-[calc(100vw-2rem)]"
        showCloseButton={false}
        instant={instant}
      >
        <DialogHeader className="flex-shrink-0 flex-row items-center justify-between gap-3 border-border/70 border-b px-5 py-3.5 sm:px-6">
          <DialogTitle asChild>
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="font-semibold text-muted-foreground text-sm tracking-wider">
                  {resolvedProject?.slug?.toUpperCase() ||
                    t("common:modals.createTask.breadcrumbTask")}
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem className="font-medium text-foreground text-sm">
                  {t("common:modals.createTask.title")}
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t("common:modals.createTask.description")}
          </DialogDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Cerrar"
            onClick={() => handleOpenChange(false)}
            className="size-11 xl:size-8 shrink-0 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </Button>
        </DialogHeader>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              submitViaShortcut();
            }
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
            <textarea
              ref={titleRef}
              rows={1}
              value={title}
              onChange={(e) => setTitle(stripLineBreaks(e.target.value))}
              onKeyDown={(e) => {
                // Single-line title: Enter submits like the input it replaced.
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              autoFocus
              placeholder={t("common:modals.createTask.taskTitlePlaceholder")}
              aria-label={t("common:modals.createTask.taskTitlePlaceholder")}
              className="block w-full resize-none overflow-hidden border-0 bg-transparent px-0 py-2 font-semibold text-xl sm:text-2xl text-foreground leading-tight tracking-tight outline-none placeholder:text-muted-foreground"
              required
            />

            <div className="min-h-[130px] sm:min-h-[170px] rounded-xl border border-border/60 bg-background/50 px-3 py-2 transition-colors focus-within:border-ring/60">
              <TaskDescriptionEditor
                key={editorVersion}
                value={description}
                onChange={setDescription}
                placeholder={t(
                  "common:modals.createTask.descriptionPlaceholder",
                )}
                projectId={resolvedProjectId || undefined}
                uploadAsset={stageAsset}
              />
            </div>

            {labels.length > 0 && (
              <div
                className="flex flex-wrap gap-1.5"
                data-testid="create-task-selected-labels"
              >
                {labels.map((label) => (
                  <Badge
                    key={label.name}
                    color={label.color}
                    variant="outline"
                    data-selected-label={label.name}
                    className="flex cursor-pointer items-center gap-1 pr-2 pl-2.5 transition-colors hover:bg-accent/50"
                    onClick={() => removeLabel(label.name)}
                    title={`Quitar etiqueta ${label.name}`}
                  >
                    <span
                      className="mr-1 inline-block h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: resolveLabelColor(label.color),
                      }}
                    />
                    <span className="max-w-36 truncate">{label.name}</span>
                    <X
                      className="size-3 shrink-0 opacity-60"
                      aria-hidden="true"
                    />
                  </Badge>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {!explicitProjectId && (
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Proyecto
                  </span>
                  {resolvedProject?.name ? (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          {projectTrigger}
                        </TooltipTrigger>
                        <TooltipContent>{resolvedProject.name}</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ) : (
                    projectTrigger
                  )}
                </div>
              )}

              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Estado
                </span>
                {hasProjectColumns ? (
                  <Popover open={statusOpen} onOpenChange={setStatusOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          primaryFieldButtonClass,
                          "bg-accent/25 text-foreground",
                        )}
                      >
                        {getColumnIcon(
                          taskStatus,
                          activeColumn?.isFinal,
                          activeColumn?.icon,
                        )}
                        <span className="min-w-0 flex-1 truncate">
                          {statusLabel}
                        </span>
                        <ChevronDown className="size-3.5 shrink-0 opacity-60" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-60 p-1.5" align="start">
                      <div className="space-y-1">
                        {projectColumns?.map((column) => (
                          <button
                            key={column.id}
                            type="button"
                            className="flex min-h-11 xl:min-h-9 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent/60"
                            onClick={() => {
                              setSelectedStatus(column.slug);
                              setStatusOpen(false);
                            }}
                          >
                            {getColumnIcon(
                              column.slug,
                              column.isFinal,
                              column.icon,
                            )}
                            <span className="min-w-0 flex-1 truncate text-sm">
                              {getStatusDisplayLabel(column.slug, column.name)}
                            </span>
                            {taskStatus === column.slug && (
                              <Check className="ml-auto h-4 w-4 shrink-0" />
                            )}
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                ) : (
                  <div
                    className={cn(
                      primaryFieldButtonClass,
                      "bg-accent/25 text-foreground opacity-80",
                    )}
                  >
                    {getColumnIcon(
                      taskStatus,
                      activeColumn?.isFinal,
                      activeColumn?.icon,
                    )}
                    <span className="min-w-0 flex-1 truncate">
                      {statusLabel}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Prioridad
                </span>
                <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        primaryFieldButtonClass,
                        priority !== "no-priority"
                          ? "bg-accent/25 text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {getPriorityIcon(priority)}
                      <span className="min-w-0 flex-1 truncate">
                        {selectedPriority
                          ? selectedPriority.label
                          : t("common:modals.createTask.priority")}
                      </span>
                      <ChevronDown className="size-3.5 shrink-0 opacity-60" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-56 p-1.5" align="start">
                    <div className="space-y-1">
                      {priorityOptions.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className="flex min-h-10 xl:min-h-8.5 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent/60"
                          onClick={() => {
                            setPriority(option.value as Priority);
                            setPriorityOpen(false);
                          }}
                        >
                          {getPriorityIcon(option.value)}
                          <span className="text-sm">{option.label}</span>
                          {priority === option.value && (
                            <Check className="ml-auto h-4 w-4 shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Fecha límite
                </span>
                <Popover open={dueDateOpen} onOpenChange={setDueDateOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        primaryFieldButtonClass,
                        dueDate || recurrence
                          ? "bg-accent/25 text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      <CalendarIcon className="size-4 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">
                        {dueDate
                          ? formatDateMedium(dueDate)
                          : t("common:modals.createTask.dueDate")}
                      </span>
                      <TaskRecurrenceBadge task={{ recurrence }} asText />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-[min(19rem,calc(100vw-2rem))] p-0"
                    align="start"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 border-border/80 border-b bg-muted/25 p-2">
                      {quickDueDates.map((shortcut) => (
                        <button
                          key={shortcut.id}
                          type="button"
                          disabled={shortcut.disabled}
                          onClick={() => {
                            setDueDate(shortcut.date);
                            if (!recurrence) setDueDateOpen(false);
                          }}
                          className="min-h-9 xl:min-h-7 rounded-md border border-border/80 bg-background px-2.5 py-1 font-medium text-xs text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
                        >
                          {shortcut.label}
                        </button>
                      ))}
                      {dueDate ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDueDate(undefined);
                            setDueDateOpen(false);
                          }}
                          className="min-h-9 xl:min-h-7 rounded-md border border-border/80 bg-background px-2.5 py-1 font-medium text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          Limpiar
                        </button>
                      ) : null}
                    </div>
                    <TaskDueDatePicker
                      label={t("common:modals.createTask.dueDate")}
                      clearLabel={t("tasks:popover.dueDate.clear")}
                      dueDate={dueDate ?? null}
                      startDate={startDate}
                      recurrence={recurrence}
                      onDateChange={(date) => {
                        setDueDate(date ?? undefined);
                        // Keep a repeating task's picker open to show its upcoming dates.
                        if (!recurrence || !date) setDueDateOpen(false);
                      }}
                      onRecurrenceChange={setRecurrence}
                      canSetRecurrence={canSetRecurrence}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div
                className={cn(
                  "flex min-w-0 flex-col gap-1 sm:col-span-2",
                  explicitProjectId && "lg:col-span-3",
                )}
              >
                <span className="text-[11px] font-medium text-muted-foreground">
                  Responsable
                </span>
                <Popover
                  open={assigneeOpen}
                  onOpenChange={handleAssigneeOpenChange}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        primaryFieldButtonClass,
                        selectedUser
                          ? "bg-accent/25 text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {selectedUser ? (
                        <>
                          <ResponsableAvatar
                            size="sm"
                            userId={
                              selectedUser.userId ??
                              (selectedUser.esExterno ? null : selectedUser.id)
                            }
                            personaId={selectedUser.personaId}
                            esExterno={Boolean(selectedUser.esExterno)}
                            name={selectedUser.name}
                            fotoUrl={selectedUser.fotoUrl}
                            image={selectedUser.image}
                            cedula={selectedUser.cedula}
                            nacionalidad={selectedUser.nacionalidad}
                            grado={selectedUser.grado}
                            componente={selectedUser.componente}
                            unidad={selectedUser.unidad}
                            cargo={selectedUser.cargo}
                            telefono={selectedUser.telefono}
                            correo={selectedUser.correo}
                          />
                          {selectedAssigneeInsignia ? (
                            <img
                              src={selectedAssigneeInsignia.src}
                              alt={selectedUser.grado ?? ""}
                              className="h-3.5 w-auto shrink-0 object-contain"
                            />
                          ) : null}
                          {selectedUser.grado ? (
                            <Badge
                              variant="secondary"
                              size="sm"
                              className="shrink-0 text-[10px]"
                            >
                              {selectedUser.grado}
                            </Badge>
                          ) : null}
                          <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                            {selectedUser.name}
                          </span>
                          <ResponsableTypeBadge
                            esExterno={Boolean(selectedUser.esExterno)}
                            compact
                            className="shrink-0 text-[10px]"
                          />
                          {selectedUser.componente ? (
                            <Badge
                              variant="outline"
                              size="sm"
                              className="shrink-0 text-[10px]"
                            >
                              {selectedUser.componente}
                            </Badge>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <ResponsableAvatar assigned={false} size="sm" />
                          <span className="min-w-0 flex-1 truncate">
                            Asignar responsable
                          </span>
                        </>
                      )}
                      <ChevronDown className="size-3.5 shrink-0 opacity-60" />
                    </button>
                  </PopoverTrigger>
                  {selectedUser &&
                  (selectedUser.telefono || selectedUser.correo) ? (
                    <p className="truncate px-1 text-[11px] text-muted-foreground">
                      {[selectedUser.telefono, selectedUser.correo]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                  <PopoverContent
                    className={cn(
                      "p-0",
                      canAssignTaskCapability
                        ? "w-[min(27rem,calc(100vw-2rem))]"
                        : "w-64",
                    )}
                    align="start"
                  >
                    {canAssignTaskCapability ? (
                      <Tabs
                        value={assigneeTab}
                        onValueChange={(value) =>
                          setAssigneeTab(value as "members" | "sigefanb")
                        }
                        className="gap-0"
                      >
                        <div className="border-border/80 border-b px-2 pt-2 pb-1.5">
                          <TabsList className="w-full">
                            <TabsTrigger
                              value="sigefanb"
                              className="min-h-9 xl:min-h-7.5 text-xs"
                            >
                              Buscar en SIGEFANB
                            </TabsTrigger>
                            <TabsTrigger
                              value="members"
                              className="min-h-9 xl:min-h-7.5 text-xs"
                            >
                              Miembros
                            </TabsTrigger>
                          </TabsList>
                        </div>
                        <TabsContent value="sigefanb">
                          <SigefanbPersonSearch
                            onSelect={handleSelectSigefanbAssignee}
                            disabled={isProvisioningAssignee || !workspace?.id}
                          />
                        </TabsContent>
                        <TabsContent value="members">
                          {memberListContent}
                        </TabsContent>
                      </Tabs>
                    ) : (
                      memberListContent
                    )}
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-border/60 border-t pt-3">
              <Popover open={startDateOpen} onOpenChange={setStartDateOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      secondaryChipButtonClass,
                      startDate
                        ? "bg-accent/30 text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <CalendarIcon className="size-3.5 shrink-0" />
                    <span>
                      {startDate
                        ? formatDateMedium(startDate)
                        : t("common:modals.createTask.startDate")}
                    </span>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-65 p-0" align="start">
                  <DatePickerMenu
                    label={t("common:modals.createTask.startDate")}
                    placeholder={t("tasks:datePicker.startDatePlaceholder")}
                    clearLabel={t("common:modals.createTask.clearStartDate")}
                    value={startDate ?? null}
                    onChange={(date) => {
                      setStartDate(date ?? undefined);
                      setStartDateOpen(false);
                    }}
                    bounds={dueDate ? { after: dueDate } : undefined}
                    formatLimit={(date) => t("tasks:due.fullDate", { date })}
                  />
                </PopoverContent>
              </Popover>

              <Popover
                open={labelsOpen}
                onOpenChange={(next) => {
                  setLabelsOpen(next);
                  if (!next) resetLabelsPopover();
                }}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="create-task-labels-trigger"
                    className={cn(
                      secondaryChipButtonClass,
                      labels.length > 0
                        ? "bg-accent/30 text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <Tag className="size-3.5 shrink-0" />
                    <span>{t("common:modals.createTask.labels")}</span>
                    {labels.length > 0 ? (
                      <span className="rounded bg-background/80 px-1 text-[10px] font-semibold tabular-nums">
                        {labels.length}
                      </span>
                    ) : null}
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-0" align="start">
                  {labelsStep === "select" && (
                    <div>
                      <div className="flex min-h-10 items-center gap-2 border-border border-b px-2.5 py-1.5">
                        <Search className="size-3.5 shrink-0 text-muted-foreground" />
                        <input
                          ref={searchInputRef}
                          value={searchValue}
                          onChange={(e) => setSearchValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter" || e.nativeEvent.isComposing)
                              return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (!trimmedLabelSearch) return;
                            if (exactMatchingLabel) {
                              selectExistingLabel(exactMatchingLabel);
                              return;
                            }
                            if (canCreateLabelCapability) {
                              void createAndSelectLabel(
                                trimmedLabelSearch,
                                selectedColor,
                              );
                            }
                          }}
                          placeholder={t(
                            "common:modals.createTask.searchLabels",
                          )}
                          aria-label={t(
                            "common:modals.createTask.searchLabels",
                          )}
                          className="w-full border-none bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-xs"
                        />
                      </div>

                      <div className="max-h-60 overflow-y-auto p-1">
                        {filteredLabels.length === 0 &&
                          trimmedLabelSearch.length === 0 && (
                            <span className="block px-2.5 py-2 text-xs text-muted-foreground">
                              {t("common:modals.createTask.noLabelsFound")}
                            </span>
                          )}
                        {filteredLabels.map((label) => (
                          <button
                            key={label.id}
                            type="button"
                            className="flex min-h-10 xl:min-h-8 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-accent/50"
                            onClick={() => toggleLabel(label.name)}
                          >
                            <div className="flex w-3.5 shrink-0 justify-center">
                              {labels.some(
                                (l) =>
                                  l.name.trim().toLowerCase() ===
                                  label.name.trim().toLowerCase(),
                              ) && <Check className="size-3.5" />}
                            </div>
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: resolveLabelColor(label.color),
                              }}
                            />
                            <span className="min-w-0 flex-1 truncate">
                              {label.name}
                            </span>
                          </button>
                        ))}

                        {canCreateLabelCapability &&
                          isCreatingNewLabel &&
                          filteredLabels.length > 0 && (
                            <div className="my-1 border-border border-t" />
                          )}
                        {canCreateLabelCapability && isCreatingNewLabel && (
                          <div className="space-y-1.5">
                            <button
                              type="button"
                              disabled={isCreatingLabel}
                              className="flex min-h-10 xl:min-h-8 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-accent/50 disabled:opacity-60"
                              onClick={() =>
                                void createAndSelectLabel(
                                  trimmedLabelSearch,
                                  selectedColor,
                                )
                              }
                            >
                              <div className="flex w-3.5 shrink-0 justify-center">
                                <Plus className="size-3.5" />
                              </div>
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor:
                                    labelColors.find(
                                      (c) => c.value === selectedColor,
                                    )?.color || "var(--color-blue-600)",
                                }}
                              />
                              <span className="truncate">
                                {t("common:modals.createTask.createLabel", {
                                  name: trimmedLabelSearch,
                                })}
                              </span>
                            </button>
                            <div
                              className="flex flex-wrap items-center gap-1.5 px-2.5 pb-1.5"
                              role="group"
                              aria-label={t(
                                "common:modals.createTask.chooseColor",
                              )}
                            >
                              {labelColors.map((color) => (
                                <button
                                  key={color.value}
                                  type="button"
                                  title={color.label}
                                  aria-label={color.label}
                                  aria-pressed={selectedColor === color.value}
                                  onClick={() =>
                                    setSelectedColor(color.value as LabelColor)
                                  }
                                  className={cn(
                                    "size-4 rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                    selectedColor === color.value &&
                                      "ring-2 ring-foreground ring-offset-1 ring-offset-popover",
                                  )}
                                  style={{ backgroundColor: color.color }}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {labelsStep === "color" && (
                    <div>
                      <div className="flex items-center justify-between border-border border-b p-2.5">
                        <span className="font-medium text-xs">
                          {t("common:modals.createTask.chooseColor")}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLabelsStep("select")}
                          className="flex size-8 xl:size-5 items-center justify-center rounded hover:bg-accent/50"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>

                      <div className="max-h-60 overflow-y-auto p-1">
                        {labelColors.map((color) => (
                          <button
                            key={color.value}
                            type="button"
                            className={cn(
                              "flex min-h-10 xl:min-h-8 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-accent/50",
                              selectedColor === color.value && "bg-accent/30",
                            )}
                            onClick={() =>
                              handleColorSelect(color.value as LabelColor)
                            }
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: color.color }}
                            />
                            <span className="truncate">{color.label}</span>
                            {selectedColor === color.value && (
                              <Check className="ml-auto size-3.5" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </PopoverContent>
              </Popover>

              <Popover
                open={confidentialityOpen}
                onOpenChange={setConfidentialityOpen}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      secondaryChipButtonClass,
                      confidentialityLevel !== "publica_interna"
                        ? "bg-accent/30 text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {confidentialityLevel === "confidencial" ? (
                      <Lock className="size-3.5 shrink-0 text-red-700 dark:text-red-400" />
                    ) : confidentialityLevel === "reservada" ? (
                      <ShieldAlert className="size-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                    ) : (
                      <Shield className="size-3.5 shrink-0" />
                    )}
                    <span>{CONFIDENTIALITY_LABELS[confidentialityLevel]}</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-56 p-1.5" align="start">
                  <div className="space-y-1">
                    {(
                      [
                        "publica_interna",
                        "reservada",
                        "confidencial",
                      ] as ConfidentialityLevel[]
                    ).map((level) => (
                      <button
                        key={level}
                        type="button"
                        className="flex min-h-10 xl:min-h-8 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent/60"
                        onClick={() => {
                          setConfidentialityLevel(level);
                          setConfidentialityOpen(false);
                        }}
                      >
                        {level === "confidencial" ? (
                          <Lock className="size-3.5 shrink-0 text-red-700 dark:text-red-400" />
                        ) : level === "reservada" ? (
                          <ShieldAlert className="size-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                        ) : (
                          <Shield className="size-3.5 shrink-0 text-muted-foreground" />
                        )}
                        <span className="text-sm">
                          {CONFIDENTIALITY_LABELS[level]}
                        </span>
                        {confidentialityLevel === level && (
                          <Check className="ml-auto h-4 w-4 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              {customFields.length > 0 &&
                customFields.map((field) => (
                  <CustomFieldChip
                    key={field.id}
                    field={field}
                    value={customFieldValues[field.id] ?? ""}
                    onChange={(value) =>
                      handleCustomFieldChange(field.id, value)
                    }
                    className="min-h-11 xl:min-h-8"
                    invalid={
                      showMissingRequired &&
                      missingRequired.some(({ id }) => id === field.id)
                    }
                  />
                ))}
            </div>

            <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-xs text-foreground">
                  Unidades y objetivos ministeriales
                </span>
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-muted-foreground">
                  Unidades responsables
                </span>
                <UnidadesMultiSelect
                  unidades={grandesUnidadesData?.unidades ?? []}
                  selectedIds={granUnidadIds}
                  onChange={setGranUnidadIds}
                  disabled={!workspace?.id}
                />
              </div>
              {workspace?.id ? (
                <EjeObjetivoSelector
                  workspaceId={workspace.id}
                  projectId={resolvedProjectId || undefined}
                  value={clasificacion}
                  onChange={setClasificacion}
                />
              ) : null}
            </div>

            <div className="space-y-3 rounded-xl border border-[#4B5D3A]/25 bg-[#4B5D3A]/[0.04] p-3.5">
              <div className="flex min-h-11 xl:min-h-8 items-center justify-between gap-3">
                <label
                  htmlFor="create-task-is-order"
                  className="flex cursor-pointer items-center gap-2 font-medium text-xs text-foreground"
                >
                  <ScrollText className="size-4 shrink-0 text-[#4B5D3A]" />
                  <span>Marcar como Orden del Ministro</span>
                </label>
                <Switch
                  id="create-task-is-order"
                  checked={isOrder}
                  onCheckedChange={setIsOrder}
                />
              </div>

              {isOrder ? (
                <div className="grid grid-cols-1 gap-2.5 border-[#4B5D3A]/15 border-t pt-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <span className="block font-medium text-[11px] text-muted-foreground">
                      Origen de la orden
                    </span>
                    <Select
                      value={orderOrigin}
                      onValueChange={(value) => {
                        if (
                          value === "discurso" ||
                          value === "audiencia" ||
                          value === "verbal" ||
                          value === "escrita"
                        ) {
                          setOrderOrigin(value);
                        }
                      }}
                    >
                      <SelectTrigger
                        aria-label="Origen de la orden"
                        className="min-h-11 xl:min-h-9 w-full"
                      >
                        <SelectValue>
                          {orderOrigin === "discurso"
                            ? "Discurso"
                            : orderOrigin === "audiencia"
                              ? "Audiencia"
                              : orderOrigin === "verbal"
                                ? "Verbal"
                                : "Escrita"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="discurso">Discurso</SelectItem>
                        <SelectItem value="audiencia">Audiencia</SelectItem>
                        <SelectItem value="verbal">Verbal</SelectItem>
                        <SelectItem value="escrita">Escrita</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="create-task-order-quote"
                      className="block font-medium text-[11px] text-muted-foreground"
                    >
                      Cita textual (opcional)
                    </label>
                    <Input
                      id="create-task-order-quote"
                      value={orderQuote}
                      onChange={(e) => setOrderQuote(e.target.value)}
                      placeholder="Instrucción textual del Ministro..."
                      className="min-h-11 xl:min-h-9"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {awaitingColumns && columnsError && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 px-5 py-2 text-sm text-muted-foreground sm:px-6"
            >
              {t("common:modals.createTask.statusLoadError")}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 xl:min-h-8"
                onClick={() => void refetchColumns()}
              >
                {t("common:error.tryAgain")}
              </Button>
            </div>
          )}

          <DialogFooter className="flex-shrink-0 flex-col gap-3 border-t border-border bg-background px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-11 xl:min-h-8 cursor-pointer items-center gap-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
                <input
                  type="checkbox"
                  checked={createMore}
                  onChange={(e) => setCreateMore(e.target.checked)}
                  className="size-4 rounded border-border bg-background text-primary transition-[border-color,box-shadow] focus:ring-2 focus:ring-ring focus:ring-offset-0"
                />
                <span>Crear y seguir creando</span>
              </label>

              {showMissingRequired && missingRequired.length > 0 && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs text-destructive-foreground"
                >
                  <CircleAlert aria-hidden="true" className="size-3.5" />
                  {t("tasks:customFields.missingRequired", {
                    count: missingRequired.length,
                  })}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 sm:gap-3">
              <span className="hidden items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                  Ctrl+Enter
                </kbd>
                <span>/</span>
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                  ⌘↵
                </kbd>
              </span>
              <Button
                type="button"
                onClick={() => handleOpenChange(false)}
                variant="outline"
                className="min-h-11 xl:min-h-9 border-border text-foreground hover:bg-accent"
              >
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={
                  !title.trim() ||
                  !resolvedProjectId ||
                  assigneeUnconfirmed ||
                  isSubmitting ||
                  awaitingColumns ||
                  isPreparingDraft
                }
                aria-busy={isPreparingDraft || isSubmitting}
                className="min-h-11 xl:min-h-9 disabled:opacity-50"
              >
                {isPreparingDraft
                  ? t("activity:comment.editor.uploadingFile")
                  : t("common:modals.createTask.createButton")}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>

      <AlertDialog
        open={discardConfirmationOpen}
        onOpenChange={setDiscardConfirmationOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("common:modals.createTask.discardTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("common:modals.createTask.discardDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 xl:min-h-8"
                />
              }
            >
              {t("common:actions.cancel")}
            </AlertDialogClose>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11 xl:min-h-8"
              onClick={closeAndReset}
            >
              {t("common:modals.createTask.discardButton")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

function CreateTaskModal(props: CreateTaskModalProps) {
  const { data: workspace } = useActiveWorkspace();
  const location = useLocation();
  const routeWorkspaceId = useParams({
    strict: false,
    select: (params) =>
      "workspaceId" in params && typeof params.workspaceId === "string"
        ? params.workspaceId
        : undefined,
  });
  // useActiveWorkspace may temporarily fall back to the previous organization
  // while the new route's organization list is loading.
  if (!props.open || (routeWorkspaceId && routeWorkspaceId !== workspace?.id))
    return null;

  // Closing or navigating ends the whole editing session, including pending
  // upload drafts, instead of carrying confidential fields into a new context.
  return (
    <CreateTaskModalContent
      key={JSON.stringify([workspace?.id, location.pathname, props.projectId])}
      {...props}
    />
  );
}

export default CreateTaskModal;
