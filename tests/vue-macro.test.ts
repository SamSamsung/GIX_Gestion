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

describe("tableau de bord", () => {
  it("le directeur voit tous les programmes et tous les projets de l'entreprise", async () => {
    const dir = await sessionDe(repos, "usr_dir");
    const tdb = await obtenirTableauDeBord(dir);
    expect(tdb.kpi.projets).toBe(5);
    expect(tdb.programmes.map((p) => p.id).sort()).toEqual(["prg_client", "prg_si"]);
    const roadmap = await obtenirRoadmap(dir);
    expect(roadmap.programmes).toHaveLength(2);
    expect(roadmap.programmes.flatMap((p) => p.projets)).toHaveLength(5);
  });

  it("refuse les membres et les porteurs", async () => {
    await expect(obtenirTableauDeBord(await sessionDe(repos, "usr_mbr_dev1"))).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(obtenirRoadmap(await sessionDe(repos, "usr_port_dev"))).rejects.toBeInstanceOf(AccesRefuseError);
  });
});

describe("arbitrages", () => {
  const base = { programmeId: "prg_si", sujet: "Report du projet", options: "", decision: "Suspension le temps de la réorganisation." };

  it("suspend un projet (lecture seule ensuite), puis le réactive, sur n'importe quel programme", async () => {
    const dir = await sessionDe(repos, "usr_dir");
    await deciderArbitrage(dir, { ...base, projetIds: ["prj_portail"], effet: "SUSPENDRE" });
    expect((await repos.projets.trouverParId("prj_portail"))!.statut).toBe("SUSPENDU");
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await expect(mettreAJourTache(lea, "tac_por_recherche", { avancement: 90 })).rejects.toBeInstanceOf(RegleMetierError);
    await deciderArbitrage(dir, { ...base, projetIds: ["prj_portail"], effet: "REACTIVER" });
    expect((await repos.projets.trouverParId("prj_portail"))!.statut).toBe("ACTIF");
    await deciderArbitrage(dir, { ...base, programmeId: "prg_client", projetIds: ["prj_crm"], effet: "SUSPENDRE" });
    expect((await repos.projets.trouverParId("prj_crm"))!.statut).toBe("SUSPENDU");
    expect((await listerArbitrages(dir)).length).toBeGreaterThanOrEqual(3);
  });

  it("exige un projet unique pour suspendre et la cohérence avec le programme choisi", async () => {
    const dir = await sessionDe(repos, "usr_dir");
    await expect(deciderArbitrage(dir, { ...base, programmeId: "prg_client", projetIds: ["prj_portail"], effet: "AUCUN" })).rejects.toBeInstanceOf(RegleMetierError);
    await expect(deciderArbitrage(dir, { ...base, projetIds: [], effet: "SUSPENDRE" })).rejects.toBeInstanceOf(RegleMetierError);
  });

  it("un porteur et un membre ne décident pas d'arbitrage", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    await expect(deciderArbitrage(julien, { ...base, projetIds: [], effet: "AUCUN" })).rejects.toBeInstanceOf(AccesRefuseError);
    const thomas = await sessionDe(repos, "usr_mbr_dev2");
    await expect(deciderArbitrage(thomas, { ...base, projetIds: [], effet: "AUCUN" })).rejects.toBeInstanceOf(AccesRefuseError);
  });
});
