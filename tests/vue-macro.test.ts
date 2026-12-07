import { beforeEach, describe, expect, it } from "vitest";
import { AccesRefuseError } from "@/server/access/session";
import type { Repositories } from "@/server/data/repositories";
import { RegleMetierError } from "@/server/services/erreurs";
import { deciderArbitrage, listerArbitrages, obtenirRoadmap, obtenirTableauDeBord } from "@/server/services/macro";
import { mettreAJourTache } from "@/server/services/taches";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

describe("tableau de bord Chef de département", () => {
  it("le chef de département voit tous les programmes et tous les projets de l'entreprise", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    const tdb = await obtenirTableauDeBord(chef);
    expect(tdb.kpi.projets).toBe(5);
    expect(tdb.programmes.map((p) => p.id).sort()).toEqual(["prg_client", "prg_si"]);
    const roadmap = await obtenirRoadmap(chef);
    expect(roadmap.programmes).toHaveLength(2);
    expect(roadmap.programmes.flatMap((p) => p.projets)).toHaveLength(5);
  });

  it("refuse les rôles cellule, suiveur, chef de cellule, porteur et administratif", async () => {
    for (const uid of ["usr_mbr_dev1", "usr_suiv_dev", "usr_chef_dev", "usr_porteur_op1", "usr_admin_srv"]) {
      await expect(obtenirTableauDeBord(await sessionDe(repos, uid)), uid).rejects.toBeInstanceOf(AccesRefuseError);
      await expect(obtenirRoadmap(await sessionDe(repos, uid)), uid).rejects.toBeInstanceOf(AccesRefuseError);
    }
  });
});

describe("arbitrages", () => {
  const base = { programmeId: "prg_si", sujet: "Report du projet", options: "", decision: "Suspension le temps de la réorganisation." };

  it("suspend un projet (lecture seule ensuite), puis le réactive, sur n'importe quel programme", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    await deciderArbitrage(chef, { ...base, projetIds: ["prj_portail"], effet: "SUSPENDRE" });
    expect((await repos.projets.trouverParId("prj_portail"))!.statut).toBe("SUSPENDU");
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await expect(mettreAJourTache(lea, "tac_por_recherche", { avancement: 90 })).rejects.toBeInstanceOf(RegleMetierError);
    await deciderArbitrage(chef, { ...base, projetIds: ["prj_portail"], effet: "REACTIVER" });
    expect((await repos.projets.trouverParId("prj_portail"))!.statut).toBe("ACTIF");
    await deciderArbitrage(chef, { ...base, programmeId: "prg_client", projetIds: ["prj_crm"], effet: "SUSPENDRE" });
    expect((await repos.projets.trouverParId("prj_crm"))!.statut).toBe("SUSPENDU");
    expect((await listerArbitrages(chef)).length).toBeGreaterThanOrEqual(3);
  });

  it("exige un projet unique pour suspendre et la cohérence avec le programme choisi", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    await expect(deciderArbitrage(chef, { ...base, programmeId: "prg_client", projetIds: ["prj_portail"], effet: "AUCUN" })).rejects.toBeInstanceOf(RegleMetierError);
    await expect(deciderArbitrage(chef, { ...base, projetIds: [], effet: "SUSPENDRE" })).rejects.toBeInstanceOf(RegleMetierError);
  });

  it("les autres rôles ne décident pas d'arbitrage", async () => {
    for (const uid of ["usr_suiv_dev", "usr_mbr_dev2", "usr_chef_dev", "usr_porteur_op1"]) {
      await expect(deciderArbitrage(await sessionDe(repos, uid), { ...base, projetIds: [], effet: "AUCUN" })).rejects.toBeInstanceOf(AccesRefuseError);
    }
  });
});
