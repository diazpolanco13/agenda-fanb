import { describe, expect, it } from "vite-plus/test";
import { buildCreateUserRequest } from "./create-user-values";
import { getAccountSetupMode } from "./get-account-setup-mode";

describe("buildCreateUserRequest", () => {
  it("trims the name and normalizes the email in manual mode", () => {
    expect(
      buildCreateUserRequest({
        desdeSigefanb: false,
        name: "  Nora New ",
        email: " Nora@Example.COM ",
        role: "admin",
      }),
    ).toEqual({ name: "Nora New", email: "nora@example.com", role: "admin" });
  });

  it("needs a name and an email in manual mode", () => {
    expect(
      buildCreateUserRequest({
        desdeSigefanb: false,
        name: " ",
        email: "a@b.c",
        role: "user",
      }),
    ).toBeNull();
    expect(
      buildCreateUserRequest({
        desdeSigefanb: false,
        name: "A",
        email: " ",
        role: "user",
      }),
    ).toBeNull();
  });

  it("builds a SIGEFANB request with optional contact and temporary password", () => {
    expect(
      buildCreateUserRequest({
        desdeSigefanb: true,
        name: "IGNORED",
        email: "",
        cedula: "V-12.345.678",
        nacionalidad: "v",
        role: "responsable",
        telefono: " 0414-1234567 ",
        correo: " Oficial@MPPD.gob.ve ",
        generarContrasenaTemporal: true,
      }),
    ).toEqual({
      desdeSigefanb: true,
      cedula: "12345678",
      nacionalidad: "V",
      role: "responsable",
      telefono: "0414-1234567",
      correo: "oficial@mppd.gob.ve",
      generarContrasenaTemporal: true,
    });
  });

  it("returns null when SIGEFANB cedula is invalid or missing", () => {
    expect(
      buildCreateUserRequest({
        desdeSigefanb: true,
        name: "",
        email: "",
        cedula: "123",
        role: "responsable",
      }),
    ).toBeNull();
  });

  it("includes deduplicated workspace assignments when provided", () => {
    expect(
      buildCreateUserRequest({
        desdeSigefanb: true,
        name: "",
        email: "",
        cedula: "12345678",
        nacionalidad: "V",
        role: "responsable",
        workspaces: [
          { workspaceId: "ws-1", role: "member" },
          { workspaceId: "ws-2", role: "viewer" },
          { workspaceId: "ws-1", role: "responsable" },
        ],
      }),
    ).toEqual({
      desdeSigefanb: true,
      cedula: "12345678",
      nacionalidad: "V",
      role: "responsable",
      workspaces: [
        { workspaceId: "ws-1", role: "responsable" },
        { workspaceId: "ws-2", role: "viewer" },
      ],
    });
  });
});

describe("getAccountSetupMode", () => {
  it("emails a password link by default", () => {
    expect(getAccountSetupMode({ hasSmtp: true })).toBe("email");
    expect(getAccountSetupMode(undefined)).toBe("email");
  });

  it("warns when email delivery is not configured", () => {
    expect(getAccountSetupMode({ hasSmtp: false })).toBe("noEmail");
  });

  it("creates single sign-on accounts when password sign-up or sign-in is off", () => {
    expect(
      getAccountSetupMode({
        hasSmtp: false,
        disablePasswordRegistration: true,
      }),
    ).toBe("sso");
    expect(getAccountSetupMode({ hasSmtp: true, disableLoginForm: true })).toBe(
      "sso",
    );
  });
});
