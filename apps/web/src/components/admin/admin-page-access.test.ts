import { describe, expect, it } from "vite-plus/test";
import { INSTANCE_PERMISSIONS } from "@kaneo/permissions";
import {
  getAdminPageRedirect,
  resolveAdminPageAccess,
} from "./admin-page-access";

const root = "/dashboard/settings/admin";

describe("admin page redirects", () => {
  it("lands full admins on Overview and support on Users", () => {
    expect(getAdminPageRedirect(root, INSTANCE_PERMISSIONS)).toBe(
      `${root}/overview`,
    );
    expect(getAdminPageRedirect(`${root}/`, ["users:read"])).toBe(
      `${root}/users`,
    );
  });

  it.each([
    "overview",
    "workspaces",
    "roles",
    "audit-log",
    "system",
    "settings",
    "webhooks",
  ])("redirects a support role away from %s", (page) => {
    expect(getAdminPageRedirect(`${root}/${page}`, ["users:read"])).toBe(
      `${root}/users`,
    );
  });

  it("requires instance settings permission for webhooks", () => {
    expect(
      resolveAdminPageAccess(`${root}/webhooks`, ["instance:settings"]),
    ).toEqual({ status: "allowed" });
    expect(resolveAdminPageAccess(`${root}/webhooks`, [])).toEqual({
      status: "denied",
    });
  });

  it("keeps allowed pages and marks accounts without any admin page as denied", () => {
    expect(resolveAdminPageAccess(`${root}/users`, ["users:read"])).toEqual({
      status: "allowed",
    });
    expect(
      resolveAdminPageAccess(`${root}/overview`, INSTANCE_PERMISSIONS),
    ).toEqual({ status: "allowed" });
    expect(getAdminPageRedirect(`${root}/users`, ["system:read"])).toBe(
      `${root}/system`,
    );
    expect(getAdminPageRedirect(root, ["instance:settings"])).toBe(
      `${root}/institucion`,
    );
    for (const permissions of [[], ["users:create"]] as const) {
      expect(resolveAdminPageAccess(root, permissions)).toEqual({
        status: "denied",
      });
      expect(getAdminPageRedirect(root, permissions)).toBeNull();
    }
  });
});
