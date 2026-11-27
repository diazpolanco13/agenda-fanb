import { describe, expect, it } from "vite-plus/test";
import {
  getGradoFilterOptions,
  hasUserFilters,
  NO_USER_FILTERS,
  toAdminUserFilters,
} from "./user-filters";

describe("toAdminUserFilters", () => {
  it("sends only the filters that are set", () => {
    expect(toAdminUserFilters(NO_USER_FILTERS)).toEqual({});
    expect(
      toAdminUserFilters({
        status: "deactivated",
        role: "",
        emailVerified: "false",
        componente: "EJB",
        grado: "Coronel",
      }),
    ).toEqual({
      status: "deactivated",
      emailVerified: "false",
      componente: "EJB",
      grado: "Coronel",
    });
  });

  it("knows when any filter is set", () => {
    expect(hasUserFilters(NO_USER_FILTERS)).toBe(false);
    expect(hasUserFilters({ ...NO_USER_FILTERS, role: "admin" })).toBe(true);
    expect(hasUserFilters({ ...NO_USER_FILTERS, componente: "GNB" })).toBe(
      true,
    );
    expect(hasUserFilters({ ...NO_USER_FILTERS, grado: "Mayor" })).toBe(true);
  });

  it("builds unique rank options preserving the active rank", () => {
    expect(getGradoFilterOptions(["Coronel", "Mayor"], "Capitán")).toEqual([
      { value: "", labelKey: "settings:adminUsers.filters.anyRank" },
      { value: "Coronel", label: "Coronel" },
      { value: "Mayor", label: "Mayor" },
      { value: "Capitán", label: "Capitán" },
    ]);
  });
});
