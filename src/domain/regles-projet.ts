/**
 * Règles métier de l'administration de projet (Vue Projet) et de la météo.
 * Fonctions pures.
 */
import { Meteo, StatutProjet, type Niveau } from "./enums";
import type { Projet } from "./entities";

export const LIBELLE_METEO: Record<Meteo, string> = { VERT: "Vert", ORANGE: "Orange", ROUGE: "Rouge" };

/** Criticité = probabilité × impact (1..16). */
export const criticite = (probabilite: Niveau, impact: Niveau) => probabilite * impact;
export const SEUIL_CRITICITE_ELEVEE = 9;
export const SEUIL_CRITICITE_MOYENNE = 4;
export const niveauCriticite = (c: number) =>
  c >= SEUIL_CRITICITE_ELEVEE ? "elevee" : c >= SEUIL_CRITICITE_MOYENNE ? "moyenne" : "faible";

export const LIBELLE_NIVEAU: Record<Niveau, string> = { 1: "Faible", 2: "Moyen", 3: "Fort", 4: "Très fort" };

/** Seuil d'alerte de surallocation d'une personne (somme des taux d'affectation actifs). */
export const TAUX_ALLOCATION_MAX = 100;

/** La référence est figée (gate de Cadrage validé) : périmètre, budget total et jalons clés sous contrôle de changement. */
export const referenceFigee = (projet: Pick<Projet, "reference">) => projet.reference !== null;

// --- Météo hebdomadaire ---------------------------------------------------------

export type EtatMeteo = "A_JOUR" | "A_FAIRE" | "EN_RETARD" | "NON_REQUISE";

export const LIBELLE_ETAT_METEO: Record<EtatMeteo, string> = {
  A_JOUR: "Publiée cette semaine",
  A_FAIRE: "À publier avant vendredi 18 h",
  EN_RETARD: "En retard",
  NON_REQUISE: "Non requise",
};

/**
 * État de la météo d'un projet.
 * Règle : une météo par semaine ISO, due le vendredi 18 h (heure de Paris).
 * En retard si la semaine courante n'est pas publiée après l'échéance, ou si
 * la semaine précédente ne l'a jamais été.
 *
 * @param semainesPubliees semaines ISO pour lesquelles une météo existe
 * @param semaineCourante  semaine ISO d'aujourd'hui
 * @param semainePrecedente semaine ISO précédente
 * @param echeanceDepassee vrai si on est après vendredi 18 h de la semaine courante
 * @param projetDemarreAvant vrai si le projet existait déjà la semaine précédente
 */
export function etatMeteo(p: {
  statut: StatutProjet;
  semainesPubliees: ReadonlySet<string>;
  semaineCourante: string;
  semainePrecedente: string;
  echeanceDepassee: boolean;
  projetDemarreAvant: boolean;
}): EtatMeteo {
  if (p.statut !== StatutProjet.ACTIF) return "NON_REQUISE";
  if (p.semainesPubliees.has(p.semaineCourante)) return "A_JOUR";
  if (p.echeanceDepassee) return "EN_RETARD";
  if (p.projetDemarreAvant && !p.semainesPubliees.has(p.semainePrecedente)) return "EN_RETARD";
  return "A_FAIRE";
}
