import { describe, expect, it } from "vite-plus/test";
import {
  sanitizeAuditMetadata,
  sanitizeAuditTargetLabel,
} from "./sanitize-audit-metadata";

describe("sanitizeAuditMetadata", () => {
  it("drops credential-like keys at any depth", () => {
    expect(
      sanitizeAuditMetadata({
        reason: "Left",
        password: "hunter2",
        newPassword: "hunter3",
        sessionToken: "abc",
        nested: { apiKey: "kn_1", api_key: "kn_2", key: "k", secret: "s" },
        list: [{ token: "t", role: "admin" }],
      }),
    ).toEqual({ reason: "Left", nested: {}, list: [{ role: "admin" }] });
  });

  it("stores dates as ISO strings", () => {
    expect(
      sanitizeAuditMetadata({ expiresAt: new Date("2026-11-01T00:00:00Z") }),
    ).toEqual({ expiresAt: "2026-11-01T00:00:00.000Z" });
  });

  it("keeps ordinary values and removes undefined ones", () => {
    expect(
      sanitizeAuditMetadata({ role: "user", count: 2, gone: undefined }),
    ).toEqual({ role: "user", count: 2 });
  });

  it("masks cedula fields and redacts raw foto URLs", () => {
    expect(
      sanitizeAuditMetadata({
        cedula: "12345678",
        url: "/api/sigefanb/foto/12345678",
        changes: {
          email: {
            from: "v12345678@agenda.mppd.local",
            to: "e8765432.a1b2c3d4@agenda.mppd.local",
          },
        },
      }),
    ).toEqual({
      cedula: "V-••••5678",
      url: "/api/sigefanb/foto/[redacted]",
      changes: {
        email: {
          from: "V-••••5678",
          to: "E-••••5432",
        },
      },
    });
  });

  it("masks legacy cedula internal emails in target labels while keeping opaque emails", () => {
    expect(sanitizeAuditTargetLabel("v12345678@agenda.mppd.local")).toBe(
      "V-••••5678",
    );
    expect(
      sanitizeAuditTargetLabel("e8765432.a1b2c3d4@agenda.mppd.local"),
    ).toBe("E-••••5432");
    expect(sanitizeAuditTargetLabel("u-abc123def@agenda.mppd.local")).toBe(
      "u-abc123def@agenda.mppd.local",
    );
    expect(sanitizeAuditTargetLabel(null)).toBeNull();
  });
});
