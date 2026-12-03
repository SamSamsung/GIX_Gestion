import { describe, expect, it } from "vitest";
import { MATRICE_DROITS, PERMISSIONS, Role, autoriser, type ContexteUtilisateur } from "@/domain";

const ctx = (p: Partial<ContexteUtilisateur> & Pick<ContexteUtilisateur, "role">): ContexteUtilisateur => ({
  id: "u1",
  celluleId: null,
  projetsAffectes: new Set(),
  projetsPortes: new Set(),
  programmesDiriges: new Set(),
  ...p,
});

describe("matrice des droits", () => {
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

  it("le directeur valide les gates de ses programmes seulement", () => {
    const d = ctx({ role: Role.DIRECTEUR_PROGRAMME, programmesDiriges: new Set(["prg1"]) });
    expect(autoriser(d, "gate.valider", { programmeId: "prg1" }).autorise).toBe(true);
    expect(autoriser(d, "gate.valider", { programmeId: "prg2" }).autorise).toBe(false);
  });

  it("l'admin lit tout (sauf les notifications des autres), et lui seul supprime un projet", () => {
    const a = ctx({ role: Role.ADMIN });
    for (const p of PERMISSIONS.filter((p) => p.endsWith(".lire") && p !== "notification.lire")) {
      expect(autoriser(a, p, { projetId: "n'importe" }).autorise, p).toBe(true);
    }
    for (const r of [Role.MEMBRE_CELLULE, Role.PORTEUR_PROJET, Role.DIRECTEUR_PROGRAMME]) {
      expect(MATRICE_DROITS[r]["projet.supprimer"]).toBeUndefined();
    }
  });

  it("l'admin ne saisit pas le contenu opérationnel", () => {
    const a = ctx({ role: Role.ADMIN });
    for (const p of ["tache.mettreAJour", "meteo.publier", "gate.valider", "livrable.valider"] as const) {
      expect(autoriser(a, p, { projetId: "x" }).autorise, p).toBe(false);
    }
  });

  it("un refus donne une raison lisible", () => {
    const r = autoriser(ctx({ role: Role.MEMBRE_CELLULE }), "gate.valider", {});
    expect(r).toEqual({ autorise: false, raison: "Votre rôle ne permet pas cette action." });
  });
});
