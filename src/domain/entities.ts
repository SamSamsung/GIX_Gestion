/**
 * Modèle de données du domaine (source de vérité typée).
 *
 * Ces types sont indépendants de toute technologie de stockage : les
 * repositories (étape 2) les exposent tels quels, quelle que soit
 * l'implémentation (mémoire aujourd'hui, BDD interne demain).
 *
 * Conventions :
 *  - `Id` = identifiant opaque (string). La BDD interne pourra utiliser
 *    des UUID, des entiers sérialisés, etc.
 *  - Dates au format ISO 8601 (string) pour rester sérialisables
 *    (Server Components / Server Actions). `DateISO` = "2026-12-03",
 *    `DateHeureISO` = "2026-12-03T09:15:00.000Z".
 *  - Montants en euros, entiers en centimes pour éviter les flottants.
 *  - Charges / temps en heures (décimal, saisie par pas de 0,25 h).
 *  - Les champs `creeLe` / `modifieLe` sont gérés par la couche d'accès.
 */
import type {
  Meteo,
  Niveau,
  Phase,
  Role,
  StatutAction,
  StatutBlocage,
  StatutDemande,
  StatutLivrable,
  StatutProjet,
  StatutRisque,
  StatutTache,
  TypeChangement,
  TypeEntite,
  TypeNotification,
} from "./enums";

export type Id = string;
export type DateISO = string;
export type DateHeureISO = string;
export type Centimes = number;

interface Horodatage {
  creeLe: DateHeureISO;
  modifieLe: DateHeureISO;
}

// =============================================================================
// Utilisateurs & référentiels
// =============================================================================

/**
 * Utilisateur. Un rôle applicatif global par utilisateur (v1).
 * TODO: brancher SSO interne — `idExterne` recevra l'identifiant SSO,
 * et `role` pourra être dérivé des groupes SSO.
 */
export interface Utilisateur extends Horodatage {
  id: Id;
  idExterne: string | null;
  email: string;
  prenom: string;
  nom: string;
  role: Role;
  celluleId: Id | null; // cellule de rattachement (membres, suiveurs, chefs de cellule)
  actif: boolean;
}

/** Cellule = équipe opérationnelle (ex. « Cellule Développement »). Référentiel. */
export interface Cellule extends Horodatage {
  id: Id;
  code: string;
  libelle: string;
  actif: boolean;
}

/** Type de livrable (ex. « Note de cadrage », « PV de recette »). Référentiel. */
export interface TypeLivrable extends Horodatage {
  id: Id;
  code: string;
  libelle: string;
  description: string;
  /** Vrai si la validation relève du service administratif plutôt que du suiveur. */
  validationAdministrative: boolean;
  actif: boolean;
}

/** Catégorie budgétaire (ex. « Main d'œuvre interne », « Licences »). Référentiel. */
export interface CategorieBudget extends Horodatage {
  id: Id;
  code: string;
  libelle: string;
  actif: boolean;
}

// =============================================================================
// Hiérarchie : Portefeuille > Programme > Projet > Lot > Tâche
// =============================================================================

export interface Portefeuille extends Horodatage {
  id: Id;
  code: string;
  nom: string;
  description: string;
}

export interface Programme extends Horodatage {
  id: Id;
  portefeuilleId: Id;
  code: string;
  nom: string;
  description: string;
  chefDepartementId: Id; // Utilisateur de rôle CHEF_DEPARTEMENT
  couleur: string;
  url: string | null;
  ordre: number;
  dateDebut: DateISO;
  dateFin: DateISO;
}

/** Valeurs « de référence » figées à chaque gate validé ; ne changent ensuite
 *  que via une DemandeChangement approuvée. */
export interface ReferenceProjet {
  perimetre: string;
  budgetTotal: Centimes;
  dateDebut: DateISO;
  dateFin: DateISO;
}

export interface Projet extends Horodatage {
  id: Id;
  programmeId: Id | null; // null = hors programme
  modeleId: Id; // modèle standardisé utilisé à la création (obligatoire)
  code: string;
  nom: string;
  description: string;
  /** Membre actif de la cellule désigné par le chef de cellule pour suivre et valider les étapes. */
  suiveurId: Id;
  /** Opérateur / demandeur métier à l'origine du besoin (consultation uniquement). */
  porteurId: Id | null;
  celluleId: Id; // cellule propriétaire
  phase: Phase;
  statut: StatutProjet;
  couleur: string;
  url: string | null;
  ordre: number;

  /** Champs remplis au fil des phases (exigés par les gates selon le modèle). */
  objectifs: string;
  perimetre: string;
  horsPerimetre: string;
  beneficiaires: string;
  hypothesesContraintes: string;
  dateDebut: DateISO | null;
  dateFin: DateISO | null;
  budgetTotal: Centimes | null;

  /** Référence validée (null tant que le gate de Cadrage n'est pas passé). */
  reference: ReferenceProjet | null;

  /** Réponses aux checklists de gate : clé = id de l'item du modèle. */
  checklist: Record<string, boolean>;

  /** Dénormalisation de la dernière météo publiée (lecture rapide en vue Macro). */
  derniereMeteo: Meteo | null;
  derniereMeteoLe: DateISO | null;

  /** Suppression LOGIQUE uniquement (traçabilité/audit) : jamais d'effacement physique. */
  supprimeLe: DateHeureISO | null;
  supprimeParId: Id | null;
}

export interface Lot extends Horodatage {
  id: Id;
  projetId: Id;
  code: string;
  nom: string;
  description: string;
  responsableId: Id | null;
  ordre: number;
  dateDebut: DateISO | null;
  dateFin: DateISO | null;
  url: string | null;
}

export interface Tache extends Horodatage {
  id: Id;
  lotId: Id | null; // null = tâche sans lot
  projetId: Id; // dénormalisé : contrôle de périmètre sans jointure
  titre: string;
  description: string;
  assigneIds: Id[];
  statut: StatutTache;
  avancement: number; // 0..100
  chargeEstimeeHeures: number | null;
  budgetAlloue: Centimes | null;
  dateDebut: DateISO | null;
  dateEcheance: DateISO | null;
  couleur: string | null;
  url: string | null;
  estJalon: boolean;
  dependances: Id[]; // ids de tâches prédécesseurs (Gantt)
  ordreKanban: number;
}

// =============================================================================
// Ressources, temps, blocages
// =============================================================================

/** Affectation d'une personne à un projet (définit le périmètre « membre »). */
export interface AffectationProjet extends Horodatage {
  id: Id;
  projetId: Id;
  utilisateurId: Id;
  fonction: string; // ex. « Développeur », « Analyste »
  tauxAllocation: number; // 0..100 (% d'un ETP)
  dateDebut: DateISO;
  dateFin: DateISO | null;
}

export interface SaisieTemps extends Horodatage {
  id: Id;
  tacheId: Id;
  projetId: Id;
  utilisateurId: Id;
  date: DateISO;
  heures: number;
  commentaire: string;
}

export interface Blocage extends Horodatage {
  id: Id;
  tacheId: Id;
  projetId: Id;
  signaleParId: Id;
  description: string;
  statut: StatutBlocage;
  resoluParId: Id | null;
  resoluLe: DateHeureISO | null;
  resolution: string | null;
}

// =============================================================================
// Livrables
// =============================================================================

export interface Livrable extends Horodatage {
  id: Id;
  projetId: Id;
  lotId: Id | null;
  tacheId: Id | null;
  typeLivrableId: Id;
  titre: string;
  /** Si renseigné : livrable exigé pour SORTIR de cette phase (gate). */
  requisPourPhase: Phase | null;
  statut: StatutLivrable;
  responsableDepotId: Id | null;
  validateurId: Id | null;
  valideLe: DateHeureISO | null;
  motifRejet: string | null;
}

/** Chaque dépôt crée une nouvelle version (jamais d'écrasement). */
export interface VersionLivrable {
  id: Id;
  livrableId: Id;
  numero: number;
  nomFichier: string;
  tailleOctets: number;
  /** TODO: brancher BDD interne / GED — URL ou clé de stockage du fichier. */
  cleStockage: string;
  commentaire: string;
  deposeParId: Id;
  deposeLe: DateHeureISO;
}

// =============================================================================
// Planning, budget, risques
// =============================================================================

export interface Jalon extends Horodatage {
  id: Id;
  projetId: Id;
  nom: string;
  datePrevue: DateISO;
  dateReelle: DateISO | null;
  /** Jalon clé : sa date validée ne change que via DemandeChangement. */
  estCle: boolean;
}

export interface LigneBudget extends Horodatage {
  id: Id;
  projetId: Id;
  categorieId: Id;
  libelle: string;
  prevu: Centimes;
  consomme: Centimes;
}

export interface Risque extends Horodatage {
  id: Id;
  projetId: Id;
  titre: string;
  description: string;
  probabilite: Niveau;
  impact: Niveau;
  /** criticité = probabilite × impact (1..16), calculée par le service. */
  criticite: number;
  proprietaireId: Id;
  statut: StatutRisque;
}

/** Action de traitement (liée à un risque, ou action libre du projet). */
export interface ActionProjet extends Horodatage {
  id: Id;
  projetId: Id;
  risqueId: Id | null;
  titre: string;
  responsableId: Id;
  echeance: DateISO;
  statut: StatutAction;
}

// =============================================================================
// Pilotage : météo, gates, changements, arbitrages
// =============================================================================

/** Météo hebdomadaire. Une seule par projet et par semaine ISO. */
export interface MeteoProjet {
  id: Id;
  projetId: Id;
  semaine: string; // semaine ISO, ex. "2026-W49"
  globale: Meteo;
  delai: Meteo;
  cout: Meteo;
  perimetre: Meteo;
  risques: Meteo;
  faitsMarquants: string;
  pointsAttention: string;
  auteurId: Id;
  publieeLe: DateHeureISO;
}

/** Demande de passage de phase (gate). */
export interface DemandePassagePhase extends Horodatage {
  id: Id;
  projetId: Id;
  phaseDepart: Phase;
  phaseCible: Phase | null; // null = archivage (sortie de Clôture)
  statut: StatutDemande;
  /** Instantané des critères au moment de la soumission (preuve d'audit). */
  instantaneCriteres: { libelle: string; satisfait: boolean }[];
  commentaireDemandeur: string;
  demandeurId: Id;
  soumiseLe: DateHeureISO | null;
  decideurId: Id | null;
  decideeLe: DateHeureISO | null;
  commentaireDecision: string | null;
}

/** Valeur avant/après d'une demande de changement (selon le type). */
export type ValeurChangement =
  | { type: "PERIMETRE"; perimetre: string }
  | { type: "BUDGET"; budgetTotal: Centimes }
  | { type: "DATE_CLE"; cible: "DATE_DEBUT" | "DATE_FIN" | "JALON"; jalonId: Id | null; date: DateISO };

export interface DemandeChangement extends Horodatage {
  id: Id;
  projetId: Id;
  type: TypeChangement;
  titre: string;
  justification: string;
  impacts: string; // impacts délai / coût / risques
  valeurAvant: ValeurChangement;
  valeurApres: ValeurChangement;
  statut: StatutDemande;
  demandeurId: Id;
  soumiseLe: DateHeureISO | null;
  decideurId: Id | null;
  decideeLe: DateHeureISO | null;
  commentaireDecision: string | null;
}

/** Décision d'arbitrage au niveau programme (priorisation, suspension…). */
export interface Arbitrage extends Horodatage {
  id: Id;
  programmeId: Id;
  projetIds: Id[];
  sujet: string;
  options: string;
  decision: string;
  decideurId: Id;
  decideLe: DateHeureISO;
}

// =============================================================================
// Modèles de projet standardisés
// =============================================================================

export interface ItemChecklist {
  id: string;
  libelle: string;
  aide: string; // explication affichée dans le wizard
}

/** Champs de Projet pouvant être rendus obligatoires par un gate. */
export type ChampProjetExigible =
  | "objectifs"
  | "perimetre"
  | "horsPerimetre"
  | "beneficiaires"
  | "hypothesesContraintes"
  | "dateDebut"
  | "dateFin"
  | "budgetTotal";

/** Exigences pour SORTIR d'une phase. */
export interface ExigencesGate {
  champsObligatoires: ChampProjetExigible[];
  checklist: ItemChecklist[];
  typesLivrablesRequis: Id[]; // TypeLivrable.id, statut VALIDE exigé
  /** Exigences structurelles optionnelles. */
  auMoinsUnLot?: boolean;
  auMoinsUnJalonCle?: boolean;
  budgetVentile?: boolean; // somme des lignes = budgetTotal
  risquesIdentifies?: boolean;
  ressourcesAffectees?: boolean;
  actionsCloses?: boolean;
  toutesTachesTerminees?: boolean;
}

export interface ModeleProjet extends Horodatage {
  id: Id;
  code: string;
  nom: string;
  description: string;
  actif: boolean;
  lotsParDefaut: { code: string; nom: string }[];
  jalonsParDefaut: { nom: string; estCle: boolean; decalageJours: number }[];
  gates: Record<Phase, ExigencesGate>;
}

// =============================================================================
// Audit & notifications
// =============================================================================

/**
 * Événement d'audit — IMMUABLE (append-only).
 * Aucune méthode update/delete n'existe sur son repository.
 * `hashPrecedent` / `hash` chaînent les événements pour détecter
 * toute altération a posteriori.
 */
export interface EvenementAudit {
  readonly id: Id;
  readonly horodatage: DateHeureISO;
  readonly acteurId: Id;
  readonly acteurRole: Role;
  readonly action: string; // ex. "projet.phase.valider", "tache.modifier"
  readonly entiteType: TypeEntite;
  readonly entiteId: Id;
  readonly projetId: Id | null; // pour filtrer par périmètre
  readonly programmeId: Id | null;
  readonly avant: Readonly<Record<string, unknown>> | null;
  readonly apres: Readonly<Record<string, unknown>> | null;
  readonly hashPrecedent: string | null;
  readonly hash: string;
}

export interface Notification {
  id: Id;
  destinataireId: Id;
  type: TypeNotification;
  titre: string;
  message: string;
  lien: string | null; // route interne
  lue: boolean;
  creeLe: DateHeureISO;
}
