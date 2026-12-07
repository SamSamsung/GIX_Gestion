import { beforeEach, describe, expect, it } from "vitest";
import { evaluerGate, messageBloquant } from "@/domain";
import { AccesRefuseError } from "@/server/access/session";
import { verifierChaineAudit } from "@/server/audit/integrite";
import type { Repositories } from "@/server/data/repositories";
import { RegleMetierError } from "@/server/services/erreurs";
import { consulterJournal } from "@/server/services/journal";
import {
  cocherChecklist,
  deciderChangement,
  deciderPassage,
  evaluerGateProjet,
  listerDecisionsEnAttente,
  modifierFiche,
  soumettreChangement,
  soumettrePassage,
} from "@/server/services/projet/gouvernance";
import { executerRelancesMeteo } from "@/server/services/relances";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

describe("moteur de gate (pur)", () => {
  it("liste les manques et formule le message bloquant", () => {
    const criteres = evaluerGate(
      { champsObligatoires: ["perimetre"], checklist: [{ id: "x", libelle: "Sponsor identifié", aide: "" }], typesLivrablesRequis: ["t"], risquesIdentifies: true },
      {
        projet: { phase: "CADRAGE", checklist: {}, objectifs: "", perimetre: "", horsPerimetre: "", beneficiaires: "", hypothesesContraintes: "", dateDebut: null, dateFin: null, budgetTotal: null },
        livrables: [{ typeLivrableId: "t", statut: "DEPOSE" }],
        libellesTypes: new Map([["t", "Note de cadrage"]]),
        nbLots: 0, nbJalonsCles: 0, totalPrevuBudget: 0, nbRisques: 0, nbRessourcesActives: 0, nbActionsOuvertes: 0, nbTachesNonTerminees: 0,
      },
    );
    expect(criteres.every((c) => !c.satisfait)).toBe(true);
    expect(messageBloquant("CADRAGE", criteres)).toBe(
      "Pour passer en Planification, il manque : le périmètre ; « Sponsor identifié » (checklist) ; le livrable « Note de cadrage » validé ; au moins un risque identifié.",
    );
  });
});

/** Complète le cadrage de prj_outillage (porteur Thomas, directeur Philippe). */
async function completerCadrage() {
  const thomas = await sessionDe(repos, "usr_mbr_dev2");
  const p = (await repos.projets.trouverParId("prj_outillage"))!;
  await modifierFiche(thomas, "prj_outillage", {
    nom: p.nom, description: p.description, objectifs: p.objectifs || "Objectifs détaillés", beneficiaires: p.beneficiaires || "Équipes",
    perimetre: "Chaîne CI/CD des 12 applications", horsPerimetre: "Applications mobiles", hypothesesContraintes: "Budget annuel",
    dateDebut: "2027-01-04", dateFin: "2027-09-30", budgetTotal: 12_000_000,
  });
  const ev = await evaluerGateProjet((await repos.projets.trouverParId("prj_outillage"))!);
  for (const i of ev.checklist) await cocherChecklist(thomas, "prj_outillage", i.id, true);
  for (const l of await repos.livrables.lister({ projetId: "prj_outillage", requisPourPhase: "CADRAGE" })) await repos.livrables.modifier(l.id, { statut: "VALIDE" });
  if (!(await repos.risques.compter({ projetId: "prj_outillage" }))) {
    await repos.risques.creer({ projetId: "prj_outillage", titre: "Adhésion des équipes", description: "", probabilite: 2, impact: 3, criticite: 6, proprietaireId: "usr_mbr_dev2", statut: "OUVERT" });
  }
  return thomas;
}

describe("passage de phase", () => {
  it("bloque la soumission avec un message explicite", async () => {
    const thomas = await sessionDe(repos, "usr_mbr_dev2");
    await expect(soumettrePassage(thomas, "prj_outillage", "")).rejects.toThrow(/Pour passer en Planification, il manque : /);
  });

  it("soumission par un membre porteur → validation par le directeur → référence figée", async () => {
    const thomas = await completerCadrage();
    // Julien (affecté sur prj_outillage mais pas porteur) ne peut ni modifier la fiche ni soumettre le gate.
    const julien = await sessionDe(repos, "usr_port_dev");
    const pAvant = (await repos.projets.trouverParId("prj_outillage"))!;
    await expect(modifierFiche(julien, "prj_outillage", { ...pAvant, nom: "Piraté" })).rejects.toBeInstanceOf(AccesRefuseError);
    await expect(soumettrePassage(julien, "prj_outillage", "")).rejects.toBeInstanceOf(AccesRefuseError);

    const id = await soumettrePassage(thomas, "prj_outillage", "Prêt");
    await expect(soumettrePassage(thomas, "prj_outillage", "")).rejects.toThrow(/déjà en attente/);
    await expect(cocherChecklist(thomas, "prj_outillage", "cad-parties", false)).rejects.toBeInstanceOf(RegleMetierError);

    // Le porteur ne peut pas décider son propre gate.
    await expect(deciderPassage(thomas, id, true, "")).rejects.toBeInstanceOf(AccesRefuseError);

    const dir = await sessionDe(repos, "usr_dir");
    expect((await listerDecisionsEnAttente(dir)).passages.map((d) => d.id)).toContain(id);
    await expect(deciderPassage(dir, id, false, "non")).rejects.toThrow(/Expliquez le refus/);
    await deciderPassage(dir, id, true, "OK");
    const p = (await repos.projets.trouverParId("prj_outillage"))!;
    expect(p.phase).toBe("PLANIFICATION");
    expect(p.reference).toEqual({ perimetre: "Chaîne CI/CD des 12 applications", budgetTotal: 12_000_000, dateDebut: "2027-01-04", dateFin: "2027-09-30" });

    // La référence figée verrouille la fiche.
    await expect(modifierFiche(thomas, "prj_outillage", { ...p, budgetTotal: 20_000_000 })).rejects.toThrow(/référence est figée/);
    expect(verifierChaineAudit(await repos.audit.listerChronologique()).integre).toBe(true);
  });

  it("refuse une approbation si les conditions ne sont plus réunies", async () => {
    const thomas = await completerCadrage();
    const id = await soumettrePassage(thomas, "prj_outillage", "");
    for (const l of await repos.livrables.lister({ projetId: "prj_outillage", requisPourPhase: "CADRAGE" })) await repos.livrables.modifier(l.id, { statut: "REJETE" });
    await expect(deciderPassage(await sessionDe(repos, "usr_dir"), id, true, "")).rejects.toThrow(/ne sont plus réunies/);
  });
});

describe("demandes de changement", () => {
  it("applique un changement de budget approuvé", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    const id = await soumettreChangement(julien, "prj_portail", { titre: "Extension SSO", justification: "Ajout des partenaires externes au SSO", impacts: "+2 mois, +30 k€", valeur: { type: "BUDGET", budgetTotal: 45_000_000 } });
    await deciderChangement(await sessionDe(repos, "usr_dir"), id, true, "");
    const p = (await repos.projets.trouverParId("prj_portail"))!;
    expect(p.reference!.budgetTotal).toBe(45_000_000);
    expect(p.budgetTotal).toBe(45_000_000);
  });

  it("refuse un changement avant référence figée", async () => {
    const thomas = await sessionDe(repos, "usr_mbr_dev2");
    await expect(
      soumettreChangement(thomas, "prj_outillage", { titre: "Changement", justification: "Justification longue", impacts: "Impacts divers", valeur: { type: "PERIMETRE", perimetre: "Nouveau périmètre" } }),
    ).rejects.toThrow(/référence n'est pas encore figée/);
  });

  it("décale un jalon clé par changement de date", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    const jalon = await repos.jalons.creer({ projetId: "prj_portail", nom: "Go-live", datePrevue: "2027-03-01", dateReelle: null, estCle: true });
    const id = await soumettreChangement(julien, "prj_portail", { titre: "Report go-live", justification: "Retard du fournisseur API RH", impacts: "+1 mois", valeur: { type: "DATE_CLE", cible: "JALON", jalonId: jalon.id, date: "2027-04-01" } });
    await deciderChangement(await sessionDe(repos, "usr_dir"), id, true, "");
    expect((await repos.jalons.trouverParId(jalon.id))!.datePrevue).toBe("2027-04-01");
  });
});

describe("relances météo", () => {
  it("alerte porteur et directeur une seule fois par semaine", async () => {
    const vendrediSoir = new Date("2026-12-04T19:00:00+01:00");
    const n1 = await executerRelancesMeteo(vendrediSoir);
    expect(n1).toBeGreaterThan(0);
    expect(await executerRelancesMeteo(vendrediSoir)).toBe(0);
    expect(await repos.notifications.compter({ destinataireId: "usr_dir", type: "ALERTE_METEO_EN_RETARD" })).toBeGreaterThan(0);
  });
});

describe("journal d'audit", () => {
  it("restreint la consultation au périmètre", async () => {
    await completerCadrage();
    const karim = await sessionDe(repos, "usr_port_data");
    await expect(consulterJournal(karim, { projetId: "prj_outillage" })).rejects.toBeInstanceOf(AccesRefuseError);
    const j = await consulterJournal(karim, {});
    expect(j.lignes.every((l) => l.projet === null || ["prj_crm", "prj_satisfaction"].includes(l.projet.id))).toBe(true);
    const thomas = await sessionDe(repos, "usr_mbr_dev2");
    const jThomas = await consulterJournal(thomas, {});
    expect(jThomas.lignes.every((l) => l.projet?.id === "prj_outillage")).toBe(true);
    expect(jThomas.total).toBeGreaterThan(0);
    const dir = await consulterJournal(await sessionDe(repos, "usr_dir"), {});
    expect(dir.total).toBeGreaterThan(j.total);
    expect(dir.integrite.integre).toBe(true);
  });
});
