import { describe, expect, it } from "vitest";
import { ROLES, Role, peutExercer } from "@/domain";
import { ACCUEIL_PAR_ROLE, navigationPour } from "@/config/navigation";

describe("navigation par rôle", () => {
  it.each(ROLES)("%s : chaque entrée est autorisée par la matrice, l'accueil est dans le menu", (role) => {
    const ctx = { role, projetsPortes: new Set<string>() };
    const entrees = navigationPour(ctx).flatMap((s) => s.entrees);
    expect(entrees.length).toBeGreaterThan(0);
    for (const e of entrees) expect(peutExercer(ctx, e.permission)).toBe(true);
    expect(entrees.map((e) => e.href)).toContain(ACCUEIL_PAR_ROLE[role]);
  });

  it("le directeur dispose de la Vue Macro et de l'Administration", () => {
    expect(navigationPour(Role.DIRECTEUR_PROGRAMME).map((s) => s.titre)).toEqual(["Vue Macro", "Administration"]);
  });

  it("le porteur dispose de la Vue Projet et de la Vue Cellule", () => {
    expect(navigationPour(Role.PORTEUR_PROJET).map((s) => s.titre)).toEqual(["Vue Projet", "Vue Cellule"]);
  });

  it("le membre ne voit la Vue Projet que s'il porte au moins un projet", () => {
    expect(navigationPour(Role.MEMBRE_CELLULE).map((s) => s.titre)).toEqual(["Vue Cellule"]);
    const avecProjet = navigationPour({ role: Role.MEMBRE_CELLULE, projetsPortes: new Set(["p1"]) });
    expect(avecProjet.map((s) => s.titre)).toEqual(["Vue Cellule", "Vue Projet"]);
    expect(avecProjet.flatMap((s) => s.entrees).map((e) => e.href)).not.toContain("/projets/nouveau");
  });
});
