import { describe, expect, it } from "vitest";
import { MATRICE_DROITS, PERMISSIONS, ROLES, Role, autoriser, type ContexteUtilisateur } from "@/domain";

const ctx = (p: Partial<ContexteUtilisateur> & Pick<ContexteUtilisateur, "role">): ContexteUtilisateur => ({
  id: "u1",
  celluleId: null,
  projetsAffectes: new Set(),
  projetsPortes: new Set(),
  ...p,
});

describe("matrice des droits", () => {
  it("contient exactement 3 rôles applicatifs", () => {
    expect(ROLES).toEqual([Role.MEMBRE_CELLULE, Role.PORTEUR_PROJET, Role.DIRECTEUR_PROGRAMME]);
  });

  it("le membre ne lit que les projets auxquels il est affecté", () => {
    const m = ctx({ role: Role.MEMBRE_CELLULE, projetsAffectes: new Set(["p1"]) });
    expect(autoriser(m, "projet.lire", { projetId: "p1" }).autorise).toBe(true);
    expect(autoriser(m, "projet.lire", { projetId: "p2" }).autorise).toBe(false);
  });

  it("le membre ne met à jour que ses propres tâches", () => {
    const m = ctx({ role: Role.MEMBRE_CELLULE, projetsAffectes: new Set(["p1"]) });
    expect(autoriser(m, "tache.mettreAJour", { projetId: "p1", proprietaireIds: ["u1"] }).autorise).toBe(true);
    expect(autoriser(m, "tache.mettreAJour", { projetId: "p1", proprietaireIds: ["u2"] }).autorise).toBe(false);
  });

  it("le porteur crée uniquement dans sa cellule et ne supprime jamais", () => {
    const p = ctx({ role: Role.PORTEUR_PROJET, celluleId: "c1" });
    expect(autoriser(p, "projet.creer", { celluleId: "c1" }).autorise).toBe(true);
    expect(autoriser(p, "projet.creer", { celluleId: "c2" }).autorise).toBe(false);
    expect(autoriser(p, "projet.creer", {}).autorise).toBe(false);
    expect(autoriser(p, "projet.supprimer", { celluleId: "c1", projetId: "x" }).autorise).toBe(false);
  });

  it("un porteur sans cellule ne peut rien créer", () => {
    const p = ctx({ role: Role.PORTEUR_PROJET, celluleId: null });
    expect(autoriser(p, "projet.creer", { celluleId: null }).autorise).toBe(false);
  });

  it("le directeur lit tout globalement, gouverne, administre l'outil et supprime seul les projets", () => {
    const d = ctx({ role: Role.DIRECTEUR_PROGRAMME });
    for (const p of PERMISSIONS.filter((p) => p.endsWith(".lire") && p !== "notification.lire")) {
      expect(autoriser(d, p, { projetId: "n'importe", programmeId: "n'importe" }).autorise, p).toBe(true);
    }
    for (const p of [
      "gate.valider",
      "changement.approuver",
      "arbitrage.decider",
      "projet.creer",
      "projet.changerPorteur",
      "projet.suspendre",
      "projet.supprimer",
      "referentiel.gerer",
      "modele.gerer",
    ] as const) {
      expect(autoriser(d, p, { projetId: "x", programmeId: "y" }).autorise, p).toBe(true);
    }
    for (const r of [Role.MEMBRE_CELLULE, Role.PORTEUR_PROJET]) {
      expect(MATRICE_DROITS[r]["projet.supprimer"]).toBeUndefined();
      expect(MATRICE_DROITS[r]["projet.changerPorteur"]).toBeUndefined();
    }
  });

  it("le directeur ne saisit pas le contenu opérationnel des projets", () => {
    const d = ctx({ role: Role.DIRECTEUR_PROGRAMME });
    for (const p of ["tache.mettreAJour", "meteo.publier", "livrable.valider", "budget.modifier"] as const) {
      expect(autoriser(d, p, { projetId: "x" }).autorise, p).toBe(false);
    }
  });

  it("un membre de cellule désigné porteur d'un projet exerce les droits de porteur uniquement sur ce projet", () => {
    const m = ctx({
      role: Role.MEMBRE_CELLULE,
      celluleId: "c1",
      projetsAffectes: new Set(["p1"]),
      projetsPortes: new Set(["p2"]),
    });
    // Sur p2 (porté) : droits porteur complets
    for (const perm of ["projet.lire", "projet.modifier", "budget.lire", "gate.soumettre", "livrable.valider", "ressource.affecter"] as const) {
      expect(autoriser(m, perm, { projetId: "p2" }).autorise, `p2:${perm}`).toBe(true);
    }
    // Sur p1 (affecté uniquement) : droits membre seulement
    expect(autoriser(m, "projet.lire", { projetId: "p1" }).autorise).toBe(true);
    expect(autoriser(m, "tache.mettreAJour", { projetId: "p1", proprietaireIds: ["u1"] }).autorise).toBe(true);
    for (const perm of ["projet.modifier", "budget.lire", "gate.soumettre", "livrable.valider", "ressource.affecter"] as const) {
      expect(autoriser(m, perm, { projetId: "p1" }).autorise, `p1:${perm}`).toBe(false);
    }
    // Pas de création de projet pour un membre de cellule, et rien sur p3
    expect(autoriser(m, "projet.creer", { celluleId: "c1" }).autorise).toBe(false);
    expect(autoriser(m, "projet.lire", { projetId: "p3" }).autorise).toBe(false);
  });

  it("un porteur de projet affecté comme membre sur un autre projet cumule ses droits par projet", () => {
    const p = ctx({
      role: Role.PORTEUR_PROJET,
      celluleId: "c1",
      projetsPortes: new Set(["p1"]),
      projetsAffectes: new Set(["p2"]),
    });
    // Sur p1 (porté) : droits porteur
    expect(autoriser(p, "budget.lire", { projetId: "p1" }).autorise).toBe(true);
    expect(autoriser(p, "projet.modifier", { projetId: "p1" }).autorise).toBe(true);
    // Sur p2 (affecté) : droits membre, pas droits porteur
    expect(autoriser(p, "projet.lire", { projetId: "p2" }).autorise).toBe(true);
    expect(autoriser(p, "tache.lire", { projetId: "p2" }).autorise).toBe(true);
    expect(autoriser(p, "tache.mettreAJour", { projetId: "p2", proprietaireIds: ["u1"] }).autorise).toBe(true);
    expect(autoriser(p, "blocage.signaler", { projetId: "p2", proprietaireIds: ["u1"] }).autorise).toBe(true);
    expect(autoriser(p, "livrable.deposer", { projetId: "p2", proprietaireIds: ["u1"] }).autorise).toBe(true);
    for (const perm of ["budget.lire", "projet.modifier", "gate.soumettre", "ressource.affecter"] as const) {
      expect(autoriser(p, perm, { projetId: "p2" }).autorise, `p2:${perm}`).toBe(false);
    }
  });

  it("un refus donne une raison lisible", () => {
    const r = autoriser(ctx({ role: Role.MEMBRE_CELLULE }), "gate.valider", {});
    expect(r).toEqual({ autorise: false, raison: "Votre rôle ne permet pas cette action." });
  });
});
