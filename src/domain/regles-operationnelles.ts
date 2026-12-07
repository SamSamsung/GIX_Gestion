/**
 * Règles métier de la gestion opérationnelle (Vue Cellule).
 * Fonctions pures : appliquées par les services, testées unitairement.
 */
import { StatutLivrable, StatutProjet, StatutTache } from "./enums";
import type { Projet, Tache } from "./entities";

export type Resultat<T> = { ok: true; valeur: T } | { ok: false; erreur: string };
const ok = <T>(valeur: T): Resultat<T> => ({ ok: true, valeur });
const ko = <T>(erreur: string): Resultat<T> => ({ ok: false, erreur });

export const LIBELLE_STATUT_TACHE: Record<StatutTache, string> = {
  A_FAIRE: "À faire",
  EN_COURS: "En cours",
  BLOQUEE: "Bloquée",
  EN_REVUE: "En revue",
  TERMINEE: "Terminée",
};

/** Ordre des colonnes du kanban. */
export const COLONNES_KANBAN: readonly StatutTache[] = [
  StatutTache.A_FAIRE,
  StatutTache.EN_COURS,
  StatutTache.BLOQUEE,
  StatutTache.EN_REVUE,
  StatutTache.TERMINEE,
];

/**
 * Changements de statut MANUELS autorisés.
 * « Bloquée » n'est jamais choisi à la main : on y entre en signalant un
 * blocage, on en sort quand le porteur le résout.
 */
export const TRANSITIONS_STATUT: Record<StatutTache, readonly StatutTache[]> = {
  A_FAIRE: [StatutTache.EN_COURS],
  EN_COURS: [StatutTache.A_FAIRE, StatutTache.EN_REVUE, StatutTache.TERMINEE],
  BLOQUEE: [],
  EN_REVUE: [StatutTache.EN_COURS, StatutTache.TERMINEE],
  TERMINEE: [StatutTache.EN_COURS],
};

/** Le projet accepte-t-il des modifications opérationnelles ? */
export function verifierProjetModifiable(projet: Pick<Projet, "statut" | "supprimeLe">): Resultat<true> {
  if (projet.supprimeLe) return ko("Ce projet a été supprimé.");
  if (projet.statut === StatutProjet.SUSPENDU)
    return ko("Le projet est suspendu par arbitrage : il est en lecture seule.");
  if (projet.statut === StatutProjet.ARCHIVE) return ko("Le projet est archivé : il est en lecture seule.");
  return ok(true);
}

/**
 * Calcule la mise à jour d'une tâche (statut et/ou avancement) en appliquant
 * les règles de cohérence :
 *  - Terminée ⇒ 100 % ; passer à 100 % ne termine pas seul (revue possible) ;
 *  - un avancement > 0 sur une tâche « À faire » la passe « En cours » ;
 *  - une tâche bloquée ne change pas de statut tant que le blocage est ouvert.
 */
export function calculerMiseAJourTache(
  tache: Pick<Tache, "statut" | "avancement">,
  demande: { statut?: StatutTache; avancement?: number },
): Resultat<{ statut: StatutTache; avancement: number }> {
  let statut = demande.statut ?? tache.statut;
  let avancement = demande.avancement ?? tache.avancement;

  if (!Number.isInteger(avancement) || avancement < 0 || avancement > 100) {
    return ko("L'avancement doit être un nombre entier entre 0 et 100 %.");
  }
  if (statut !== tache.statut) {
    if (tache.statut === StatutTache.BLOQUEE) {
      return ko("Cette tâche est bloquée : elle sera débloquée quand le porteur aura résolu le blocage.");
    }
    if (statut === StatutTache.BLOQUEE) {
      return ko("Pour bloquer une tâche, utilisez « Signaler un blocage » afin d'en expliquer la raison.");
    }
    if (!TRANSITIONS_STATUT[tache.statut].includes(statut)) {
      return ko(
        `Passage impossible de « ${LIBELLE_STATUT_TACHE[tache.statut]} » à « ${LIBELLE_STATUT_TACHE[statut]} ».`,
      );
    }
  }
  if (statut === StatutTache.TERMINEE) avancement = 100;
  else if (demande.statut === undefined && statut === StatutTache.A_FAIRE && avancement > 0) statut = StatutTache.EN_COURS;
  else if (statut === StatutTache.A_FAIRE) avancement = 0;
  return ok({ statut, avancement });
}

// --- Temps passé --------------------------------------------------------------

export const PAS_SAISIE_HEURES = 0.25;
export const MAX_HEURES_PAR_JOUR = 24;
/** Nombre de semaines passées (en plus de la semaine courante) encore modifiables. */
export const SEMAINES_SAISIE_MODIFIABLES = 4;
/** Taux horaire par défaut utilisé pour estimer le coût consommé à partir des heures loguées. */
export const TAUX_HORAIRE_DEFAUT_EUROS = 45;

export function validerHeures(heures: number): Resultat<number> {
  if (!Number.isFinite(heures) || heures < 0) return ko("Le temps saisi doit être positif.");
  if (heures > MAX_HEURES_PAR_JOUR) return ko(`Au plus ${MAX_HEURES_PAR_JOUR} h par jour.`);
  if (Math.abs(heures / PAS_SAISIE_HEURES - Math.round(heures / PAS_SAISIE_HEURES)) > 1e-9) {
    return ko("Le temps se saisit par quart d'heure (0,25 h).");
  }
  return ok(heures);
}

// --- Livrables ------------------------------------------------------------------

export const TAILLE_MAX_LIVRABLE_OCTETS = 10 * 1024 * 1024;

export function verifierDepotPossible(statut: StatutLivrable): Resultat<true> {
  if (statut === StatutLivrable.VALIDE) return ko("Ce livrable est déjà validé : il ne peut plus être modifié.");
  return ok(true);
}

export const LIBELLE_STATUT_LIVRABLE: Record<StatutLivrable, string> = {
  ATTENDU: "À déposer",
  DEPOSE: "En attente de validation",
  VALIDE: "Validé",
  REJETE: "Rejeté — à redéposer",
};
