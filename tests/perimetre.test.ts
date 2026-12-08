import { describe, expect, it } from "vitest";
import { Role, type Permission } from "@/domain";
import { construireContexte } from "@/server/access/contexte";
import { filtreProjets, projetsVisiblesPour } from "@/server/access/perimetre";
import { creerRepositoriesMemoire } from "@/server/data/memory/repositories-memoire";
import { donneesFictives } from "@/server/data/memory/donnees-fictives";

async function projetsVisibles(utilisateurId: string, permission: Permission = "projet.lire") {
  const repos = creerRepositoriesMemoire(donneesFictives());
  const u = (await repos.utilisateurs.trouverParId(utilisateurId))!;
  const ctx = await construireContexte(u, repos);
  return (await projetsVisiblesPour(repos, ctx, permission)).map((p) => p.id).sort();
}

describe("filtrage des projets par périmètre (données fictives)", () => {
  it("membre de cellule : voit les projets de sa cellule et lit le budget sans pouvoir le modifier", async () => {
    expect(await projetsVisibles("usr_mbr_dev1")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_mbr_dev1", "budget.lire")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_mbr_dev1", "budget.modifier")).toEqual([]);
    expect(await projetsVisibles("usr_mbr_dev1", "gate.valider")).toEqual([]);
  });

  it("membre désigné suiveur d'un projet : valide et gère le budget uniquement sur son projet suivi", async () => {
    expect(await projetsVisibles("usr_mbr_dev2", "projet.lire")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_mbr_dev2", "budget.modifier")).toEqual(["prj_outillage"]);
    expect(await projetsVisibles("usr_mbr_dev2", "gate.valider")).toEqual(["prj_outillage"]);
    expect(await projetsVisibles("usr_mbr_dev2", "livrable.valider")).toEqual(["prj_outillage"]);
  });

  it("suiveur de projet : voit toute la cellule, valide et gère le budget uniquement sur ses projets suivis", async () => {
    expect(await projetsVisibles("usr_suiv_dev", "projet.lire")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_suiv_dev", "budget.modifier")).toEqual(["prj_portail"]);
    expect(await projetsVisibles("usr_suiv_dev", "gate.valider")).toEqual(["prj_portail"]);
    expect(await projetsVisibles("usr_suiv_data", "gate.valider")).toEqual(["prj_crm", "prj_satisfaction"]);
  });

  it("chef de cellule : gère le budget, assigne les suiveurs et lit l'audit uniquement sur sa cellule", async () => {
    expect(await projetsVisibles("usr_chef_dev", "budget.modifier")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_chef_dev", "projet.changerSuiveur")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_chef_dev", "audit.lire")).toEqual(["prj_outillage", "prj_portail"]);
  });

  it("porteur de projet (opérateur) : lecture seule sur ses projets demandés", async () => {
    expect(await projetsVisibles("usr_porteur_op1", "projet.lire")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_porteur_op1", "budget.lire")).toEqual([]);
    expect(await projetsVisibles("usr_porteur_op2", "projet.lire")).toEqual(["prj_crm", "prj_satisfaction"]);
  });

  it("service administratif & chef de département : voient tous les projets", async () => {
    expect(await projetsVisibles("usr_admin_srv", "livrable.validerAdmin")).toHaveLength(5);
    expect(await projetsVisibles("usr_chef_dep", "projet.lire")).toHaveLength(5);
  });

  it("les projets supprimés (logiquement) disparaissent", async () => {
    const repos = creerRepositoriesMemoire(donneesFictives());
    await repos.projets.modifier("prj_crm", { supprimeLe: "2026-12-01T00:00:00.000Z", supprimeParId: "usr_chef_dep" });
    const chef = (await repos.utilisateurs.trouverParId("usr_chef_dep"))!;
    const ctx = await construireContexte(chef, repos);
    expect(ctx.role).toBe(Role.CHEF_DEPARTEMENT);
    const ids = (await repos.projets.lister(filtreProjets(ctx, "projet.lire"))).map((p) => p.id);
    expect(ids).not.toContain("prj_crm");
  });
});
