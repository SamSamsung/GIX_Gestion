import { describe, expect, it } from "vitest";
import { calculerMiseAJourTache, validerHeures } from "@/domain";
import { decalerSemaine, estSemaineValide, joursDeSemaine, lundiDeSemaine, semaineISO } from "@/lib/dates";

describe("mise à jour d'une tâche", () => {
  it("Terminée force 100 %", () => {
    expect(calculerMiseAJourTache({ statut: "EN_COURS", avancement: 40 }, { statut: "TERMINEE" })).toEqual({
      ok: true,
      valeur: { statut: "TERMINEE", avancement: 100 },
    });
  });
  it("un avancement > 0 sur « À faire » passe « En cours »", () => {
    expect(calculerMiseAJourTache({ statut: "A_FAIRE", avancement: 0 }, { avancement: 20 })).toMatchObject({
      valeur: { statut: "EN_COURS", avancement: 20 },
    });
  });
  it("revenir à « À faire » remet à 0 %", () => {
    expect(calculerMiseAJourTache({ statut: "EN_COURS", avancement: 30 }, { statut: "A_FAIRE" })).toMatchObject({
      valeur: { statut: "A_FAIRE", avancement: 0 },
    });
  });
  it("refuse les sauts non autorisés et « Bloquée » manuel", () => {
    expect(calculerMiseAJourTache({ statut: "A_FAIRE", avancement: 0 }, { statut: "TERMINEE" }).ok).toBe(false);
    expect(calculerMiseAJourTache({ statut: "EN_COURS", avancement: 0 }, { statut: "BLOQUEE" }).ok).toBe(false);
    expect(calculerMiseAJourTache({ statut: "BLOQUEE", avancement: 10 }, { statut: "EN_COURS" }).ok).toBe(false);
  });
  it("une tâche bloquée peut tout de même voir son avancement mis à jour", () => {
    expect(calculerMiseAJourTache({ statut: "BLOQUEE", avancement: 10 }, { statut: "BLOQUEE", avancement: 30 })).toMatchObject({
      valeur: { statut: "BLOQUEE", avancement: 30 },
    });
  });
  it("refuse un avancement hors bornes", () => {
    expect(calculerMiseAJourTache({ statut: "EN_COURS", avancement: 0 }, { avancement: 120 }).ok).toBe(false);
    expect(calculerMiseAJourTache({ statut: "EN_COURS", avancement: 0 }, { avancement: 12.5 }).ok).toBe(false);
  });
});

describe("saisie des heures", () => {
  it("par quart d'heure, entre 0 et 24 h", () => {
    expect(validerHeures(7.75).ok).toBe(true);
    expect(validerHeures(0).ok).toBe(true);
    expect(validerHeures(7.3).ok).toBe(false);
    expect(validerHeures(-1).ok).toBe(false);
    expect(validerHeures(25).ok).toBe(false);
  });
});

describe("semaines ISO", () => {
  it("cas connus, y compris changement d'année", () => {
    expect(semaineISO("2026-12-03")).toBe("2026-W49");
    expect(semaineISO("2027-01-01")).toBe("2026-W53");
    expect(semaineISO("2025-12-29")).toBe("2026-W01");
    expect(lundiDeSemaine("2026-W49")).toBe("2026-11-30");
    expect(joursDeSemaine("2026-W49")).toHaveLength(7);
    expect(decalerSemaine("2026-W53", 1)).toBe("2027-W01");
  });
  it("valide le format", () => {
    expect(estSemaineValide("2026-W49")).toBe(true);
    expect(estSemaineValide("2025-W53")).toBe(false);
    expect(estSemaineValide("n'importe")).toBe(false);
  });
});
