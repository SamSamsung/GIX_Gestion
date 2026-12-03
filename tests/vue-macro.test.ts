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
  it("le directeur ne voit que ses programmes", async () => {
    const dir = await sessionDe(repos, "usr_dir_si");
    const tdb = await obtenirTableauDeBord(dir);
    expect(tdb.programmes.map((p) => p.id)).toEqual(["prg_si"]);
    expect(tdb.programmes[0]!.projets.every((p) => p.programmeId === "prg_si")).toBe(true);
  });

  it("l'admin voit tout", async () => {
    const admin = await sessionDe(repos, "usr_admin");
    const tdb = await obtenirTableauDeBord(admin);
    expect(tdb.kpi.projets).toBe(5);
    expect(tdb.programmes.length).toBe(2);
  });

  it("refuse les membres et les porteurs", async () => {
    await expect(obtenirTableauDeBord(await sessionDe(repos, "usr_mbr_dev1"))).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(obtenirRoadmap(await sessionDe(repos, "usr_port_dev"))).rejects.toBeInstanceOf(AccesRefuseError);
  });
});

describe("arbitrages", () => {
  const base = { programmeId: "prg_si", sujet: "Report du projet", options: "", decision: "Suspension le temps de la réorganisation." };

  it("suspend un projet (lecture seule ensuite), puis le réactive", async () => {
    const dir = await sessionDe(repos, "usr_dir_si");
    await deciderArbitrage(dir, { ...base, projetIds: ["prj_portail"], effet: "SUSPENDRE" });
    expect((await repos.projets.trouverParId("prj_portail"))!.statut).toBe("SUSPENDU");
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await expect(mettreAJourTache(lea, "tac_por_recherche", { avancement: 90 })).rejects.toBeInstanceOf(RegleMetierError);
    await deciderArbitrage(dir, { ...base, projetIds: ["prj_portail"], effet: "REACTIVER" });
    expect((await repos.projets.trouverParId("prj_portail"))!.statut).toBe("ACTIF");
    expect((await listerArbitrages(dir)).length).toBeGreaterThanOrEqual(2);
  });

  it("refuse hors programme et sans projet unique", async () => {
    const dir = await sessionDe(repos, "usr_dir_client");
    await expect(deciderArbitrage(dir, { ...base, projetIds: ["prj_portail"], effet: "AUCUN" })).rejects.toBeInstanceOf(AccesRefuseError);
    const si = await sessionDe(repos, "usr_dir_si");
    await expect(deciderArbitrage(si, { ...base, projetIds: [], effet: "SUSPENDRE" })).rejects.toBeInstanceOf(RegleMetierError);
  });

  it("un porteur ne décide pas d'arbitrage", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    await expect(deciderArbitrage(julien, { ...base, projetIds: [], effet: "AUCUN" })).rejects.toBeInstanceOf(AccesRefuseError);
  });
});
