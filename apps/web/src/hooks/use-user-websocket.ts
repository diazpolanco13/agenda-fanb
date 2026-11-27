import { workspaceStatusQueryKey } from "@/hooks/queries/workspace/use-workspace-archived";
import { windowId } from "@kaneo/libs";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { getApiUrl } from "@/fetchers/get-api-url";
import {
  evictInaccessibleWorkspaceCache,
  evictWorkspaceCache,
} from "@/lib/evict-workspace-cache";
import { authClient } from "@/lib/auth-client";
import { reconcileProjectAccess } from "@/lib/reconcile-project-access";

export function getUserWsUrl() {
  const base = getApiUrl("ws");
  const wsBase = base.replace(/^http/, "ws");
  return `${wsBase}/user?windowId=${encodeURIComponent(windowId)}`;
}

const MAX_RETRY_DELAY = 30_000;
const BASE_DELAY = 1000;
const WS_PING_INTERVAL_MS = 30_000;

/**
 * Maintains a user-scoped WebSocket connection for receiving user-targeted
 * real-time events (e.g. NOTIFICATION_CREATED). Invalidates TanStack Query
 * caches as needed, so no polling is required.
 */
export function useUserWebSocket() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const { data: session } = authClient.useSession();
  const activeWorkspaceRef = useRef(session?.session?.activeOrganizationId);
  activeWorkspaceRef.current = session?.session?.activeOrganizationId;
  useEffect(() => {
    if (!session?.user?.id) return;
    const userId = session.user.id;

    // A previous session's delayed socket events must not control this session.
    let disposed = false;
    let userRevoked = false;
    let hasClosedOnce = false;
    let activeSocket: WebSocket | null = null;
    let retryDelay = BASE_DELAY;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;
    let pingInterval: ReturnType<typeof setInterval> | null = null;

    function clearPing() {
      if (pingInterval !== null) {
        clearInterval(pingInterval);
        pingInterval = null;
      }
    }

    function refreshOrganizationState() {
      for (const signal of [
        "$listOrg",
        "$activeOrgSignal",
        "$activeMemberRoleSignal",
        "$sessionSignal",
      ])
        authClient.$store.notify(signal);
    }

    // The cookie may hold another tab's newer session, so never sign it out.
    function leaveSession() {
      if (userRevoked) return;
      userRevoked = true;
      clearPing();
      queryClient.clear();
      refreshOrganizationState();
      void navigate({ to: "/auth/sign-in" });
    }

    function checkEndedSession() {
      void authClient
        .getSession()
        .then(({ data, error }) => {
          if (disposed) return;
          if (error && error.status !== 401) throw error;
          if (data?.user.id === userId) connect();
          else leaveSession();
        })
        .catch(() => {
          if (disposed) return;
          const delay = retryDelay;
          retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY);
          retryTimeout = setTimeout(checkEndedSession, delay);
        });
    }

    function connect() {
      if (disposed) return;
      retryTimeout = null;
      const url = getUserWsUrl();
      const ws = new WebSocket(url);
      activeSocket = ws;

      ws.onopen = () => {
        if (disposed || activeSocket !== ws) return;
        retryDelay = BASE_DELAY;
        clearPing();
        pingInterval = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, WS_PING_INTERVAL_MS);
      };

      ws.onmessage = (event) => {
        if (disposed || activeSocket !== ws) return;
        try {
          const message = JSON.parse(event.data as string) as {
            type?: string;
            workspaceId?: string;
            workspaceIds?: string[] | null;
            reason?: string;
          };
          if (message.type === "USER_ACCESS_REVOKED") {
            leaveSession();
            return;
          }
          if (
            message.type === "WORKSPACE_ACCESS_SYNC" &&
            Array.isArray(message.workspaceIds) &&
            message.workspaceIds.every((id) => typeof id === "string")
          ) {
            const path = pathnameRef.current;
            const current =
              /^\/dashboard\/settings\/(workspace|projects)(\/|$)/.test(path)
                ? activeWorkspaceRef.current
                : path.match(/^\/dashboard\/workspace\/([^/]+)/)?.[1];
            const isCurrentAllowed =
              !current || message.workspaceIds.includes(current);
            const allowedSet = new Set(message.workspaceIds);
            const queriesBefore = queryClient.getQueryCache().getAll();
            const hadDisallowedCache = queriesBefore.some((query) => {
              const key0 = query.queryKey[0];
              const key1 = query.queryKey[1];
              return (
                (key0 === "projects" ||
                  key0 === "workspace" ||
                  key0 === "workspace-status" ||
                  key0 === "workspace-capabilities" ||
                  key0 === "active-workspace-users") &&
                typeof key1 === "string" &&
                !allowedSet.has(key1)
              );
            });
            const cacheCountBefore = queriesBefore.length;
            if (hasClosedOnce || !isCurrentAllowed || hadDisallowedCache) {
              evictInaccessibleWorkspaceCache(
                queryClient,
                message.workspaceIds,
              );
            }
            const evictedAny =
              hadDisallowedCache ||
              queryClient.getQueryCache().getAll().length < cacheCountBefore;
            const statusQueryKey = current
              ? workspaceStatusQueryKey(current)
              : (["workspace-status"] as const);
            const statusUpdatedAt =
              queryClient.getQueryState?.(statusQueryKey)?.dataUpdatedAt;
            if (
              hasClosedOnce ||
              !statusUpdatedAt ||
              Date.now() - statusUpdatedAt > 10_000
            ) {
              void queryClient.invalidateQueries({
                queryKey: ["workspace-status"],
              });
            }
            for (const workspaceId of message.workspaceIds)
              reconcileProjectAccess(
                queryClient,
                workspaceId,
                () => !disposed,
                hasClosedOnce,
              );
            if (hasClosedOnce || !isCurrentAllowed || evictedAny) {
              refreshOrganizationState();
            }
            if (current && !message.workspaceIds.includes(current))
              void navigate({ to: "/dashboard" });
          }
          if (
            message.type === "WORKSPACE_ACCESS_REVOKED" &&
            message.workspaceId
          ) {
            evictWorkspaceCache(queryClient, message.workspaceId);
            refreshOrganizationState();
            const path = pathnameRef.current;
            const current =
              /^\/dashboard\/settings\/(workspace|projects)(\/|$)/.test(path)
                ? activeWorkspaceRef.current
                : path.match(/^\/dashboard\/workspace\/([^/]+)/)?.[1];
            void queryClient.invalidateQueries({
              queryKey: workspaceStatusQueryKey(message.workspaceId),
            });
            if (
              current === message.workspaceId &&
              (message.reason !== "archived" ||
                !path.startsWith("/dashboard/workspace/"))
            )
              void navigate({ to: "/dashboard" });
          }
          if (message.type === "WORKSPACE_RESTORED" && message.workspaceId) {
            void queryClient.invalidateQueries({
              queryKey: ["admin", "workspaces"],
            });
            void queryClient.invalidateQueries({
              queryKey: workspaceStatusQueryKey(message.workspaceId),
            });
            void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
            refreshOrganizationState();
          }
          if (
            message.type === "PROJECT_ACCESS_CHANGED" &&
            message.workspaceId
          ) {
            const { workspaceId } = message;
            for (const queryKey of [
              ["projects", workspaceId],
              ["assigned-tasks", workspaceId],
              ["search", { workspaceId }],
              ["workspace-activity", workspaceId],
              ["labels", workspaceId],
              ["workspace-users", workspaceId, "project-access"],
              ["notifications"],
            ])
              void queryClient.invalidateQueries({ queryKey });
            reconcileProjectAccess(
              queryClient,
              workspaceId,
              () => !disposed,
              true,
            );
          }
          if (message.type === "NOTIFICATION_CREATED") {
            queryClient.invalidateQueries({ queryKey: ["notifications"] });
          }
        } catch {
          // Ignore malformed messages
        }
      };

      ws.onclose = (event) => {
        if (disposed || activeSocket !== ws) return;
        hasClosedOnce = true;
        clearPing();
        activeSocket = null;
        // 4001 reaches only the sockets of a session the provider ended.
        if (event?.code === 4001) {
          checkEndedSession();
          return;
        }
        if (event?.code === 1008) leaveSession();
        if (userRevoked) return;

        const delay = retryDelay;
        retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY);
        retryTimeout = setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      disposed = true;
      clearPing();
      if (retryTimeout !== null) {
        clearTimeout(retryTimeout);
      }
      activeSocket?.close();
    };
  }, [session?.user?.id, session?.session?.id, queryClient, navigate]);
}
