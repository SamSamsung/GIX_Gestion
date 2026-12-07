import { beforeEach, describe, expect, it } from "vitest";
import { AccesRefuseError } from "@/server/access/session";
import type { Repositories } from "@/server/data/repositories";
import { changerActivationModele, enregistrerReferentiel, supprimerProjet } from "@/server/services/admin";
import * as admin from "@/server/services/admin";
import { ACCUEIL_PAR_ROLE, navigationPour } from "@/config/navigation";
import { obtenirTableauDeBord } from "@/server/services/macro";
import { deciderChangement, deciderPassage, listerDecisionsEnAttente } from "@/server/services/projet/gouvernance";
import { listerProjetsVisibles } from "@/server/services/projets";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

describe("administration (directeur de programme)", () => {
  it("n'offre aucune création, modification ni désactivation de compte (l'annuaire fait foi)", () => {
    expect(Object.keys(admin).some((f) => /Utilisateur/.test(f))).toBe(false);
  });

  it("le directeur travaille dans la Vue Macro, avec l'administration en complément", () => {
    expect(ACCUEIL_PAR_ROLE.DIRECTEUR_PROGRAMME).toBe("/macro");
    expect(navigationPour("DIRECTEUR_PROGRAMME").map((s) => s.titre)).toEqual(["Vue Macro", "Administration"]);
  });

  it("seul le directeur gère les référentiels ; une cellule peuplée ne se désactive pas", async () => {
    const dir = await sessionDe(repos, "usr_dir");
    await expect(enregistrerReferentiel(dir, "cellules", { id: "cel_dev", code: "DEV", libelle: "Cellule Développement", description: "", actif: false })).rejects.toThrow(/utilisateur/);
    await enregistrerReferentiel(dir, "categoriesBudget", { id: null, code: "frm", libelle: "Formation", description: "", actif: true });
    expect(await repos.categoriesBudget.compter({ code: "FRM" })).toBe(1);
    await expect(enregistrerReferentiel(await sessionDe(repos, "usr_port_dev"), "categoriesBudget", { id: null, code: "X1", libelle: "X", description: "", actif: true })).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(enregistrerReferentiel(await sessionDe(repos, "usr_mbr_dev1"), "categoriesBudget", { id: null, code: "X2", libelle: "X", description: "", actif: true })).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("garde au moins un modèle actif", async () => {
    await expect(changerActivationModele(await sessionDe(repos, "usr_dir"), "mod_standard", false)).rejects.toThrow(/Au moins un modèle/);
  });

  it("suppression logique réservée au directeur de programme", async () => {
    await expect(supprimerProjet(await sessionDe(repos, "usr_port_dev"), "prj_outillage", "Projet abandonné en comité")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(supprimerProjet(await sessionDe(repos, "usr_mbr_dev2"), "prj_outillage", "Projet abandonné en comité")).rejects.toBeInstanceOf(AccesRefuseError);
    await supprimerProjet(await sessionDe(repos, "usr_dir"), "prj_outillage", "Projet abandonné en comité");
    const visibles = await listerProjetsVisibles(await sessionDe(repos, "usr_mbr_dev2"));
    expect(visibles.map((p) => p.id)).not.toContain("prj_outillage");
  });
});

describe("données de démonstration", () => {
  it("contiennent des décisions en attente sur tous les programmes que le directeur tranche", async () => {
    const dir = await sessionDe(repos, "usr_dir");
    const attente = await listerDecisionsEnAttente(dir);
    const sat = attente.passages.find((d) => d.projetId === "prj_satisfaction")!;
    expect(sat.pretActuel).toBe(true);
    await deciderPassage(dir, sat.id, true, "Go pour le cadrage");
    expect((await repos.projets.trouverParId("prj_satisfaction"))!.phase).toBe("CADRAGE");

    const chg = attente.changements.find((c) => c.projetId === "prj_cloud")!;
    await deciderChangement(dir, chg.id, true, "");
    expect((await repos.projets.trouverParId("prj_cloud"))!.reference!.dateFin).toBe("2027-09-30");
  });

  it("offrent un tableau de bord contrasté", async () => {
    const t = await obtenirTableauDeBord(await sessionDe(repos, "usr_dir"));
    expect(t.kpi.risquesEleves).toBeGreaterThan(0);
    expect(t.kpi.projetsDerapageCout).toBeGreaterThan(0);
    expect(t.kpi.decisionsEnAttente).toBe(2);
  });
});
