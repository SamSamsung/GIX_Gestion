import { beforeEach, describe, expect, it } from "vitest";
import { StatutLivrable, StatutTache } from "@/domain";
import { AccesRefuseError } from "@/server/access/session";
import { verifierChaineAudit } from "@/server/audit/integrite";
import type { Repositories } from "@/server/data/repositories";
import { signalerBlocage } from "@/server/services/blocages";
import {
  TAUX_HORAIRE_DEFAUT_EUROS,
  creerLotRapide,
  creerProgramme,
  creerProjetRapide,
  creerTacheRapide,
  decalerTacheTimeline,
  deplacerTacheKanban,
  exporterSuiviJson,
  importerSuiviJson,
  modifierLotRapide,
  modifierProgramme,
  modifierProjetRapide,
  modifierTacheComplete,
  obtenirDonneesDepartement,
  reaffecterLot,
  reordonnerProgramme,
  reordonnerProjet,
  saisirTempsRapide,
  supprimerLotRapide,
  supprimerProgramme,
  supprimerProjetRapide,
  supprimerSaisieTemps,
  supprimerTacheRapide,
} from "@/server/services/departement";
import { RegleMetierError } from "@/server/services/erreurs";
import { consulterJournal } from "@/server/services/journal";
import { deposerLivrable } from "@/server/services/livrables";
import { ajouterLigneBudget } from "@/server/services/projet/budget";
import { changerSuiveurProjet } from "@/server/services/projet/equipe";
import { deciderChangement, deciderPassage, modifierFiche, soumettrePassage } from "@/server/services/projet/gouvernance";
import { listerDocumentsAdministratifs, rejeterLivrable, validerLivrable } from "@/server/services/projet/livrables-projet";
import { publierMeteo } from "@/server/services/projet/meteo";
import { obtenirVuePorteur } from "@/server/services/projets";
import { mettreAJourTache } from "@/server/services/taches";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

describe("frontières d'accès des 6 vues / rôles", () => {
  it("Vue Porteur de projet (opérateur) : consultation stricte des projets demandés, aucune action", async () => {
    const antoine = await sessionDe(repos, "usr_porteur_op1");
    const vus = await obtenirVuePorteur(antoine);
    expect(vus.map((p) => p.id).sort()).toEqual(["prj_outillage", "prj_portail"]);
    expect(vus.find((p) => p.id === "prj_portail")!.prochainsJalons.length).toBeGreaterThan(0);

    const pOut = (await repos.projets.trouverParId("prj_outillage"))!;
    await expect(
      modifierFiche(antoine, "prj_outillage", {
        nom: "Modif",
        description: pOut.description,
        objectifs: pOut.objectifs,
        perimetre: pOut.perimetre,
        horsPerimetre: pOut.horsPerimetre,
        beneficiaires: pOut.beneficiaires,
        hypothesesContraintes: pOut.hypothesesContraintes,
        dateDebut: pOut.dateDebut,
        dateFin: pOut.dateFin,
        budgetTotal: pOut.budgetTotal,
      }),
    ).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(mettreAJourTache(antoine, "tac_por_recherche", { avancement: 90 })).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(signalerBlocage(antoine, "tac_por_recherche", "Description suffisamment longue")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(deposerLivrable(antoine, "liv_por_spec", { nom: "a.pdf", taille: 10 }, "")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(soumettrePassage(antoine, "prj_outillage", "Go")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(creerTacheRapide(antoine, { projetId: "prj_outillage", titre: "Tâche opérateur" })).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("Vue Cellule : droits étendus sur la cellule (hors budget et rôles d'équipe), sans validations", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const outillageAvant = (await repos.projets.trouverParId("prj_outillage"))!;
    await modifierFiche(lea, "prj_outillage", {
      nom: outillageAvant.nom,
      description: "Complété par la cellule",
      objectifs: outillageAvant.objectifs,
      perimetre: "CI/CD complet",
      horsPerimetre: "",
      beneficiaires: outillageAvant.beneficiaires,
      hypothesesContraintes: "",
      dateDebut: "2027-01-05",
      dateFin: "2027-08-30",
      budgetTotal: outillageAvant.budgetTotal,
    });
    expect((await repos.projets.trouverParId("prj_outillage"))!.perimetre).toBe("CI/CD complet");

    // Un membre de cellule ne peut pas modifier le budget (fiche, lignes, budget projet rapide ou tâche avec budget)
    await expect(
      modifierFiche(lea, "prj_outillage", {
        ...outillageAvant,
        budgetTotal: 15_000_000,
      }),
    ).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(
      ajouterLigneBudget(lea, "prj_outillage", { categorieId: "cat_interne", libelle: "Dév", prevu: 500_000, consomme: 0 }),
    ).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(modifierProjetRapide(lea, "prj_outillage", { budgetEuros: 15_000 })).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(
      creerTacheRapide(lea, { projetId: "prj_outillage", titre: "Avec budget", budgetAlloueEuros: 500 }),
    ).rejects.toBeInstanceOf(AccesRefuseError);

    await publierMeteo(lea, "prj_outillage", {
      globale: "VERT",
      delai: "VERT",
      cout: "VERT",
      perimetre: "VERT",
      risques: "VERT",
      faitsMarquants: "Avancement nominal",
      pointsAttention: "",
    });
    const tId = await creerTacheRapide(lea, { projetId: "prj_outillage", titre: "Préparer pipeline" });
    expect((await repos.taches.trouverParId(tId))!.projetId).toBe("prj_outillage");

    await expect(deciderPassage(lea, "dpp_sat_1", true, "")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(deciderChangement(lea, "dch_clo_fin", true, "")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(validerLivrable(lea, "liv_por_devis")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(changerSuiveurProjet(lea, "prj_outillage", "usr_mbr_dev1")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(creerProgramme(lea, { nom: "Nouveau prog" })).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("Chef de cellule : gère le budget, assigne le suiveur uniquement dans sa cellule et lit le journal cellule", async () => {
    const chefDev = await sessionDe(repos, "usr_chef_dev");
    await ajouterLigneBudget(chefDev, "prj_outillage", { categorieId: "cat_interne", libelle: "Dév", prevu: 500_000, consomme: 0 });
    await expect(
      ajouterLigneBudget(chefDev, "prj_cloud", { categorieId: "cat_interne", libelle: "Dév", prevu: 500_000, consomme: 0 }),
    ).rejects.toBeInstanceOf(AccesRefuseError);

    await changerSuiveurProjet(chefDev, "prj_outillage", "usr_mbr_dev1");
    expect((await repos.projets.trouverParId("prj_outillage"))!.suiveurId).toBe("usr_mbr_dev1");

    await expect(changerSuiveurProjet(chefDev, "prj_cloud", "usr_mbr_infra")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(changerSuiveurProjet(chefDev, "prj_portail", "usr_mbr_infra")).rejects.toThrow(/cellule du projet/);

    const j = await consulterJournal(chefDev, {});
    expect(j.lignes.every((l) => l.projet === null || ["prj_portail", "prj_outillage"].includes(l.projet.id))).toBe(true);
    await expect(consulterJournal(chefDev, { projetId: "prj_cloud" })).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("Service administratif : valide/rejette exclusivement les documents à validation administrative", async () => {
    const admin = await sessionDe(repos, "usr_admin_srv");
    const docs = await listerDocumentsAdministratifs(admin);
    expect(docs.compteurs.aValider).toBe(2);
    expect(docs.livrables.map((l) => l.id)).toContain("liv_por_devis");
    expect(docs.livrables.map((l) => l.id)).toContain("liv_crm_conv");
    expect(docs.livrables.map((l) => l.id)).not.toContain("liv_crm_doublons");

    const uniquementDeposes = await listerDocumentsAdministratifs(admin, StatutLivrable.DEPOSE);
    expect(uniquementDeposes.livrables.every((l) => l.statut === StatutLivrable.DEPOSE)).toBe(true);

    await rejeterLivrable(admin, "liv_por_devis", "Il manque le numéro de bon de commande signé.");
    expect((await repos.livrables.trouverParId("liv_por_devis"))!.statut).toBe(StatutLivrable.REJETE);
    await validerLivrable(admin, "liv_crm_conv");
    expect((await repos.livrables.trouverParId("liv_crm_conv"))!.statut).toBe(StatutLivrable.VALIDE);

    // Refus sur livrables techniques ou actions hors rôle
    await expect(validerLivrable(admin, "liv_crm_doublons")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(mettreAJourTache(admin, "tac_por_recherche", { avancement: 80 })).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(creerProgramme(admin, { nom: "Pirate" })).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("Chef de département : ne valide ni gates ni livrables, mais pilote tout le portefeuille", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    await expect(deciderPassage(chef, "dpp_sat_1", true, "")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(deciderChangement(chef, "dch_clo_fin", true, "")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(validerLivrable(chef, "liv_por_devis")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(validerLivrable(chef, "liv_crm_doublons")).rejects.toBeInstanceOf(AccesRefuseError);
  });
});

describe("service Chef de département (intégration suivi-projets)", () => {
  it("gère les programmes : création, édition, lien sécurisé, réordonnancement et suppression en détachant les projets", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    const prgId = await creerProgramme(chef, { nom: "Industrie 4.0", couleur: "#14b8a6", url: "wiki.interne/indus" });
    await modifierProgramme(chef, prgId, { nom: "Industrie 4.0 Plus", url: "https://intranet.gix/indus" });
    const prg = (await repos.programmes.trouverParId(prgId))!;
    expect(prg.nom).toBe("Industrie 4.0 Plus");
    expect(prg.url).toBe("https://intranet.gix/indus");

    await expect(modifierProgramme(chef, prgId, { url: "javascript:alert(1)" })).rejects.toBeInstanceOf(RegleMetierError);

    await reordonnerProgramme(chef, prgId, -1);
    const progsTries = await repos.programmes.lister(undefined, { trierPar: "ordre" });
    expect(progsTries.findIndex((p) => p.id === prgId)).toBeLessThan(progsTries.length - 1);

    const projId = await creerProjetRapide(chef, { nom: "Capteurs atelier", programmeId: prgId, budgetEuros: 50_000 });
    await supprimerProgramme(chef, prgId);
    expect(await repos.programmes.trouverParId(prgId)).toBeNull();
    expect((await repos.projets.trouverParId(projId))!.programmeId).toBeNull();
  });

  it("gère les projets rapides : création sans programme, réaffectation, réordonnancement, garde référence figée et suppression logique", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    const p1 = await creerProjetRapide(chef, {
      nom: "Projet autonome A",
      programmeId: null,
      budgetEuros: 20_000,
      dateDebut: "2027-01-10",
      dateFin: "2027-06-30",
    });
    const p2 = await creerProjetRapide(chef, { nom: "Projet autonome B", programmeId: null });
    await modifierProjetRapide(chef, p1, { programmeId: "prg_si", budgetEuros: 25_000, couleur: "#ef4444", url: "sharepoint.local/a" });
    expect((await repos.projets.trouverParId(p1))!).toMatchObject({
      programmeId: "prg_si",
      budgetTotal: 2_500_000,
      couleur: "#ef4444",
      url: "https://sharepoint.local/a",
    });

    await reordonnerProjet(chef, p1, -1);
    expect(await repos.audit.lister({ action: "projet.reordonner", entiteId: p1 })).toHaveLength(1);

    // Sur un projet à référence figée (prj_portail), les dates et le budget sont verrouillés
    await expect(modifierProjetRapide(chef, "prj_portail", { budgetEuros: 999_999 })).rejects.toThrow(/figée/);

    await supprimerProjetRapide(chef, p2);
    expect((await repos.projets.trouverParId(p2))!.supprimeLe).not.toBeNull();
  });

  it("gère les lots : création, renommage, réaffectation avec migration des tâches/temps, suppression en conservant les tâches", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    const lotId = await creerLotRapide(chef, "prj_outillage", "Déploiement pilote", "jira.gix/lot");
    await modifierLotRapide(chef, lotId, { nom: "Déploiement pilote V2" });
    const tacheId = await creerTacheRapide(chef, { projetId: "prj_outillage", lotId, titre: "Installer runner", budgetAlloueEuros: 1500 });
    await saisirTempsRapide(chef, { tacheId, date: "2026-12-01", heures: 4, commentaire: "Setup" });

    // Réaffectation vers prj_satisfaction (tâche + saisie suivent)
    await reaffecterLot(chef, lotId, "prj_satisfaction");
    expect((await repos.lots.trouverParId(lotId))!.projetId).toBe("prj_satisfaction");
    expect((await repos.taches.trouverParId(tacheId))!.projetId).toBe("prj_satisfaction");
    const [saisie] = await repos.saisiesTemps.lister({ tacheId });
    expect(saisie!.projetId).toBe("prj_satisfaction");

    // Suppression du lot : les tâches restent rattachées au projet sans lot (lotId = null)
    await supprimerLotRapide(chef, lotId);
    expect(await repos.lots.trouverParId(lotId)).toBeNull();
    const tApres = (await repos.taches.trouverParId(tacheId))!;
    expect(tApres.projetId).toBe("prj_satisfaction");
    expect(tApres.lotId).toBeNull();
  });

  it("gère tâches (jalons, sans lot, modal, Kanban drag, Timeline drag/resize), temps (45 €/h) et suppression", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    const jalonId = await creerTacheRapide(chef, {
      projetId: "prj_outillage",
      lotId: null,
      titre: "Jalon revue architecture",
      dateDebut: "2027-02-15",
      estJalon: true,
      budgetAlloueEuros: 0,
    });
    expect((await repos.taches.trouverParId(jalonId))!).toMatchObject({ estJalon: true, dateEcheance: "2027-02-15", lotId: null });

    const tId = await creerTacheRapide(chef, {
      projetId: "prj_outillage",
      lotId: null,
      titre: "Tâche timeline",
      dateDebut: "2027-02-01",
      dateEcheance: "2027-02-10",
      chargeEstimeeHeures: 20,
      budgetAlloueEuros: 1200,
    });
    await modifierTacheComplete(chef, tId, {
      titre: "Tâche timeline modifiée",
      dateDebut: "2027-02-02",
      dateEcheance: "2027-02-12",
      chargeEstimeeHeures: 24,
      budgetAlloueEuros: 1800,
      url: "https://docs.gix/t1",
      couleur: "#8b5cf6",
      lotId: "lot_out_1",
      estJalon: false,
      statut: StatutTache.EN_COURS,
    });
    await deplacerTacheKanban(chef, tId, StatutTache.TERMINEE);
    expect((await repos.taches.trouverParId(tId))!).toMatchObject({ statut: StatutTache.TERMINEE, avancement: 100 });

    await decalerTacheTimeline(chef, tId, "2027-02-05", "2027-02-20");
    expect((await repos.taches.trouverParId(tId))!).toMatchObject({ dateDebut: "2027-02-05", dateEcheance: "2027-02-20" });

    await saisirTempsRapide(chef, { tacheId: tId, date: "2027-02-06", heures: 10, commentaire: "Atelier" });
    const donnees = await obtenirDonneesDepartement(chef);
    const projOut = donnees.projets.find((p) => p.id === "prj_outillage")!;
    // 2h déjà présentes sur tac_out_comparatif (ou plus selon planning) + 10h ajoutées → estimation 45 €/h
    expect(projOut.budgetConsommeEstimeEuros).toBe(Math.round(projOut.heuresPassees * TAUX_HORAIRE_DEFAUT_EUROS));
    expect(projOut.budgetAlloueEuros).toBe(1800);

    const [saisieAjoutee] = await repos.saisiesTemps.lister({ tacheId: tId });
    await supprimerSaisieTemps(chef, saisieAjoutee!.id);
    expect(await repos.saisiesTemps.compter({ tacheId: tId })).toBe(0);

    await supprimerTacheRapide(chef, tId);
    expect(await repos.taches.trouverParId(tId)).toBeNull();
    expect(verifierChaineAudit(await repos.audit.listerChronologique()).integre).toBe(true);
  });

  it("exporte et importe au format JSON compatible suivi-projets.html (réservé au chef de département)", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await expect(exporterSuiviJson(lea)).rejects.toBeInstanceOf(AccesRefuseError);

    const chef = await sessionDe(repos, "usr_chef_dep");
    const exportInitial = await exporterSuiviJson(chef);
    expect(exportInitial.programs.length).toBe(2);
    expect(exportInitial.projects.length).toBe(5);
    expect(exportInitial.tasks.length).toBe(13);

    await expect(importerSuiviJson(lea, exportInitial)).rejects.toBeInstanceOf(AccesRefuseError);

    const resultat = await importerSuiviJson(chef, {
      programs: [{ id: "p_ext", name: "Programme importé", color: "#22c58b", url: "https://intranet.gix/p" }],
      projects: [
        {
          id: "proj_ext",
          name: "Projet importé X",
          color: "#f59e0b",
          budget: 18_000,
          start: "2027-01-01",
          end: "2027-04-30",
          programId: "p_ext",
        },
      ],
      phases: [{ id: "ph_ext", projectId: "proj_ext", name: "Lot importé 1" }],
      tasks: [
        {
          id: "t_ext",
          projectId: "proj_ext",
          title: "Tâche importée",
          status: "doing",
          start: "2027-01-10",
          end: "2027-02-10",
          estimate: 16,
          budget: 2400,
          phaseId: "ph_ext",
          milestone: false,
        },
      ],
      timeEntries: [{ id: "e_ext", taskId: "t_ext", date: "2027-01-15", hours: 3.5, note: "Import suivi-projets" }],
    });

    expect(resultat).toEqual({ programmes: 1, projets: 1, lots: 1, taches: 1, temps: 1 });
    const donneesApres = await obtenirDonneesDepartement(chef);
    expect(donneesApres.programmes.some((g) => g.nom === "Programme importé")).toBe(true);
    const projImporte = donneesApres.projets.find((p) => p.nom === "Projet importé X")!;
    expect(projImporte.budgetEuros).toBe(18_000);
    expect(projImporte.heuresPassees).toBe(3.5);
    expect(projImporte.budgetConsommeEstimeEuros).toBe(Math.round(3.5 * TAUX_HORAIRE_DEFAUT_EUROS));
    expect(verifierChaineAudit(await repos.audit.listerChronologique()).integre).toBe(true);
  });
});
