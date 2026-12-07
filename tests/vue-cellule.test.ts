import { beforeEach, describe, expect, it } from "vitest";
import { ajouterJours, aujourdhuiISO, semaineISO } from "@/lib/dates";
import { AccesRefuseError } from "@/server/access/session";
import { verifierChaineAudit } from "@/server/audit/integrite";
import type { Repositories } from "@/server/data/repositories";
import { signalerBlocage } from "@/server/services/blocages";
import { RegleMetierError } from "@/server/services/erreurs";
import { deposerLivrable, listerMesLivrables } from "@/server/services/livrables";
import { listerMesTaches, mettreAJourTache, obtenirTache } from "@/server/services/taches";
import { enregistrerFeuilleDeTemps, obtenirFeuilleDeTemps } from "@/server/services/temps";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

describe("mes tâches", () => {
  it("ne liste que les tâches assignées dans le périmètre", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const { taches } = await listerMesTaches(lea);
    expect(taches.length).toBe(6);
    expect(taches.every((t) => t.projet.id === "prj_portail")).toBe(true);
  });

  it("un porteur de projet affecté comme membre sur un autre projet voit et met à jour sa tâche et saisit son temps", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    const { taches } = await listerMesTaches(julien);
    expect(taches.map((t) => t.id)).toEqual(["tac_out_comparatif"]);
    await mettreAJourTache(julien, "tac_out_comparatif", { avancement: 65 });
    expect((await repos.taches.trouverParId("tac_out_comparatif"))!.avancement).toBe(65);
    const J = aujourdhuiISO();
    const sem = semaineISO(J);
    await enregistrerFeuilleDeTemps(julien, sem, [{ tacheId: "tac_out_comparatif", date: J, heures: 3 }]);
    expect((await obtenirFeuilleDeTemps(julien, sem)).lignes.find((l) => l.tacheId === "tac_out_comparatif")!.heures[J]).toBe(3);
  });

  it("refuse la lecture d'une tâche d'un projet hors périmètre", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await expect(obtenirTache(lea, "tac_crm_doublons")).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("un membre lit la tâche d'un collègue du même projet, sans pouvoir la modifier", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const t = await obtenirTache(lea, "tac_por_api_rh");
    expect(t.modifiable).toBe(false);
    await expect(mettreAJourTache(lea, "tac_por_api_rh", { avancement: 90 })).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("met à jour et audite (avant/après)", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await mettreAJourTache(lea, "tac_por_recherche", { avancement: 80 });
    expect((await repos.taches.trouverParId("tac_por_recherche"))!.avancement).toBe(80);
    const [evt] = await repos.audit.lister({ entiteId: "tac_por_recherche" });
    expect(evt).toMatchObject({ action: "tache.mettreAJour", acteurId: "usr_mbr_dev1", avant: { avancement: 60 }, apres: { avancement: 80 } });
  });

  it("projet suspendu : lecture seule", async () => {
    await repos.projets.modifier("prj_portail", { statut: "SUSPENDU" });
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await expect(mettreAJourTache(lea, "tac_por_recherche", { avancement: 80 })).rejects.toThrow(/suspendu/);
  });
});

describe("blocage", () => {
  it("bloque la tâche, notifie le porteur, audite", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await signalerBlocage(lea, "tac_por_recherche", "Le serveur d'annuaire de test est indisponible depuis lundi.");
    expect((await repos.taches.trouverParId("tac_por_recherche"))!.statut).toBe("BLOQUEE");
    expect(await repos.notifications.compter({ destinataireId: "usr_port_dev", type: "BLOCAGE_SIGNALE" })).toBe(1);
    expect(await repos.audit.lister({ action: "blocage.signaler" })).toHaveLength(1);
  });

  it("exige une description suffisante et refuse un second blocage", async () => {
    const julien = await sessionDe(repos, "usr_port_dev");
    await expect(signalerBlocage(julien, "tac_out_comparatif", "court")).rejects.toBeInstanceOf(RegleMetierError);
    const thomas = await sessionDe(repos, "usr_mbr_dev2");
    await expect(
      signalerBlocage(thomas, "tac_por_api_rh", "Toujours bloqué par les accès à l'API RH."),
    ).rejects.toThrow(/déjà ouvert/);
  });
});

describe("temps passé", () => {
  const J = aujourdhuiISO();
  const semaine = semaineISO(J);

  it("enregistre, modifie et supprime selon les valeurs soumises", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await enregistrerFeuilleDeTemps(lea, semaine, [
      { tacheId: "tac_por_actus", date: J, heures: 1.5 },
      { tacheId: "tac_por_recherche", date: J, heures: 0 },
    ]);
    const f = await obtenirFeuilleDeTemps(lea, semaine);
    expect(f.lignes.find((l) => l.tacheId === "tac_por_actus")!.heures[J]).toBe(1.5);
    expect(f.lignes.find((l) => l.tacheId === "tac_por_recherche")!.heures[J]).toBeUndefined();
  });

  it("refuse le futur, le dépassement de 24 h et les tâches des autres", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const demain = ajouterJours(J, 1);
    if (semaineISO(demain) === semaine) {
      await expect(enregistrerFeuilleDeTemps(lea, semaine, [{ tacheId: "tac_por_actus", date: demain, heures: 2 }])).rejects.toThrow(/modifiable/);
    }
    await expect(
      enregistrerFeuilleDeTemps(lea, semaine, [
        { tacheId: "tac_por_actus", date: J, heures: 20 },
        { tacheId: "tac_por_charge", date: J, heures: 6 },
      ]),
    ).rejects.toThrow(/maximum/);
    await expect(enregistrerFeuilleDeTemps(lea, semaine, [{ tacheId: "tac_por_api_rh", date: J, heures: 1 }])).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("tout ou rien : une valeur invalide n'enregistre rien", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const avant = await repos.saisiesTemps.compter({ utilisateurId: "usr_mbr_dev1" });
    await expect(
      enregistrerFeuilleDeTemps(lea, semaine, [
        { tacheId: "tac_por_actus", date: J, heures: 2 },
        { tacheId: "tac_por_charge", date: J, heures: 1.1 },
      ]),
    ).rejects.toBeInstanceOf(RegleMetierError);
    expect(await repos.saisiesTemps.compter({ utilisateurId: "usr_mbr_dev1" })).toBe(avant);
  });
});

describe("livrables", () => {
  it("liste mes livrables et redépose un livrable rejeté en version 2", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const mes = await listerMesLivrables(lea);
    expect(mes.map((l) => l.id).sort()).toEqual(["liv_por_archi_sso", "liv_por_spec"]);
    await deposerLivrable(lea, "liv_por_archi_sso", { nom: "archi-v2.docx", taille: 1000 }, "Section 3 complétée");
    const l = (await repos.livrables.trouverParId("liv_por_archi_sso"))!;
    expect(l.statut).toBe("DEPOSE");
    expect(l.motifRejet).toBeNull();
    const versions = await repos.versionsLivrable.lister({ livrableId: "liv_por_archi_sso" });
    expect(versions.map((v) => v.numero).sort()).toEqual([1, 2]);
    expect(await repos.notifications.compter({ destinataireId: "usr_port_dev", type: "LIVRABLE_A_VALIDER" })).toBe(1);
  });

  it("refuse le dépôt sur un livrable d'un autre, ou validé", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    await expect(deposerLivrable(lea, "liv_crm_doublons", { nom: "x.pdf", taille: 10 }, "")).rejects.toBeInstanceOf(AccesRefuseError);
    const julien = await sessionDe(repos, "usr_port_dev");
    await expect(deposerLivrable(julien, "liv_por_cadrage", { nom: "x.pdf", taille: 10 }, "")).rejects.toThrow(/validé/);
  });
});

it("le journal d'audit reste intègre après une série d'actions", async () => {
  const lea = await sessionDe(repos, "usr_mbr_dev1");
  await mettreAJourTache(lea, "tac_por_recherche", { avancement: 70 });
  await signalerBlocage(lea, "tac_por_sso", "Le fournisseur d'identité de test ne répond plus.");
  await deposerLivrable(lea, "liv_por_spec", { nom: "spec.pdf", taille: 2048 }, "");
  const journal = await repos.audit.listerChronologique();
  expect(journal.length).toBe(4);
  expect(verifierChaineAudit(journal).integre).toBe(true);
});
