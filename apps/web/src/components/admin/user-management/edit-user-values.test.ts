import { describe, expect, it } from "vite-plus/test";
import { buildUserUpdate, getEditUserValues } from "./edit-user-values";

const ada = {
  id: "ada",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "user,admin",
  vinculadoSigefanb: false,
  telefono: null,
  correoContacto: null,
};

const militar = {
  id: "mil-1",
  name: "Carlos Díaz",
  email: "v12345678@agenda.mppd.local",
  role: "responsable",
  vinculadoSigefanb: true,
  telefono: "0414-0000000",
  correoContacto: "cdiaz@mppd.gob.ve",
};

describe("getEditUserValues", () => {
  it("reads a multi-role account with admin as an admin", () => {
    expect(getEditUserValues(ada)).toEqual({
      name: "Ada Lovelace",
      email: "ada@example.com",
      role: "admin",
      telefono: "",
      correoContacto: "",
    });
  });

  it("reads a custom role, or user without one", () => {
    expect(getEditUserValues({ ...ada, role: "user,support" }).role).toBe(
      "support",
    );
    expect(getEditUserValues({ ...ada, role: "user" }).role).toBe("user");
  });
});

describe("buildUserUpdate", () => {
  it("trims the name and normalizes the email", () => {
    expect(
      buildUserUpdate(
        ada,
        { name: "  Ada  ", email: " ADA@Example.com ", role: "admin" },
        "someone-else",
      ),
    ).toEqual({ userId: "ada", name: "Ada", email: "ada@example.com" });
  });

  it("returns nothing when the name or email is blank", () => {
    expect(
      buildUserUpdate(
        ada,
        { name: " ", email: "ada@example.com", role: "admin" },
        "someone-else",
      ),
    ).toBeNull();
    expect(
      buildUserUpdate(
        ada,
        { name: "Ada", email: " ", role: "admin" },
        "someone-else",
      ),
    ).toBeNull();
  });

  it("assigns the chosen role on its own", () => {
    expect(
      buildUserUpdate(
        ada,
        { name: "Ada", email: "ada@example.com", role: "support" },
        "someone-else",
      ),
    ).toMatchObject({ role: "support" });
  });

  it("demotes an admin to user", () => {
    expect(
      buildUserUpdate(
        ada,
        { name: "Ada", email: "ada@example.com", role: "user" },
        "someone-else",
      ),
    ).toMatchObject({ role: "user" });
  });

  it("never changes your own role", () => {
    expect(
      buildUserUpdate(
        ada,
        { name: "Ada", email: "ada@example.com", role: "user" },
        "ada",
      ),
    ).not.toHaveProperty("role");
  });

  it("never sends name or email for SIGEFANB-linked users and updates contact/role only when changed", () => {
    expect(
      buildUserUpdate(
        militar,
        {
          name: "Otro Nombre",
          email: "otro@example.com",
          role: "responsable",
          telefono: "0414-0000000",
          correoContacto: "cdiaz@mppd.gob.ve",
        },
        "someone-else",
      ),
    ).toBeNull();

    const update = buildUserUpdate(
      militar,
      {
        name: "Otro Nombre",
        email: "otro@example.com",
        role: "secretaria",
        telefono: " 0412-9999999 ",
        correoContacto: " NUEVO@MPPD.gob.ve ",
      },
      "someone-else",
    );
    expect(update).toEqual({
      userId: "mil-1",
      role: "secretaria",
      telefono: "0412-9999999",
      correoContacto: "nuevo@mppd.gob.ve",
    });
    expect(update).not.toHaveProperty("name");
    expect(update).not.toHaveProperty("email");
  });
});
