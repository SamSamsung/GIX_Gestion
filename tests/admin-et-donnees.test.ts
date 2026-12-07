import { beforeEach, describe, expect, it } from "vitest";
import { AccesRefuseError } from "@/server/access/session";
import type { Repositories } from "@/server/data/repositories";
import { changerActivationModele, enregistrerReferentiel, supprimerProjet } from "@/server/services/admin";
import * as admin from "@/server/services/admin";
import { ACCUEIL_PAR_ROLE, navigationPour } from "@/config/navigation";
import { obtenirTableauDeBord } from "@/server/services/macro";
import { deciderChangement, deciderPassage, listerDecisionsEnAttente } from "@/server/services/projet/gouvernance";
import { listerDocumentsAdministratifs, validerLivrable } from "@/server/services/projet/livrables-projet";
import { listerProjetsVisibles } from "@/server/services/projets";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

describe("administration (chef de département)", () => {
  it("n'offre aucune création, modification ni désactivation de compte (l'annuaire fait foi)", () => {
    expect(Object.keys(admin).some((f) => /Utilisateur/.test(f))).toBe(false);
  });

  it("le chef de département travaille dans la Vue Chef de département (/macro) avec l'administration en complément", () => {
    expect(ACCUEIL_PAR_ROLE.CHEF_DEPARTEMENT).toBe("/macro");
    expect(navigationPour("CHEF_DEPARTEMENT").map((s) => s.titre)).toEqual(["Vue Chef de département", "Administration"]);
  });

  it("seul le chef de département gère les référentiels ; une cellule peuplée ne se désactive pas", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    await expect(enregistrerReferentiel(chef, "cellules", { id: "cel_dev", code: "DEV", libelle: "Cellule Développement", description: "", actif: false })).rejects.toThrow(/utilisateur/);
    await enregistrerReferentiel(chef, "categoriesBudget", { id: null, code: "frm", libelle: "Formation", description: "", actif: true });
    expect(await repos.categoriesBudget.compter({ code: "FRM" })).toBe(1);
    await enregistrerReferentiel(chef, "typesLivrable", { id: null, code: "mar", libelle: "Marché", description: "", actif: true, validationAdministrative: true });
    const [mar] = await repos.typesLivrable.lister({ code: "MAR" });
    expect(mar?.validationAdministrative).toBe(true);

    await expect(enregistrerReferentiel(await sessionDe(repos, "usr_suiv_dev"), "categoriesBudget", { id: null, code: "X1", libelle: "X", description: "", actif: true })).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(enregistrerReferentiel(await sessionDe(repos, "usr_chef_dev"), "categoriesBudget", { id: null, code: "X2", libelle: "X", description: "", actif: true })).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("garde au moins un modèle actif", async () => {
    await expect(changerActivationModele(await sessionDe(repos, "usr_chef_dep"), "mod_standard", false)).rejects.toThrow(/Au moins un modèle/);
  });

  it("suppression logique réservée au chef de département", async () => {
    await expect(supprimerProjet(await sessionDe(repos, "usr_suiv_dev"), "prj_outillage", "Projet abandonné en comité")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(supprimerProjet(await sessionDe(repos, "usr_chef_dev"), "prj_outillage", "Projet abandonné en comité")).rejects.toBeInstanceOf(AccesRefuseError);
    await supprimerProjet(await sessionDe(repos, "usr_chef_dep"), "prj_outillage", "Projet abandonné en comité");
    const visibles = await listerProjetsVisibles(await sessionDe(repos, "usr_mbr_dev2"));
    expect(visibles.map((p) => p.id)).not.toContain("prj_outillage");
  });
});

describe("données de démonstration", () => {
  it("contiennent des décisions en attente tranchées par les suiveurs et des documents en attente pour l'administratif", async () => {
    const karim = await sessionDe(repos, "usr_suiv_data");
    const attenteKarim = await listerDecisionsEnAttente(karim);
    const sat = attenteKarim.passages.find((d) => d.projetId === "prj_satisfaction")!;
    expect(sat.pretActuel).toBe(true);
    await deciderPassage(karim, sat.id, true, "Go pour le cadrage");
    expect((await repos.projets.trouverParId("prj_satisfaction"))!.phase).toBe("CADRAGE");

    const sophie = await sessionDe(repos, "usr_suiv_infra");
    const attenteSophie = await listerDecisionsEnAttente(sophie);
    const chg = attenteSophie.changements.find((c) => c.projetId === "prj_cloud")!;
    await deciderChangement(sophie, chg.id, true, "");
    expect((await repos.projets.trouverParId("prj_cloud"))!.reference!.dateFin).toBe("2027-09-30");

    const admin = await sessionDe(repos, "usr_admin_srv");
    const docs = await listerDocumentsAdministratifs(admin);
    expect(docs.compteurs.aValider).toBe(2);
    await validerLivrable(admin, "liv_por_devis");
    await validerLivrable(admin, "liv_crm_conv");
    expect((await listerDocumentsAdministratifs(admin)).compteurs.aValider).toBe(0);
  });

  it("offrent un tableau de bord contrasté pour le chef de département", async () => {
    const t = await obtenirTableauDeBord(await sessionDe(repos, "usr_chef_dep"));
    expect(t.kpi.risquesEleves).toBeGreaterThan(0);
    expect(t.kpi.projetsDerapageCout).toBeGreaterThan(0);
    expect(t.kpi.decisionsEnAttente).toBe(2);
  });
});
