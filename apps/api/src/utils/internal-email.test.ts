import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_INTERNAL_EMAIL_DOMAIN,
  generateOpaqueInternalEmail,
  getInternalEmailDomain,
  getInternalEmailDomains,
  isInternalEmail,
  isLegacyCedulaInternalEmail,
  maskInternalEmailForAudit,
  maskLegacyCedulaEmailsInString,
} from "./internal-email";

describe("internal-email", () => {
  it("resolves internal email domain from env or falls back safely", () => {
    expect(getInternalEmailDomain({})).toBe(DEFAULT_INTERNAL_EMAIL_DOMAIN);
    expect(
      getInternalEmailDomain({
        AGENDA_INTERNAL_EMAIL_DOMAIN: "  @interno.mppd.local ",
      }),
    ).toBe("interno.mppd.local");
    expect(
      getInternalEmailDomain({ AGENDA_INTERNAL_EMAIL_DOMAIN: "invalido" }),
    ).toBe(DEFAULT_INTERNAL_EMAIL_DOMAIN);
    expect(
      getInternalEmailDomains({
        AGENDA_INTERNAL_EMAIL_DOMAIN: "interno.mppd.local",
      }),
    ).toEqual(["interno.mppd.local", DEFAULT_INTERNAL_EMAIL_DOMAIN]);
  });

  it("generates opaque internal emails without exposing cedula", () => {
    const email1 = generateOpaqueInternalEmail("interno.mppd.local");
    const email2 = generateOpaqueInternalEmail("interno.mppd.local");
    expect(email1).toMatch(/^u-[a-z0-9]+@interno\.mppd\.local$/);
    expect(email2).toMatch(/^u-[a-z0-9]+@interno\.mppd\.local$/);
    expect(email1).not.toBe(email2);
    expect(email1).not.toContain("12345678");
  });

  it("detects internal and legacy cedula internal emails", () => {
    const env = { AGENDA_INTERNAL_EMAIL_DOMAIN: "interno.mppd.local" };
    expect(isInternalEmail("u-abc123@interno.mppd.local", env)).toBe(true);
    expect(isInternalEmail("v12345678@agenda.mppd.local", env)).toBe(true);
    expect(isInternalEmail("usuario@mppd.gob.ve", env)).toBe(false);

    expect(
      isLegacyCedulaInternalEmail("v12345678@agenda.mppd.local", env),
    ).toBe(true);
    expect(
      isLegacyCedulaInternalEmail("e8765432.a1b2c3d4@interno.mppd.local", env),
    ).toBe(true);
    expect(isLegacyCedulaInternalEmail("12345678@agenda.mppd.local", env)).toBe(
      true,
    );
    expect(
      isLegacyCedulaInternalEmail("u-12345678@agenda.mppd.local", env),
    ).toBe(false);
    expect(isLegacyCedulaInternalEmail("v12345678@gmail.com", env)).toBe(false);
  });

  it("masks legacy cedula internal emails inside strings without altering opaque emails", () => {
    const text =
      "Usuario v12345678@agenda.mppd.local y e8765432.ab12cd34@agenda.mppd.local pero u-12345678abc@agenda.mppd.local intacto";
    const masked = maskLegacyCedulaEmailsInString(text);
    expect(masked).toContain("V-••••5678");
    expect(masked).toContain("E-••••5432");
    expect(masked).toContain("u-12345678abc@agenda.mppd.local");
    expect(masked).not.toContain("v12345678@");
    expect(masked).not.toContain("e8765432");
  });

  it("masks internal emails for audit appropriately", () => {
    expect(
      maskInternalEmailForAudit("v12345678@agenda.mppd.local", "12345678", "V"),
    ).toBe("V-••••5678");
    expect(
      maskInternalEmailForAudit("e8765432.ab12cd34@agenda.mppd.local"),
    ).toBe("E-••••5432");
    expect(maskInternalEmailForAudit("u-abc123def@agenda.mppd.local")).toBe(
      "u-abc123def@agenda.mppd.local",
    );
    expect(maskInternalEmailForAudit("coronel@mppd.gob.ve")).toBe(
      "coronel@mppd.gob.ve",
    );
  });
});
