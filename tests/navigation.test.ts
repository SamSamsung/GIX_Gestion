import { describe, expect, it } from "vitest";
import { ROLES, Role, peutExercer } from "@/domain";
import { ACCUEIL_PAR_ROLE, navigationPour } from "@/config/navigation";

describe("navigation par rôle", () => {
  it.each(ROLES)("%s : chaque entrée est autorisée par la matrice, l'accueil est dans le menu", (role) => {
    const ctx = { role, projetsSuivis: new Set<string>(), projetsPortes: new Set<string>() };
    const entrees = navigationPour(ctx).flatMap((s) => s.entrees);
    expect(entrees.length).toBeGreaterThan(0);
    for (const e of entrees) expect(peutExercer(ctx, e.permission)).toBe(true);
    expect(entrees.map((e) => e.href)).toContain(ACCUEIL_PAR_ROLE[role]);
  });

  it("le chef de département dispose de la Vue Chef de département et de l'Administration", () => {
    expect(navigationPour(Role.CHEF_DEPARTEMENT).map((s) => s.titre)).toEqual(["Vue Chef de département", "Administration"]);
  });

  it("le chef de cellule voit Suivi de projet uniquement s'il suit au moins un projet", () => {
    const chef = navigationPour(Role.CHEF_CELLULE);
    expect(chef.map((s) => s.titre)).toEqual(["Vue Chef de cellule", "Vue Cellule"]);
    const chefHrefs = chef.flatMap((s) => s.entrees).map((e) => e.href);
    expect(chefHrefs).toContain("/projets/nouveau");
    expect(chefHrefs).toContain("/essais");
    const avecSuivi = navigationPour({ role: Role.CHEF_CELLULE, projetsSuivis: new Set(["p1"]), projetsPortes: new Set() });
    expect(avecSuivi.map((s) => s.titre)).toEqual(["Vue Chef de cellule", "Vue Cellule", "Suivi de projet"]);
  });

  it("le suiveur de projet dispose de la Vue Suiveur de projet et de la Vue Cellule avec création de projet et onglet Tests", () => {
    const suiveur = navigationPour(Role.SUIVEUR_PROJET);
    expect(suiveur.map((s) => s.titre)).toEqual(["Vue Suiveur de projet", "Vue Cellule"]);
    const suivHrefs = suiveur.flatMap((s) => s.entrees).map((e) => e.href);
    expect(suivHrefs).toContain("/projets/nouveau");
    expect(suivHrefs).toContain("/essais");
  });

  it("le membre dispose de l'onglet Tests et ne voit Suivi de projet que s'il est désigné suiveur d'au moins un projet", () => {
    const sansSuivi = navigationPour(Role.MEMBRE_CELLULE);
    expect(sansSuivi.map((s) => s.titre)).toEqual(["Vue Cellule"]);
    const hrefs = sansSuivi.flatMap((s) => s.entrees).map((e) => e.href);
    expect(hrefs).toContain("/projets/nouveau");
    expect(hrefs).toContain("/essais");

    const avecSuivi = navigationPour({ role: Role.MEMBRE_CELLULE, projetsSuivis: new Set(["p1"]), projetsPortes: new Set() });
    expect(avecSuivi.map((s) => s.titre)).toEqual(["Vue Cellule", "Suivi de projet"]);
  });

  it("le service administratif et le porteur disposent de leur vue dédiée", () => {
    expect(navigationPour(Role.SERVICE_ADMINISTRATIF).map((s) => s.titre)).toEqual(["Service administratif"]);
    const vuePorteur = navigationPour(Role.PORTEUR_PROJET);
    expect(vuePorteur.map((s) => s.titre)).toEqual(["Vue Porteur"]);
    const porteurHrefs = vuePorteur.flatMap((s) => s.entrees).map((e) => e.href);
    expect(porteurHrefs).toContain("/projets/nouveau");
    expect(porteurHrefs).toContain("/essais");
  });
});
