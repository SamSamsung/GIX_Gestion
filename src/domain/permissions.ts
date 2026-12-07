/**
 * Matrice des droits (RBAC + périmètre).
 *
 * Deux niveaux de contrôle, TOUS DEUX évalués côté serveur :
 *  1. Le rôle possède-t-il la permission ? (matrice ci-dessous)
 *  2. La ressource est-elle dans le PÉRIMÈTRE de l'utilisateur pour
 *     cette permission ? (fonction `estDansPerimetre`)
 *
 * Les règles métier complémentaires (séparation des pouvoirs, phase du
 * projet, statut) sont dans `REGLES_METIER` et appliquées par les services.
 */
import { Role } from "./enums";
import type { Id } from "./entities";

// -----------------------------------------------------------------------------
// Permissions
// -----------------------------------------------------------------------------
export const PERMISSIONS = [
  // Hiérarchie & structure
  "portefeuille.lire",
  "portefeuille.gerer",
  "programme.lire",
  "programme.gerer",
  "projet.lire",
  "projet.creer", // uniquement à partir d'un modèle standardisé
  "projet.modifier", // fiche projet hors valeurs de référence
  "projet.changerPorteur", // réaffecter le porteur d'un projet (directeur de programme)
  "projet.suspendre", // via arbitrage
  "projet.supprimer", // suppression logique
  // Opérationnel (Vue Cellule)
  "tache.lire",
  "tache.creer",
  "tache.affecter",
  "tache.mettreAJour", // statut, avancement %
  "temps.lire",
  "temps.saisir",
  "blocage.lire",
  "blocage.signaler",
  "blocage.resoudre",
  "livrable.lire",
  "livrable.deposer",
  "livrable.valider",
  // Administration projet (Vue Projet)
  "planning.lire",
  "planning.modifier", // lots, jalons, dates, dépendances
  "ressource.lire",
  "ressource.affecter",
  "budget.lire",
  "budget.modifier", // ventilation et consommé (pas le total de référence)
  "risque.lire",
  "risque.gerer",
  "meteo.lire",
  "meteo.publier",
  "gate.soumettre",
  "gate.valider",
  "changement.lire",
  "changement.soumettre",
  "changement.approuver",
  // Pilotage (Vue Macro)
  "tableauBord.lire",
  "roadmap.lire",
  "arbitrage.lire",
  "arbitrage.decider",
  // Transverse
  "audit.lire",
  "notification.lire",
  // Administration
  "utilisateur.lire",
  "referentiel.gerer",
  "modele.gerer",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

// -----------------------------------------------------------------------------
// Périmètres
// -----------------------------------------------------------------------------
export const Perimetre = {
  /** Ressources dont l'utilisateur est propriétaire (assigné, auteur, destinataire). */
  SOI: "SOI",
  /** Projets où l'utilisateur a une AffectationProjet active. */
  PROJETS_AFFECTES: "PROJETS_AFFECTES",
  /** Projets dont l'utilisateur est porteur. */
  PROJETS_PORTES: "PROJETS_PORTES",
  /** Projets de la cellule de l'utilisateur (Utilisateur.celluleId = Projet.celluleId). */
  CELLULE: "CELLULE",
  /** Tout. Réservé au directeur de programme. */
  GLOBAL: "GLOBAL",
} as const;
export type Perimetre = (typeof Perimetre)[keyof typeof Perimetre];

type Droits = Partial<Record<Permission, Perimetre>>;

/** Toutes les permissions de consultation, sur le périmètre GLOBAL. */
function lectureGlobale(): Droits {
  const estLecture = (p: Permission) => p.endsWith(".lire");
  return Object.fromEntries(
    PERMISSIONS.filter(estLecture).map((p) => [p, Perimetre.GLOBAL]),
  ) as Droits;
}

const {
  SOI,
  PROJETS_AFFECTES: AFF,
  PROJETS_PORTES: PORT,
  CELLULE,
  GLOBAL,
} = Perimetre;

/**
 * MATRICE DES DROITS — permission absente = refus.
 * Toute modification de cette matrice doit être revue (sécurité).
 */
export const MATRICE_DROITS: Record<Role, Droits> = {
  [Role.MEMBRE_CELLULE]: {
    "projet.lire": AFF,
    "tache.lire": AFF,
    "tache.mettreAJour": SOI,
    "temps.lire": SOI,
    "temps.saisir": SOI,
    "blocage.lire": AFF,
    "blocage.signaler": SOI,
    "livrable.lire": AFF,
    "livrable.deposer": SOI,
    "planning.lire": AFF,
    "meteo.lire": AFF,
    "notification.lire": SOI,
  },

  [Role.PORTEUR_PROJET]: {
    "projet.lire": PORT,
    // Création depuis un modèle, uniquement dans SA cellule ; il en devient porteur.
    // Pas de "projet.supprimer" pour le porteur.
    "projet.creer": CELLULE,
    "projet.modifier": PORT,
    "tache.lire": PORT,
    "tache.creer": PORT,
    "tache.affecter": PORT,
    "tache.mettreAJour": PORT,
    "temps.lire": PORT,
    "temps.saisir": SOI,
    "blocage.lire": PORT,
    "blocage.signaler": PORT,
    "blocage.resoudre": PORT,
    "livrable.lire": PORT,
    "livrable.deposer": PORT,
    "livrable.valider": PORT,
    "planning.lire": PORT,
    "planning.modifier": PORT,
    "ressource.lire": PORT,
    "ressource.affecter": PORT,
    "budget.lire": PORT,
    "budget.modifier": PORT,
    "risque.lire": PORT,
    "risque.gerer": PORT,
    "meteo.lire": PORT,
    "meteo.publier": PORT,
    "gate.soumettre": PORT,
    "changement.lire": PORT,
    "changement.soumettre": PORT,
    "audit.lire": PORT,
    "notification.lire": SOI,
  },

  [Role.DIRECTEUR_PROGRAMME]: {
    // Le directeur de programme a une vue globale sur tous les programmes et projets
    // de l'entreprise, rend les décisions de gouvernance et administre l'outil
    // (référentiels, modèles, suppression logique). Il ne saisit pas le contenu
    // opérationnel des projets (tâches, planning, budget, risques, météo…).
    ...lectureGlobale(),
    "portefeuille.gerer": GLOBAL,
    "programme.gerer": GLOBAL,
    "projet.creer": GLOBAL,
    "projet.changerPorteur": GLOBAL,
    "projet.suspendre": GLOBAL,
    "projet.supprimer": GLOBAL,
    "gate.valider": GLOBAL,
    "changement.approuver": GLOBAL,
    "arbitrage.decider": GLOBAL,
    "referentiel.gerer": GLOBAL,
    "modele.gerer": GLOBAL,
    "notification.lire": SOI,
  },
};

// -----------------------------------------------------------------------------
// Évaluation
// -----------------------------------------------------------------------------

/** Ce que le serveur sait de l'utilisateur courant (résolu une fois par requête). */
export interface ContexteUtilisateur {
  id: Id;
  role: Role;
  projetsAffectes: ReadonlySet<Id>;
  projetsPortes: ReadonlySet<Id>;
  celluleId: Id | null;
}

/** Ce que le serveur sait de la ressource visée. */
export interface ContexteRessource {
  projetId?: Id | null;
  programmeId?: Id | null;
  celluleId?: Id | null;
  /** Assignés / auteur / déposant / destinataire, selon la ressource. */
  proprietaireIds?: readonly Id[];
}

export function perimetreDe(role: Role, permission: Permission): Perimetre | null {
  return MATRICE_DROITS[role][permission] ?? null;
}

/**
 * Périmètres effectivement applicables pour un utilisateur et une permission :
 *  - Un PORTEUR_PROJET cumule ses droits de porteur (sur ses projets portés) et
 *    ses droits de membre (sur les projets où il est affecté comme membre).
 *  - Un MEMBRE_CELLULE désigné porteur d'un ou plusieurs projets par le directeur
 *    exerce les droits de porteur SUR SES PROJETS PORTÉS uniquement (pas de création).
 *  - Un DIRECTEUR_PROGRAMME exerce ses droits globaux de gouvernance et d'administration.
 */
export function perimetresActifs(
  user: Pick<ContexteUtilisateur, "role" | "projetsPortes">,
  permission: Permission,
): Perimetre[] {
  const res: Perimetre[] = [];
  const ajouter = (p: Perimetre | null) => {
    if (p && !res.includes(p)) res.push(p);
  };
  ajouter(perimetreDe(user.role, permission));
  if (user.role === Role.PORTEUR_PROJET) {
    ajouter(perimetreDe(Role.MEMBRE_CELLULE, permission));
  } else if (user.role === Role.MEMBRE_CELLULE && user.projetsPortes.size > 0) {
    const pPorteur = perimetreDe(Role.PORTEUR_PROJET, permission);
    if (pPorteur === Perimetre.PROJETS_PORTES) ajouter(pPorteur);
  }
  return res;
}

/** L'utilisateur peut-il exercer la permission sur au moins une ressource ? */
export function peutExercer(
  user: Pick<ContexteUtilisateur, "role" | "projetsPortes">,
  permission: Permission,
): boolean {
  return perimetresActifs(user, permission).length > 0;
}

export function estDansPerimetre(
  user: ContexteUtilisateur,
  perimetre: Perimetre,
  r: ContexteRessource,
): boolean {
  switch (perimetre) {
    case Perimetre.GLOBAL:
      return true;
    case Perimetre.SOI:
      return (r.proprietaireIds ?? []).includes(user.id);
    case Perimetre.PROJETS_AFFECTES:
      return !!r.projetId && user.projetsAffectes.has(r.projetId);
    case Perimetre.PROJETS_PORTES:
      return !!r.projetId && user.projetsPortes.has(r.projetId);
    case Perimetre.CELLULE:
      return !!r.celluleId && r.celluleId === user.celluleId;
  }
}

export type Decision = { autorise: true } | { autorise: false; raison: string };

/**
 * Point d'entrée unique du contrôle d'accès. Appelé par les services
 * serveur avant toute lecture ou écriture — jamais côté client seul.
 * Pour une permission « de ressource » sans ressource précise (ex. accès
 * à un menu), utiliser `peutExercer` (ou `aLaPermission` pour le rôle seul).
 */
export function autoriser(
  user: ContexteUtilisateur,
  permission: Permission,
  ressource: ContexteRessource,
): Decision {
  const perimetres = perimetresActifs(user, permission);
  if (perimetres.length === 0) {
    return { autorise: false, raison: "Votre rôle ne permet pas cette action." };
  }
  if (!perimetres.some((p) => estDansPerimetre(user, p, ressource))) {
    return { autorise: false, raison: "Cet élément est hors de votre périmètre." };
  }
  return { autorise: true };
}

/** Le rôle possède-t-il la permission (quel que soit le périmètre) ? */
export function aLaPermission(role: Role, permission: Permission): boolean {
  return perimetreDe(role, permission) !== null;
}

// -----------------------------------------------------------------------------
// Règles métier complémentaires (appliquées par les services, étape 6)
// -----------------------------------------------------------------------------
export const REGLES_METIER = {
  /** Personne ne valide/approuve ce qu'il a lui-même soumis ou déposé. */
  separationDesPouvoirs: true,
  /** Les valeurs de référence (périmètre, budget total, dates/jalons clés)
   *  ne sont modifiables que par une DemandeChangement approuvée, dès le
   *  gate de Cadrage validé. */
  referenceSousControleChangement: true,
  /** Création de projet : toujours depuis un modèle actif.
   *  - Porteur : `celluleId` forcé à SA cellule, `porteurId` = lui-même.
   *  - Directeur : sur tous les programmes ; il peut désigner tout membre actif
   *    (porteur ou membre) de la cellule choisie comme porteur. */
  creationProjet: { modeleObligatoire: true, porteurDansCellule: true },
  /** Suppression = logique (supprimeLe), réservée au directeur de programme, auditée.
   *  Un projet supprimé disparaît des vues mais reste dans l'audit. */
  suppressionLogiqueUniquement: true,
  /** Un projet SUSPENDU ou ARCHIVÉ est en lecture seule. */
  lectureSeuleSiNonActif: true,
  /** Météo due chaque vendredi 18 h ; relance le vendredi matin, alerte
   *  porteur + directeur si absente le lundi 12 h. */
  meteo: { jourEcheance: 5, heureEcheance: 18, alerteApresHeures: 66 },
} as const;
