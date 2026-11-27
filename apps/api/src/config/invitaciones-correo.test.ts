import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_INVITACIONES_POR_CORREO,
  isEmailInvitationsEnabled,
} from "./invitaciones-correo";

describe("invitaciones-correo config", () => {
  it("disables email invitations by default", () => {
    expect(DEFAULT_INVITACIONES_POR_CORREO).toBe(false);
    expect(isEmailInvitationsEnabled({})).toBe(false);
  });

  it("respects AGENDA_INVITACIONES_POR_CORREO env override", () => {
    expect(
      isEmailInvitationsEnabled({ AGENDA_INVITACIONES_POR_CORREO: "true" }),
    ).toBe(true);
    expect(
      isEmailInvitationsEnabled({ AGENDA_INVITACIONES_POR_CORREO: "false" }),
    ).toBe(false);
  });
});
