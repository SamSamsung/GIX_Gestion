import { beforeEach, describe, expect, it } from "vitest";
import { AccesRefuseError } from "@/server/access/session";
import { verifierChaineAudit } from "@/server/audit/integrite";
import type { Repositories } from "@/server/data/repositories";
import { RegleMetierError } from "@/server/services/erreurs";
import { ajouterLigneBudget, modifierLigneBudget, obtenirBudget, supprimerLigneBudget } from "@/server/services/projet/budget";
import { creerProjet, optionsCreation } from "@/server/services/projet/creation";
import {
  affecterRessource,
  changerSuiveurProjet,
  listerProjetsPourAssignationSuiveurs,
  modifierAffectation,
  retirerRessource,
} from "@/server/services/projet/equipe";
import { rejeterLivrable, validerLivrable } from "@/server/services/projet/livrables-projet";
import { obtenirMeteo, publierMeteo } from "@/server/services/projet/meteo";
import { creerRisque, creerAction, modifierRisque } from "@/server/services/projet/risques";
import { avancementPondere } from "@/server/services/projet/synthese";
import { soumettrePassage } from "@/server/services/projet/gouvernance";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

const base = { modeleId: "mod_standard", description: "", objectifs: "Objectifs suffisamment longs", beneficiaires: "Agents" };

describe("création de projet", () => {
  it("le chef de cellule crée uniquement dans sa cellule, depuis un modèle", async () => {
    const chefDev = await sessionDe(repos, "usr_chef_dev");
    const opts = await optionsCreation(chefDev);
    expect(opts.celluleImposee?.id).toBe("cel_dev");
    const id = await creerProjet(chefDev, {
      ...base,
      programmeId: opts.programmes[0]!.id,
      celluleId: "cel_data",
      suiveurId: null,
      nom: "Nouveau projet test",
    });
    const p = (await repos.projets.trouverParId(id))!;
    expect(p.celluleId).toBe("cel_dev");
    expect(p.suiveurId).toBe("usr_chef_dev");
    expect(p.porteurId).toBe("usr_chef_dev");
    expect(p.phase).toBe("INITIALISATION");
    expect((await repos.lots.lister({ projetId: id })).length).toBeGreaterThan(0);
    expect((await repos.livrables.lister({ projetId: id })).length).toBeGreaterThan(0);

    // Création hors programme avec désignation explicite du suiveur par le chef de cellule
    const id2 = await creerProjet(chefDev, { ...base, programmeId: null, celluleId: "cel_dev", suiveurId: "usr_suiv_dev", nom: "Projet hors prog" });
    expect((await repos.projets.trouverParId(id2))!.programmeId).toBeNull();
    expect((await repos.projets.trouverParId(id2))!.suiveurId).toBe("usr_suiv_dev");
  });

  it("un membre ou un suiveur crée dans sa cellule en devenant porteur, tandis que l'assistant refuse la création au porteur externe et au SA", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const optsLea = await optionsCreation(lea);
    expect(optsLea.peutChoisirSuiveur).toBe(false);
    expect(optsLea.celluleImposee?.id).toBe("cel_dev");
    const idLea = await creerProjet(lea, {
      ...base,
      programmeId: "prg_si",
      celluleId: "cel_data",
      suiveurId: "usr_mbr_dev1",
      nom: "Projet créé par Léa",
    });
    const pLea = (await repos.projets.trouverParId(idLea))!;
    expect(pLea.celluleId).toBe("cel_dev");
    expect(pLea.porteurId).toBe("usr_mbr_dev1");
    expect(pLea.suiveurId).toBe("usr_suiv_dev"); // Non auto-désignée suiveuse

    const julien = await sessionDe(repos, "usr_suiv_dev");
    const idJulien = await creerProjet(julien, {
      ...base,
      programmeId: "prg_si",
      celluleId: "cel_dev",
      suiveurId: null,
      nom: "Projet créé par Julien",
    });
    const pJulien = (await repos.projets.trouverParId(idJulien))!;
    expect(pJulien.porteurId).toBe("usr_suiv_dev");
    expect(pJulien.suiveurId).toBe("usr_suiv_dev");

    for (const uid of ["usr_porteur_op1", "usr_admin_srv"] as const) {
      const s = await sessionDe(repos, uid);
      await expect(optionsCreation(s), uid).rejects.toBeInstanceOf(AccesRefuseError);
      await expect(
        creerProjet(s, { ...base, programmeId: "prg_si", celluleId: "cel_dev", suiveurId: "usr_suiv_dev", nom: `Refusé ${uid}` }),
        uid,
      ).rejects.toBeInstanceOf(AccesRefuseError);
    }
  });

  it("le chef de département peut désigner un membre de la cellule choisie comme suiveur, mais pas d'une autre cellule", async () => {
    const chef = await sessionDe(repos, "usr_chef_dep");
    await expect(
      creerProjet(chef, { ...base, programmeId: "prg_si", celluleId: "cel_dev", suiveurId: "usr_mbr_data", nom: "Projet mal suivi" }),
    ).rejects.toBeInstanceOf(RegleMetierError);
    const id = await creerProjet(chef, { ...base, programmeId: "prg_si", celluleId: "cel_dev", suiveurId: "usr_mbr_dev1", porteurId: "usr_porteur_op1", nom: "Projet suivi par Léa" });
    const p = (await repos.projets.trouverParId(id))!;
    expect(p.suiveurId).toBe("usr_mbr_dev1");
    expect(p.porteurId).toBe("usr_porteur_op1");
  });
});

describe("météo", () => {
  const meteo = { globale: "VERT", delai: "VERT", cout: "VERT", perimetre: "VERT", risques: "VERT", faitsMarquants: "RAS cette semaine", pointsAttention: "" } as const;

  it("publie une fois par semaine, puis verrouille", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await publierMeteo(lea, "prj_portail", meteo);
    expect((await obtenirMeteo(lea, "prj_portail")).dejaPubliee).toBe(true);
    await expect(publierMeteo(lea, "prj_portail", meteo)).rejects.toThrow(/déjà publiée/);
  });

  it("refuse une globale verte avec un axe rouge, et une orange sans explication", async () => {
    const julien = await sessionDe(repos, "usr_suiv_dev");
    await expect(publierMeteo(julien, "prj_portail", { ...meteo, cout: "ROUGE" })).rejects.toBeInstanceOf(RegleMetierError);
    await expect(publierMeteo(julien, "prj_portail", { ...meteo, globale: "ORANGE" })).rejects.toBeInstanceOf(RegleMetierError);
  });

  it("un acteur cellule ne publie pas pour le projet d'une autre cellule", async () => {
    const julien = await sessionDe(repos, "usr_suiv_dev");
    await expect(publierMeteo(julien, "prj_crm", meteo)).rejects.toBeInstanceOf(AccesRefuseError);
  });
});

describe("budget, ressources, suiveurs, risques", () => {
  it("plafonne le budget prévu au budget de référence et réserve la modification au suiveur et au chef de cellule", async () => {
    const julien = await sessionDe(repos, "usr_suiv_dev");
    // Portail : 420 000 € de référence, déjà entièrement ventilés (Julien en est suiveur).
    expect((await obtenirBudget(julien, "prj_portail")).lignes.length).toBe(3);
    await expect(
      ajouterLigneBudget(julien, "prj_portail", { categorieId: "cat_externe", libelle: "Presta", prevu: 100, consomme: 0 }),
    ).rejects.toBeInstanceOf(RegleMetierError);
    await expect(
      ajouterLigneBudget(julien, "prj_outillage", { categorieId: "cat_interne", libelle: "Étude", prevu: 100_000, consomme: 0 }),
    ).rejects.toBeInstanceOf(AccesRefuseError);

    // Un membre de cellule peut consulter le budget de sa cellule, mais pas celui d'une autre cellule ni le modifier
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    expect((await obtenirBudget(lea, "prj_outillage")).budgetTotal).toBeNull();
    await expect(obtenirBudget(lea, "prj_crm")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(
      ajouterLigneBudget(lea, "prj_outillage", { categorieId: "cat_interne", libelle: "Étude", prevu: 1_000_000, consomme: 0 }),
    ).rejects.toBeInstanceOf(AccesRefuseError);
    const [lignePortail] = (await obtenirBudget(lea, "prj_portail")).lignes;
    await expect(
      modifierLigneBudget(lea, lignePortail!.id, { libelle: "Hack", prevu: 100, consomme: 0 }),
    ).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(supprimerLigneBudget(lea, lignePortail!.id)).rejects.toBeInstanceOf(AccesRefuseError);

    // Thomas (membre désigné suiveur sur prj_outillage) gère les lignes budgétaires d'Outillage mais pas de Portail
    const thomas = await sessionDe(repos, "usr_mbr_dev2");
    await ajouterLigneBudget(thomas, "prj_outillage", { categorieId: "cat_interne", libelle: "Étude", prevu: 1_000_000, consomme: 0 });
    const [ligneOutillage] = (await obtenirBudget(thomas, "prj_outillage")).lignes;
    await modifierLigneBudget(thomas, ligneOutillage!.id, { libelle: "Étude ajustée", prevu: 800_000, consomme: 0 });
    await supprimerLigneBudget(thomas, ligneOutillage!.id);
    await expect(
      ajouterLigneBudget(thomas, "prj_portail", { categorieId: "cat_interne", libelle: "Presta", prevu: 100, consomme: 0 }),
    ).rejects.toBeInstanceOf(AccesRefuseError);

    // Le chef de cellule gère le budget sur les projets de sa cellule, mais pas d'une autre cellule
    const chefDev = await sessionDe(repos, "usr_chef_dev");
    await ajouterLigneBudget(chefDev, "prj_outillage", { categorieId: "cat_interne", libelle: "Infra CI", prevu: 500_000, consomme: 0 });
    const [ligneChef] = (await obtenirBudget(chefDev, "prj_outillage")).lignes;
    await modifierLigneBudget(chefDev, ligneChef!.id, { libelle: "Infra CI v2", prevu: 600_000, consomme: 0 });
    await expect(
      ajouterLigneBudget(chefDev, "prj_crm", { categorieId: "cat_interne", libelle: "Presta", prevu: 100, consomme: 0 }),
    ).rejects.toBeInstanceOf(AccesRefuseError);

    const antoine = await sessionDe(repos, "usr_porteur_op1");
    await expect(obtenirBudget(antoine, "prj_portail")).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("refuse la modification des rôles/affectations d'équipe aux simples membres et réserve l'affectation aux suiveurs / chefs", async () => {
    const julien = await sessionDe(repos, "usr_suiv_dev");
    await expect(affecterRessource(julien, "prj_portail", { utilisateurId: "usr_chef_dep", fonction: "x", tauxAllocation: 10 })).rejects.toBeInstanceOf(RegleMetierError);
    await expect(affecterRessource(julien, "prj_portail", { utilisateurId: "usr_mbr_infra", fonction: "x", tauxAllocation: 10 })).rejects.toThrow(/cellule du projet/);
    await expect(affecterRessource(julien, "prj_portail", { utilisateurId: "usr_suiv_dev", fonction: "x", tauxAllocation: 10 })).rejects.toThrow(/suiveur/);
    await expect(affecterRessource(julien, "prj_portail", { utilisateurId: "usr_mbr_dev1", fonction: "x", tauxAllocation: 10 })).rejects.toThrow(/déjà affecté/);

    // Un simple membre de cellule (Léa) ne peut ni affecter, ni modifier une fonction/allocation, ni retirer un membre
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const affPortail = (await repos.affectations.lister({ projetId: "prj_portail" }))[0]!;
    await expect(affecterRessource(lea, "prj_outillage", { utilisateurId: "usr_mbr_dev1", fonction: "Relecture", tauxAllocation: 10 })).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(modifierAffectation(lea, affPortail.id, { fonction: "Autre rôle", tauxAllocation: 20 })).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(retirerRessource(lea, affPortail.id)).rejects.toBeInstanceOf(AccesRefuseError);

    // Thomas (membre Dév. désigné suiveur sur prj_outillage) gère l'équipe de prj_outillage mais pas celle de prj_portail
    const thomas = await sessionDe(repos, "usr_mbr_dev2");
    await expect(affecterRessource(thomas, "prj_portail", { utilisateurId: "usr_mbr_dev2", fonction: "Renfort", tauxAllocation: 10 })).rejects.toBeInstanceOf(AccesRefuseError);
    await affecterRessource(thomas, "prj_outillage", { utilisateurId: "usr_mbr_dev1", fonction: "Relecture", tauxAllocation: 10 });
    expect((await repos.affectations.lister({ projetId: "prj_outillage", utilisateurId: "usr_mbr_dev1" })).length).toBe(1);

    // Le chef de cellule gère aussi les affectations sur les projets de sa cellule
    const chefDev = await sessionDe(repos, "usr_chef_dev");
    await modifierAffectation(chefDev, affPortail.id, { fonction: "Référente", tauxAllocation: 50 });
    expect((await repos.affectations.trouverParId(affPortail.id))?.fonction).toBe("Référente");
  });

  it("le chef de cellule assigne les suiveurs dans sa cellule uniquement, et transfère les droits de suivi", async () => {
    const chefDev = await sessionDe(repos, "usr_chef_dev");
    const thomas = await sessionDe(repos, "usr_mbr_dev2");
    const listeChefDev = await listerProjetsPourAssignationSuiveurs(chefDev);
    expect(listeChefDev.map((p) => p.id).sort()).toEqual(["prj_outillage", "prj_portail"]);

    await expect(changerSuiveurProjet(thomas, "prj_outillage", "usr_mbr_dev1")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(changerSuiveurProjet(chefDev, "prj_cloud", "usr_mbr_infra")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(changerSuiveurProjet(chefDev, "prj_outillage", "usr_mbr_infra")).rejects.toThrow(/cellule du projet/);
    await expect(changerSuiveurProjet(chefDev, "prj_outillage", "usr_chef_dep")).rejects.toBeInstanceOf(RegleMetierError);

    await changerSuiveurProjet(chefDev, "prj_outillage", "usr_mbr_dev1");
    expect((await repos.projets.trouverParId("prj_outillage"))!.suiveurId).toBe("usr_mbr_dev1");
    expect(await repos.audit.lister({ action: "projet.changerSuiveur", entiteId: "prj_outillage" })).toHaveLength(1);
    expect(await repos.notifications.compter({ destinataireId: "usr_mbr_dev1" })).toBe(1);
    expect(await repos.notifications.compter({ destinataireId: "usr_mbr_dev2" })).toBe(1);

    // Léa obtient les droits de validation de suiveur sur prj_outillage et Thomas les perd
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const thomasApres = await sessionDe(repos, "usr_mbr_dev2");
    const dpp = await soumettrePassage(thomasApres, "prj_satisfaction", "test").catch(() => null);
    expect(dpp).toBeNull();
    await repos.livrables.modifier("liv_out_cadrage", { statut: "DEPOSE" });
    await repos.versionsLivrable.creer({
      livrableId: "liv_out_cadrage", numero: 1, nomFichier: "cadrage.pdf", tailleOctets: 1200,
      cleStockage: "mem://cadrage", commentaire: "", deposeParId: "usr_chef_dev", deposeLe: "2026-12-01T10:00:00.000Z",
    });
    await expect(validerLivrable(thomasApres, "liv_out_cadrage")).rejects.toBeInstanceOf(AccesRefuseError);
    await validerLivrable(lea, "liv_out_cadrage");
    expect((await repos.livrables.trouverParId("liv_out_cadrage"))!.statut).toBe("VALIDE");
  });

  it("un risque ne se clôt pas tant qu'une action est ouverte", async () => {
    const julien = await sessionDe(repos, "usr_suiv_dev");
    const d = { titre: "Risque test", description: "", probabilite: 3, impact: 3, proprietaireId: "usr_suiv_dev" } as const;
    await creerRisque(julien, "prj_portail", d);
    const r = (await repos.risques.lister({ projetId: "prj_portail", titre: "Risque test" }))[0]!;
    await creerAction(julien, "prj_portail", { risqueId: r.id, titre: "Action test", responsableId: "usr_mbr_dev1", echeance: "2030-01-01" });
    await expect(modifierRisque(julien, r.id, { ...d, statut: "CLOS" })).rejects.toBeInstanceOf(RegleMetierError);
  });
});

describe("validation des livrables (technique vs administratif)", () => {
  it("le suiveur valide un livrable technique déposé sur son projet suivi et refuse un motif court", async () => {
    const karim = await sessionDe(repos, "usr_suiv_data");
    await expect(rejeterLivrable(karim, "liv_crm_doublons", "non")).rejects.toBeInstanceOf(RegleMetierError);
    await validerLivrable(karim, "liv_crm_doublons");
    expect((await repos.livrables.trouverParId("liv_crm_doublons"))!.statut).toBe("VALIDE");
    expect(verifierChaineAudit(await repos.audit.listerChronologique()).integre).toBe(true);
  });

  it("le suiveur ne valide ni les documents d'un autre projet ni les documents administratifs", async () => {
    const julien = await sessionDe(repos, "usr_suiv_dev");
    await expect(validerLivrable(julien, "liv_crm_doublons")).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(validerLivrable(julien, "liv_por_devis")).rejects.toThrow(/service administratif/);
  });

  it("le service administratif valide les documents administratifs sur tous les projets mais pas les livrables techniques", async () => {
    const admin = await sessionDe(repos, "usr_admin_srv");
    await validerLivrable(admin, "liv_por_devis");
    expect((await repos.livrables.trouverParId("liv_por_devis"))!.statut).toBe("VALIDE");
    await expect(validerLivrable(admin, "liv_crm_doublons")).rejects.toBeInstanceOf(AccesRefuseError);
  });
});

it("avancement pondéré par la charge", () => {
  expect(avancementPondere([{ avancement: 100, chargeEstimeeHeures: 30 }, { avancement: 0, chargeEstimeeHeures: 10 }])).toBe(75);
  expect(avancementPondere([])).toBe(0);
});
