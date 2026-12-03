import { beforeEach, describe, expect, it } from "vitest";
import { AccesRefuseError } from "@/server/access/session";
import { verifierChaineAudit } from "@/server/audit/integrite";
import type { Repositories } from "@/server/data/repositories";
import { RegleMetierError } from "@/server/services/erreurs";
import { ajouterLigneBudget, obtenirBudget } from "@/server/services/projet/budget";
import { creerProjet, optionsCreation } from "@/server/services/projet/creation";
import { affecterRessource } from "@/server/services/projet/equipe";
import { rejeterLivrable, validerLivrable } from "@/server/services/projet/livrables-projet";
import { obtenirMeteo, publierMeteo } from "@/server/services/projet/meteo";
import { creerRisque, creerAction, modifierRisque } from "@/server/services/projet/risques";
import { avancementPondere } from "@/server/services/projet/synthese";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

const base = { modeleId: "mod_standard", description: "", objectifs: "Objectifs suffisamment longs", beneficiaires: "Agents" };

describe("création de projet", () => {
  it("le porteur crée uniquement dans sa cellule, depuis un modèle", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    const opts = await optionsCreation(julien);
    expect(opts.celluleImposee?.id).toBe("cel_dev");
    const id = await creerProjet(julien, { ...base, programmeId: opts.programmes[0]!.id, celluleId: "cel_data", porteurId: "usr_port_data", nom: "Nouveau projet test" });
    const p = (await repos.projets.trouverParId(id))!;
    expect(p.celluleId).toBe("cel_dev");
    expect(p.porteurId).toBe("usr_port_dev");
    expect(p.phase).toBe("INITIALISATION");
    expect((await repos.lots.lister({ projetId: id })).length).toBeGreaterThan(0);
    expect((await repos.livrables.lister({ projetId: id })).length).toBeGreaterThan(0);
  });

  it("refuse la création à un membre de cellule", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await expect(optionsCreation(lea)).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("le directeur doit choisir un porteur de la cellule", async () => {
    const dir = await sessionDe(repos, "usr_dir_si");
    await expect(
      creerProjet(dir, { ...base, programmeId: "prg_si", celluleId: "cel_dev", porteurId: "usr_port_data", nom: "Projet mal porté" }),
    ).rejects.toBeInstanceOf(RegleMetierError);
  });
});

describe("météo", () => {
  const meteo = { globale: "VERT", delai: "VERT", cout: "VERT", perimetre: "VERT", risques: "VERT", faitsMarquants: "RAS cette semaine", pointsAttention: "" } as const;

  it("publie une fois par semaine, puis verrouille", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    await publierMeteo(julien, "prj_portail", meteo);
    expect((await obtenirMeteo(julien, "prj_portail")).dejaPubliee).toBe(true);
    await expect(publierMeteo(julien, "prj_portail", meteo)).rejects.toThrow(/déjà publiée/);
  });

  it("refuse une globale verte avec un axe rouge, et une orange sans explication", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    await expect(publierMeteo(julien, "prj_portail", { ...meteo, cout: "ROUGE" })).rejects.toBeInstanceOf(RegleMetierError);
    await expect(publierMeteo(julien, "prj_portail", { ...meteo, globale: "ORANGE" })).rejects.toBeInstanceOf(RegleMetierError);
  });

  it("un porteur ne publie pas pour le projet d'une autre cellule", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    await expect(publierMeteo(julien, "prj_crm", meteo)).rejects.toBeInstanceOf(AccesRefuseError);
  });
});

describe("budget, ressources, risques", () => {
  it("plafonne le budget prévu au budget de référence", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    // Portail : 420 000 € de référence, déjà entièrement ventilés.
    expect((await obtenirBudget(julien, "prj_portail")).lignes.length).toBe(3);
    await expect(
      ajouterLigneBudget(julien, "prj_portail", { categorieId: "cat_externe", libelle: "Presta", prevu: 100, consomme: 0 }),
    ).rejects.toBeInstanceOf(RegleMetierError);
    // Outillage : pas encore de référence, pas de plafond.
    await ajouterLigneBudget(julien, "prj_outillage", { categorieId: "cat_interne", libelle: "Étude", prevu: 1_000_000, consomme: 0 });
  });

  it("n'affecte que des membres de cellule, sans doublon", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    await expect(affecterRessource(julien, "prj_portail", { utilisateurId: "usr_dir_si", fonction: "x", tauxAllocation: 10 })).rejects.toBeInstanceOf(RegleMetierError);
    await expect(affecterRessource(julien, "prj_portail", { utilisateurId: "usr_mbr_dev1", fonction: "x", tauxAllocation: 10 })).rejects.toThrow(/déjà affecté/);
  });

  it("un risque ne se clôt pas tant qu'une action est ouverte", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    const d = { titre: "Risque test", description: "", probabilite: 3, impact: 3, proprietaireId: "usr_port_dev" } as const;
    await creerRisque(julien, "prj_portail", d);
    const r = (await repos.risques.lister({ projetId: "prj_portail", titre: "Risque test" }))[0]!;
    await creerAction(julien, "prj_portail", { risqueId: r.id, titre: "Action test", responsableId: "usr_mbr_dev1", echeance: "2030-01-01" });
    await expect(modifierRisque(julien, r.id, { ...d, statut: "CLOS" })).rejects.toBeInstanceOf(RegleMetierError);
  });
});

describe("validation des livrables", () => {
  it("valide un livrable déposé et refuse un motif de rejet trop court", async () => {
    const karim = await sessionDe(repos, "usr_port_data");
    await expect(rejeterLivrable(karim, "liv_crm_doublons", "non")).rejects.toBeInstanceOf(RegleMetierError);
    await validerLivrable(karim, "liv_crm_doublons");
    expect((await repos.livrables.trouverParId("liv_crm_doublons"))!.statut).toBe("VALIDE");
    expect(verifierChaineAudit(await repos.audit.listerChronologique()).integre).toBe(true);
  });

  it("un porteur ne valide pas hors de son périmètre", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    await expect(validerLivrable(julien, "liv_crm_doublons")).rejects.toBeInstanceOf(AccesRefuseError);
  });
});

it("avancement pondéré par la charge", () => {
  expect(avancementPondere([{ avancement: 100, chargeEstimeeHeures: 30 }, { avancement: 0, chargeEstimeeHeures: 10 }])).toBe(75);
  expect(avancementPondere([])).toBe(0);
});
