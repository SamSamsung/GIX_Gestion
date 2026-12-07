import { Phase, Role } from "./enums";

/**
 * Cycle de vie projet : machine à états strictement linéaire.
 * Aucun saut d'étape, aucun retour arrière (un retour nécessiterait une
 * demande de changement — hors périmètre v1).
 */
export const ORDRE_PHASES: readonly Phase[] = [
  Phase.INITIALISATION,
  Phase.CADRAGE,
  Phase.PLANIFICATION,
  Phase.EXECUTION,
  Phase.CLOTURE,
] as const;

export const LIBELLE_PHASE: Record<Phase, string> = {
  INITIALISATION: "Initialisation",
  CADRAGE: "Cadrage",
  PLANIFICATION: "Planification",
  EXECUTION: "Exécution",
  CLOTURE: "Clôture",
};

/** Phase suivante autorisée, ou `null` si le projet est en Clôture. */
export function phaseSuivante(phase: Phase): Phase | null {
  const i = ORDRE_PHASES.indexOf(phase);
  return ORDRE_PHASES[i + 1] ?? null;
}

/** Vrai uniquement pour la transition vers la phase immédiatement suivante. */
export function transitionAutorisee(depuis: Phase, vers: Phase): boolean {
  return phaseSuivante(depuis) === vers;
}

/**
 * Qui soumet / qui valide chaque gate.
 * Règle : validation par le niveau hiérarchique supérieur au demandeur.
 * La sortie de Clôture (archivage) est elle aussi un gate.
 */
export const ACTEURS_GATE: Record<Phase, { soumetteur: Role; validateur: Role }> = {
  INITIALISATION: { soumetteur: Role.MEMBRE_CELLULE, validateur: Role.SUIVEUR_PROJET },
  CADRAGE: { soumetteur: Role.MEMBRE_CELLULE, validateur: Role.SUIVEUR_PROJET },
  PLANIFICATION: { soumetteur: Role.MEMBRE_CELLULE, validateur: Role.SUIVEUR_PROJET },
  EXECUTION: { soumetteur: Role.MEMBRE_CELLULE, validateur: Role.SUIVEUR_PROJET },
  // Clôture → Archivé
  CLOTURE: { soumetteur: Role.MEMBRE_CELLULE, validateur: Role.SUIVEUR_PROJET },
};
