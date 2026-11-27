import { useNavigate, useParams } from "@tanstack/react-router";
import { toastManager } from "@/components/ui/toast";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useShortcut } from "@/lib/shortcuts/use-shortcut";

export function GlobalShortcuts() {
  const navigate = useNavigate();
  const { workspaceId: routeWorkspaceId } = useParams({
    strict: false,
    select: (params) => ({
      workspaceId:
        "workspaceId" in params && typeof params.workspaceId === "string"
          ? params.workspaceId
          : undefined,
    }),
  });
  const { data: workspace } = useActiveWorkspace();
  const workspaceId = routeWorkspaceId ?? workspace?.id;
  const { data: projects = [] } = useGetProjects(
    { workspaceId: workspaceId ?? "" },
    true,
  );
  const base = workspaceId ? `/dashboard/workspace/${workspaceId}` : null;
  const enabled = Boolean(base);
  const go = (path: string) => {
    if (base) navigate({ to: `${base}${path}` });
  };

  useShortcut("goToHome", () => go(""), { enabled });
  useShortcut("goToInbox", () => go("/inbox"), { enabled });
  useShortcut("goToMyTasks", () => go("/my-tasks"), { enabled });
  useShortcut("goToProjects", () => go("/projects"), { enabled });
  useShortcut("goToSettings", () =>
    navigate({ to: "/dashboard/settings/account/information" }),
  );
  useShortcut(
    "goToProject",
    (event) => {
      const project = projects[Number(event.code.replace("Digit", "")) - 1];
      if (project) go(`/project/${project.id}/board`);
    },
    { enabled: enabled && projects.length > 0 },
  );
  useShortcut("dismissToasts", () => toastManager.close());

  return null;
}
