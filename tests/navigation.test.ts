import { describe, expect, it } from "vitest";
import { ROLES, aLaPermission } from "@/domain";
import { ACCUEIL_PAR_ROLE, navigationPour } from "@/config/navigation";

describe("navigation par rôle", () => {
  it.each(ROLES)("%s : chaque entrée est autorisée par la matrice, l'accueil est dans le menu", (role) => {
    const entrees = navigationPour(role).flatMap((s) => s.entrees);
    expect(entrees.length).toBeGreaterThan(0);
    for (const e of entrees) expect(aLaPermission(role, e.permission)).toBe(true);
    expect(entrees.map((e) => e.href)).toContain(ACCUEIL_PAR_ROLE[role]);
  });
});
