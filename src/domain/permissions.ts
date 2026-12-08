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
  "projet.changerSuiveur", // assigner / changer le suiveur d'un projet (chef de cellule / chef de département)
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
  "livrable.valider", // validation technique par le suiveur du projet
  "livrable.validerAdmin", // validation administrative (devis, conventions, PV…) par le service administratif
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
  // Frise parallèle & documents (étape 2)
  "stb.creer",
  "marche.editerCCTP",
  "marche.gererSA",
  "essai.gerer",
  "essai.repondreSubjectif",
  "ficheDescriptive.telecharger",
  // Pilotage (Vue Chef de département)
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
  /** Projets suivis par l'utilisateur (Projet.suiveurId === user.id). */
  PROJETS_SUIVIS: "PROJETS_SUIVIS",
  /** Projets demandés par l'opérateur (Projet.porteurId === user.id). */
  PROJETS_PORTES: "PROJETS_PORTES",
  /** Projets de la cellule de l'utilisateur (Utilisateur.celluleId = Projet.celluleId). */
  CELLULE: "CELLULE",
  /** Tout. Réservé au chef de département et au service administratif (lecture / docs admin). */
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
  PROJETS_SUIVIS: SUIV,
  PROJETS_PORTES: PORT,
  CELLULE,
  GLOBAL,
} = Perimetre;

/** Socle étendu des membres de cellule : droits d'exécution et création de projets/STB dans leur cellule (sans gestion des rôles d'équipe ni modification du budget). */
const DROITS_CELLULE: Droits = {
  "projet.lire": CELLULE,
  "projet.creer": CELLULE,
  "projet.modifier": CELLULE,
  "tache.lire": CELLULE,
  "tache.creer": CELLULE,
  "tache.affecter": CELLULE,
  "tache.mettreAJour": CELLULE,
  "temps.lire": CELLULE,
  "temps.saisir": CELLULE,
  "blocage.lire": CELLULE,
  "blocage.signaler": CELLULE,
  "blocage.resoudre": CELLULE,
  "livrable.lire": CELLULE,
  "livrable.deposer": CELLULE,
  "planning.lire": CELLULE,
  "planning.modifier": CELLULE,
  "ressource.lire": CELLULE,
  "budget.lire": CELLULE,
  "risque.lire": CELLULE,
  "risque.gerer": CELLULE,
  "meteo.lire": CELLULE,
  "meteo.publier": CELLULE,
  "gate.soumettre": CELLULE,
  "changement.lire": CELLULE,
  "changement.soumettre": CELLULE,
  "stb.creer": CELLULE,
  "marche.editerCCTP": CELLULE,
  "essai.gerer": CELLULE,
  "ficheDescriptive.telecharger": CELLULE,
  "notification.lire": SOI,
};

/**
 * MATRICE DES DROITS — permission absente = refus.
 * Toute modification de cette matrice doit être revue (sécurité).
 */
export const MATRICE_DROITS: Record<Role, Droits> = {
  // Opérateur à l'origine du projet : dépose son besoin (STB), suit en lecture seule et répond aux tests subjectifs.
  [Role.PORTEUR_PROJET]: {
    "projet.lire": PORT,
    "tache.lire": PORT,
    "planning.lire": PORT,
    "livrable.lire": PORT,
    "meteo.lire": PORT,
    "risque.lire": PORT,
    "blocage.lire": PORT,
    "stb.creer": GLOBAL,
    "essai.repondreSubjectif": GLOBAL,
    "notification.lire": SOI,
  },

  // Équipiers de la cellule : peuvent créer un projet/STB (porteurs) et faire avancer tous les projets de leur cellule même en l'absence du suiveur.
  [Role.MEMBRE_CELLULE]: DROITS_CELLULE,

  // Suiveur de projet : droits cellule + gestion du budget, affectations d'équipe, validation des étapes, changements et livrables techniques sur ses projets suivis.
  [Role.SUIVEUR_PROJET]: {
    ...DROITS_CELLULE,
    "ressource.affecter": SUIV,
    "budget.modifier": SUIV,
    "gate.valider": SUIV,
    "changement.approuver": SUIV,
    "livrable.valider": SUIV,
    "audit.lire": SUIV,
  },

  // Chef de cellule : droits cellule + gestion du budget, des équipes, assignation des suiveurs et audit dans sa cellule.
  [Role.CHEF_CELLULE]: {
    ...DROITS_CELLULE,
    "budget.modifier": CELLULE,
    "ressource.affecter": CELLULE,
    "projet.changerSuiveur": CELLULE,
    "audit.lire": CELLULE,
  },

  // Service administratif : valide les documents admin, relit le CCTP, rédige le CCAP et enregistre le marché / acte d'engagement.
  [Role.SERVICE_ADMINISTRATIF]: {
    "projet.lire": GLOBAL,
    "livrable.lire": GLOBAL,
    "livrable.validerAdmin": GLOBAL,
    "marche.gererSA": GLOBAL,
    "ficheDescriptive.telecharger": GLOBAL,
    "budget.lire": GLOBAL,
    "planning.lire": GLOBAL,
    "meteo.lire": GLOBAL,
    "notification.lire": SOI,
  },

  // Chef de département : vue macro globale + édition complète (programmes, projets, lots, tâches, timeline, temps/budget) + arbitrages & administration.
  // La validation des étapes reste réservée aux Suiveurs de projet et la validation/gestion SA au Service administratif.
  [Role.CHEF_DEPARTEMENT]: {
    ...lectureGlobale(),
    "portefeuille.gerer": GLOBAL,
    "programme.gerer": GLOBAL,
    "projet.creer": GLOBAL,
    "projet.modifier": GLOBAL,
    "projet.changerSuiveur": GLOBAL,
    "projet.suspendre": GLOBAL,
    "projet.supprimer": GLOBAL,
    "tache.creer": GLOBAL,
    "tache.affecter": GLOBAL,
    "tache.mettreAJour": GLOBAL,
    "temps.saisir": GLOBAL,
    "blocage.signaler": GLOBAL,
    "blocage.resoudre": GLOBAL,
    "livrable.deposer": GLOBAL,
    "planning.modifier": GLOBAL,
    "ressource.affecter": GLOBAL,
    "budget.modifier": GLOBAL,
    "risque.gerer": GLOBAL,
    "meteo.publier": GLOBAL,
    "stb.creer": GLOBAL,
    "marche.editerCCTP": GLOBAL,
    "essai.gerer": GLOBAL,
    "ficheDescriptive.telecharger": GLOBAL,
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
  projetsSuivis: ReadonlySet<Id>;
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
 *  - Un MEMBRE_CELLULE ou CHEF_CELLULE désigné suiveur d'un ou plusieurs projets
 *    exerce les droits de validation de Suiveur SUR SES PROJETS SUIVIS uniquement.
 *  - Tout utilisateur désigné porteur (opérateur) sur un projet conserve au moins
 *    la consultation seule sur ses projets demandés.
 */
export function perimetresActifs(
  user: Pick<ContexteUtilisateur, "role" | "projetsSuivis" | "projetsPortes">,
  permission: Permission,
): Perimetre[] {
  const res: Perimetre[] = [];
  const ajouter = (p: Perimetre | null) => {
    if (p && !res.includes(p)) res.push(p);
  };
  ajouter(perimetreDe(user.role, permission));
  if (
    (user.role === Role.MEMBRE_CELLULE || user.role === Role.CHEF_CELLULE) &&
    user.projetsSuivis.size > 0
  ) {
    const pSuiveur = perimetreDe(Role.SUIVEUR_PROJET, permission);
    if (pSuiveur === Perimetre.PROJETS_SUIVIS) ajouter(pSuiveur);
  }
  if (user.projetsPortes.size > 0) {
    const pPorteur = perimetreDe(Role.PORTEUR_PROJET, permission);
    if (pPorteur === Perimetre.PROJETS_PORTES) ajouter(pPorteur);
  }
  return res;
}

/** L'utilisateur peut-il exercer la permission sur au moins une ressource ? */
export function peutExercer(
  user: Pick<ContexteUtilisateur, "role" | "projetsSuivis" | "projetsPortes">,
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
    case Perimetre.PROJETS_SUIVIS:
      return !!r.projetId && user.projetsSuivis.has(r.projetId);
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
// Règles métier complémentaires
// -----------------------------------------------------------------------------
export const REGLES_METIER = {
  /** Personne ne valide/approuve ce qu'il a lui-même soumis ou déposé (sauf validation directe d'étape par le suiveur). */
  separationDesPouvoirs: true,
  /** Les valeurs de référence (périmètre, budget total, dates/jalons clés)
   *  ne sont modifiables que par une DemandeChangement approuvée, dès le
   *  gate de Cadrage validé. */
  referenceSousControleChangement: true,
  /** Création de projet : toujours depuis un modèle actif (ou création rapide chef de département basée sur modèle actif). */
  creationProjet: { modeleObligatoire: true, suiveurDansCellule: true },
  /** Suppression = logique (supprimeLe), réservée au chef de département, auditée. */
  suppressionLogiqueUniquement: true,
  /** Un projet SUSPENDU ou ARCHIVÉ est en lecture seule. */
  lectureSeuleSiNonActif: true,
  /** Météo due chaque vendredi 18 h ; relance le jeudi, alerte suiveur + chef de département. */
  meteo: { jourEcheance: 5, heureEcheance: 18, alerteApresHeures: 66 },
} as const;
