import { beforeEach, describe, expect, it } from "vitest";
import { AccesRefuseError } from "@/server/access/session";
import type { Repositories } from "@/server/data/repositories";
import { changerActivationModele, creerUtilisateur, enregistrerReferentiel, supprimerProjet } from "@/server/services/admin";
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

describe("administration", () => {
  it("crée un utilisateur rattaché à une cellule, refuse un doublon d'adresse", async () => {
    const admin = await sessionDe(repos, "usr_admin");
    await creerUtilisateur(admin, { prenom: "Zoé", nom: "Petit", email: "zoe.petit@gix.example", role: "MEMBRE_CELLULE", celluleId: "cel_dev" });
    await expect(creerUtilisateur(admin, { prenom: "Z", nom: "P", email: "ZOE.PETIT@gix.example", role: "MEMBRE_CELLULE", celluleId: "cel_dev" })).rejects.toThrow(/déjà/);
    await expect(creerUtilisateur(admin, { prenom: "A", nom: "B", email: "a.b@gix.example", role: "PORTEUR_PROJET", celluleId: null })).rejects.toThrow(/cellule/);
  });

  it("ne permet ni de modifier ni de désactiver un profil existant", () => {
    const fonctions = Object.keys(admin);
    expect(fonctions).toContain("creerUtilisateur");
    expect(fonctions.some((f) => /modifierUtilisateur|desactiverUtilisateur|supprimerUtilisateur/.test(f))).toBe(false);
  });

  it("l'administrateur travaille dans la Vue Macro, l'administration en complément", () => {
    expect(ACCUEIL_PAR_ROLE.ADMIN).toBe("/macro");
    expect(navigationPour("ADMIN").map((s) => s.titre)).toEqual(["Vue Macro", "Administration"]);
  });

  it("seul l'admin gère les référentiels ; une cellule peuplée ne se désactive pas", async () => {
    const admin = await sessionDe(repos, "usr_admin");
    await expect(enregistrerReferentiel(admin, "cellules", { id: "cel_dev", code: "DEV", libelle: "Cellule Développement", description: "", actif: false })).rejects.toThrow(/utilisateur/);
    await enregistrerReferentiel(admin, "categoriesBudget", { id: null, code: "frm", libelle: "Formation", description: "", actif: true });
    expect(await repos.categoriesBudget.compter({ code: "FRM" })).toBe(1);
    await expect(enregistrerReferentiel(await sessionDe(repos, "usr_dir_si"), "categoriesBudget", { id: null, code: "X1", libelle: "X", description: "", actif: true })).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("garde au moins un modèle actif", async () => {
    await expect(changerActivationModele(await sessionDe(repos, "usr_admin"), "mod_standard", false)).rejects.toThrow(/Au moins un modèle/);
  });

  it("suppression logique réservée à l'admin", async () => {
    await expect(supprimerProjet(await sessionDe(repos, "usr_port_dev"), "prj_outillage", "Projet abandonné en comité")).rejects.toBeInstanceOf(AccesRefuseError);
    await supprimerProjet(await sessionDe(repos, "usr_admin"), "prj_outillage", "Projet abandonné en comité");
    const visibles = await listerProjetsVisibles(await sessionDe(repos, "usr_port_dev"));
    expect(visibles.map((p) => p.id)).not.toContain("prj_outillage");
  });
});

describe("données de démonstration", () => {
  it("contiennent des décisions en attente que le bon directeur peut trancher", async () => {
    const nadia = await sessionDe(repos, "usr_dir_client");
    const attente = await listerDecisionsEnAttente(nadia);
    const sat = attente.passages.find((d) => d.projetId === "prj_satisfaction")!;
    expect(sat.pretActuel).toBe(true);
    await deciderPassage(nadia, sat.id, true, "Go pour le cadrage");
    expect((await repos.projets.trouverParId("prj_satisfaction"))!.phase).toBe("CADRAGE");

    const philippe = await sessionDe(repos, "usr_dir_si");
    const chg = (await listerDecisionsEnAttente(philippe)).changements.find((c) => c.projetId === "prj_cloud")!;
    await deciderChangement(philippe, chg.id, true, "");
    expect((await repos.projets.trouverParId("prj_cloud"))!.reference!.dateFin).toBe("2027-09-30");
  });

  it("offrent un tableau de bord contrasté", async () => {
    const t = await obtenirTableauDeBord(await sessionDe(repos, "usr_admin"));
    expect(t.kpi.risquesEleves).toBeGreaterThan(0);
    expect(t.kpi.projetsDerapageCout).toBeGreaterThan(0);
    expect(t.kpi.decisionsEnAttente).toBe(2);
  });
});
