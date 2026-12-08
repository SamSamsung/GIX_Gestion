import { describe, expect, it } from "vitest";
import { MATRICE_DROITS, PERMISSIONS, ROLES, Role, autoriser, type ContexteUtilisateur } from "@/domain";

const ctx = (p: Partial<ContexteUtilisateur> & Pick<ContexteUtilisateur, "role">): ContexteUtilisateur => ({
  id: "u1",
  celluleId: null,
  projetsAffectes: new Set(),
  projetsSuivis: new Set(),
  projetsPortes: new Set(),
  ...p,
});

describe("matrice des droits", () => {
  it("contient exactement 6 rôles applicatifs", () => {
    expect(ROLES).toEqual([
      Role.PORTEUR_PROJET,
      Role.MEMBRE_CELLULE,
      Role.SUIVEUR_PROJET,
      Role.CHEF_CELLULE,
      Role.SERVICE_ADMINISTRATIF,
      Role.CHEF_DEPARTEMENT,
    ]);
  });

  it("le porteur de projet (opérateur) a une vue en lecture seule sur ses projets demandés", () => {
    const op = ctx({ role: Role.PORTEUR_PROJET, projetsPortes: new Set(["p1"]) });
    for (const perm of ["projet.lire", "tache.lire", "planning.lire", "livrable.lire", "meteo.lire", "risque.lire", "blocage.lire"] as const) {
      expect(autoriser(op, perm, { projetId: "p1", proprietaireIds: ["u1"] }).autorise, perm).toBe(true);
    }
    expect(autoriser(op, "stb.creer", {}).autorise).toBe(true);
    expect(autoriser(op, "essai.repondreSubjectif", { projetId: "p2" }).autorise).toBe(true);
    expect(autoriser(op, "projet.lire", { projetId: "p2" }).autorise).toBe(false);
    for (const perm of [
      "budget.lire",
      "projet.modifier",
      "tache.mettreAJour",
      "temps.saisir",
      "livrable.deposer",
      "gate.soumettre",
      "gate.valider",
      "arbitrage.decider",
      "marche.editerCCTP",
      "marche.gererSA",
      "essai.gerer",
      "ficheDescriptive.telecharger",
    ] as const) {
      expect(autoriser(op, perm, { projetId: "p1", proprietaireIds: ["u1"] }).autorise, perm).toBe(false);
    }
  });

  it("le membre de cellule dispose des droits étendus et de création projet/STB dans sa cellule, sans gestion des rôles d'équipe ni modification du budget", () => {
    const m = ctx({ role: Role.MEMBRE_CELLULE, celluleId: "c1" });
    for (const perm of [
      "projet.lire",
      "projet.creer",
      "projet.modifier",
      "tache.lire",
      "tache.creer",
      "tache.affecter",
      "tache.mettreAJour",
      "temps.saisir",
      "blocage.signaler",
      "blocage.resoudre",
      "livrable.deposer",
      "planning.modifier",
      "ressource.lire",
      "budget.lire",
      "risque.gerer",
      "meteo.publier",
      "gate.soumettre",
      "changement.soumettre",
      "stb.creer",
      "marche.editerCCTP",
      "essai.gerer",
      "ficheDescriptive.telecharger",
    ] as const) {
      expect(autoriser(m, perm, { projetId: "p1", celluleId: "c1", proprietaireIds: ["u2"] }).autorise, perm).toBe(true);
      expect(autoriser(m, perm, { projetId: "p2", celluleId: "c2" }).autorise, `c2:${perm}`).toBe(false);
    }
    for (const perm of [
      "ressource.affecter",
      "budget.modifier",
      "gate.valider",
      "changement.approuver",
      "livrable.valider",
      "livrable.validerAdmin",
      "marche.gererSA",
      "essai.repondreSubjectif",
      "projet.changerSuiveur",
      "projet.supprimer",
    ] as const) {
      expect(autoriser(m, perm, { projetId: "p1", celluleId: "c1" }).autorise, `refus:${perm}`).toBe(false);
    }
  });

  it("un membre ou chef de cellule désigné suiveur exerce les validations, la gestion du budget et les affectations d'équipe uniquement sur ses projets suivis", () => {
    const m = ctx({
      role: Role.MEMBRE_CELLULE,
      celluleId: "c1",
      projetsSuivis: new Set(["p2"]),
    });
    for (const perm of ["ressource.affecter", "budget.modifier", "gate.valider", "changement.approuver", "livrable.valider", "audit.lire"] as const) {
      expect(autoriser(m, perm, { projetId: "p2", celluleId: "c1" }).autorise, `p2:${perm}`).toBe(true);
      expect(autoriser(m, perm, { projetId: "p1", celluleId: "c1" }).autorise, `p1:${perm}`).toBe(false);
    }
    expect(autoriser(m, "projet.creer", { projetId: "p2", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(m, "stb.creer", { projetId: "p2", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(m, "projet.creer", { projetId: "p2", celluleId: "c2" }).autorise).toBe(false);
    expect(autoriser(m, "stb.creer", { projetId: "p2", celluleId: "c2" }).autorise).toBe(false);
    expect(autoriser(m, "livrable.validerAdmin", { projetId: "p2", celluleId: "c1" }).autorise).toBe(false);
  });

  it("le suiveur de projet crée dans sa cellule et gère budget/équipe/validations sur ses projets suivis", () => {
    const s = ctx({ role: Role.SUIVEUR_PROJET, celluleId: "c1", projetsSuivis: new Set(["p1"]) });
    expect(autoriser(s, "ressource.affecter", { projetId: "p1", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(s, "ressource.affecter", { projetId: "p2", celluleId: "c1" }).autorise).toBe(false);
    expect(autoriser(s, "budget.modifier", { projetId: "p1", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(s, "budget.modifier", { projetId: "p2", celluleId: "c1" }).autorise).toBe(false);
    expect(autoriser(s, "gate.valider", { projetId: "p1", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(s, "gate.valider", { projetId: "p2", celluleId: "c1" }).autorise).toBe(false);
    expect(autoriser(s, "changement.approuver", { projetId: "p1", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(s, "livrable.valider", { projetId: "p1", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(s, "livrable.validerAdmin", { projetId: "p1", celluleId: "c1" }).autorise).toBe(false);
    expect(autoriser(s, "projet.changerSuiveur", { projetId: "p1", celluleId: "c1" }).autorise).toBe(false);
    expect(autoriser(s, "projet.creer", { projetId: "p1", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(s, "stb.creer", { projetId: "p1", celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(s, "projet.creer", { projetId: "p2", celluleId: "c2" }).autorise).toBe(false);
    expect(autoriser(s, "stb.creer", { projetId: "p2", celluleId: "c2" }).autorise).toBe(false);
    expect(autoriser(s, "essai.repondreSubjectif", { projetId: "p1", celluleId: "c1" }).autorise).toBe(false);
  });

  it("le chef de cellule crée les projets, gère budget et équipe, assigne les suiveurs et lit l'audit dans sa cellule", () => {
    const c = ctx({ role: Role.CHEF_CELLULE, celluleId: "c1" });
    for (const perm of ["projet.creer", "stb.creer", "budget.modifier", "ressource.affecter", "projet.changerSuiveur", "audit.lire"] as const) {
      expect(autoriser(c, perm, { projetId: "p1", celluleId: "c1" }).autorise, perm).toBe(true);
      expect(autoriser(c, perm, { projetId: "p2", celluleId: "c2" }).autorise, `c2:${perm}`).toBe(false);
    }
    expect(autoriser(c, "gate.valider", { projetId: "p1", celluleId: "c1" }).autorise).toBe(false);
    expect(autoriser(c, "essai.repondreSubjectif", { projetId: "p1", celluleId: "c1" }).autorise).toBe(false);
  });

  it("le service administratif valide uniquement les documents administratifs et le marché en périmètre global", () => {
    const sa = ctx({ role: Role.SERVICE_ADMINISTRATIF });
    expect(autoriser(sa, "livrable.validerAdmin", { projetId: "x" }).autorise).toBe(true);
    expect(autoriser(sa, "marche.gererSA", { projetId: "x" }).autorise).toBe(true);
    expect(autoriser(sa, "ficheDescriptive.telecharger", { projetId: "x" }).autorise).toBe(true);
    expect(autoriser(sa, "projet.lire", { projetId: "x" }).autorise).toBe(true);
    expect(autoriser(sa, "budget.lire", { projetId: "x" }).autorise).toBe(true);
    for (const perm of [
      "livrable.valider",
      "gate.valider",
      "projet.modifier",
      "budget.modifier",
      "tache.mettreAJour",
      "arbitrage.decider",
      "marche.editerCCTP",
      "essai.gerer",
      "stb.creer",
      "essai.repondreSubjectif",
    ] as const) {
      expect(autoriser(sa, perm, { projetId: "x" }).autorise, perm).toBe(false);
    }
  });

  it("le chef de département lit tout globalement, gère programmes/projets/tâches/arbitrages, sans valider gates ni documents", () => {
    const d = ctx({ role: Role.CHEF_DEPARTEMENT });
    for (const p of PERMISSIONS.filter((p) => p.endsWith(".lire") && p !== "notification.lire")) {
      expect(autoriser(d, p, { projetId: "n'importe", programmeId: "n'importe" }).autorise, p).toBe(true);
    }
    for (const p of [
      "portefeuille.gerer",
      "programme.gerer",
      "projet.creer",
      "projet.modifier",
      "projet.changerSuiveur",
      "projet.suspendre",
      "projet.supprimer",
      "tache.creer",
      "tache.mettreAJour",
      "budget.modifier",
      "temps.saisir",
      "arbitrage.decider",
      "referentiel.gerer",
      "modele.gerer",
      "stb.creer",
      "marche.editerCCTP",
      "essai.gerer",
      "ficheDescriptive.telecharger",
    ] as const) {
      expect(autoriser(d, p, { projetId: "x", programmeId: "y" }).autorise, p).toBe(true);
    }
    for (const p of ["gate.valider", "changement.approuver", "livrable.valider", "livrable.validerAdmin", "marche.gererSA", "essai.repondreSubjectif"] as const) {
      expect(autoriser(d, p, { projetId: "x" }).autorise, p).toBe(false);
    }
    for (const r of [Role.PORTEUR_PROJET, Role.MEMBRE_CELLULE, Role.SUIVEUR_PROJET, Role.CHEF_CELLULE, Role.SERVICE_ADMINISTRATIF]) {
      expect(MATRICE_DROITS[r]["projet.supprimer"]).toBeUndefined();
    }
  });

  it("un refus donne une raison lisible", () => {
    const r = autoriser(ctx({ role: Role.MEMBRE_CELLULE }), "gate.valider", {});
    expect(r).toEqual({ autorise: false, raison: "Votre rôle ne permet pas cette action." });
  });
});
