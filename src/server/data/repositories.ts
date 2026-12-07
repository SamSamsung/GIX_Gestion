/**
 * CONTRATS D'ACCÈS AUX DONNÉES — une interface par entité.
 *
 * C'est la SEULE porte d'entrée vers les données. Les pages et composants
 * n'y accèdent jamais directement : ils passent par les services
 * (`src/server/services`), qui appliquent le contrôle d'accès puis
 * appellent ces repositories.
 *
 * TODO: brancher BDD interne — écrire une implémentation de `Repositories`
 * (ex. `src/server/data/interne/`) et la sélectionner dans
 * `src/server/data/index.ts`. Rien d'autre à modifier.
 */
import type {
  ActionProjet,
  AffectationProjet,
  Arbitrage,
  Blocage,
  CategorieBudget,
  Cellule,
  DemandeChangement,
  DemandePassagePhase,
  DossierParcours,
  EvenementAudit,
  Id,
  Jalon,
  LigneBudget,
  Livrable,
  Lot,
  MeteoProjet,
  ModeleProjet,
  Notification,
  Portefeuille,
  Programme,
  Projet,
  ReponseTestSubjectif,
  Risque,
  SaisieTemps,
  Tache,
  TypeLivrable,
  Utilisateur,
  VersionLivrable,
} from "@/domain";

// -----------------------------------------------------------------------------
// Briques génériques
// -----------------------------------------------------------------------------

/**
 * Filtre déclaratif, champ par champ (ET logique entre les champs) :
 *  - champ scalaire  : valeur exacte, ou liste de valeurs acceptées (IN) ;
 *  - champ tableau   : contient au moins une des valeurs données.
 * Une liste vide ne correspond à rien (utile pour un périmètre vide).
 * Volontairement simple pour être traduisible en SQL (WHERE … IN …).
 */
export type Filtre<T> = {
  [K in keyof T]?: T[K] extends readonly (infer U)[] ? U | readonly U[] : T[K] | readonly T[K][];
};

export interface OptionsListe<T> {
  trierPar?: keyof T;
  ordre?: "asc" | "desc";
  limite?: number;
}

/** Données de création : l'id et l'horodatage sont attribués par le stockage. */
export type Creation<T> = Omit<T, "id" | "creeLe" | "modifieLe">;
export type Modification<T> = Partial<Creation<T>>;

export interface RepositoryLecture<T> {
  trouverParId(id: Id): Promise<T | null>;
  lister(filtre?: Filtre<T>, options?: OptionsListe<T>): Promise<T[]>;
  compter(filtre?: Filtre<T>): Promise<number>;
}

export interface RepositoryCreation<T> {
  creer(donnees: Creation<T>): Promise<T>;
}

export interface RepositoryModification<T> {
  /** Lève `EntiteIntrouvableError` si l'id n'existe pas. */
  modifier(id: Id, modifications: Modification<T>): Promise<T>;
}

/** Suppression PHYSIQUE : réservée aux entités sans valeur d'audit propre. */
export interface RepositorySuppression {
  supprimer(id: Id): Promise<void>;
}

type Crud<T> = RepositoryLecture<T> & RepositoryCreation<T> & RepositoryModification<T>;

export class EntiteIntrouvableError extends Error {
  constructor(
    public readonly entite: string,
    public readonly id: Id,
  ) {
    super(`${entite} introuvable : ${id}`);
    this.name = "EntiteIntrouvableError";
  }
}

// -----------------------------------------------------------------------------
// Utilisateurs & référentiels
// -----------------------------------------------------------------------------

export interface UtilisateurRepository extends Crud<Utilisateur> {
  trouverParEmail(email: string): Promise<Utilisateur | null>;
  /** TODO: brancher SSO interne — résolution de l'identité SSO. */
  trouverParIdExterne(idExterne: string): Promise<Utilisateur | null>;
}
export type CelluleRepository = Crud<Cellule>;
export type TypeLivrableRepository = Crud<TypeLivrable>;
export type CategorieBudgetRepository = Crud<CategorieBudget>;
export type ModeleProjetRepository = Crud<ModeleProjet>;

// -----------------------------------------------------------------------------
// Hiérarchie
// -----------------------------------------------------------------------------

export type PortefeuilleRepository = Crud<Portefeuille>;
export type ProgrammeRepository = Crud<Programme> & RepositorySuppression;
/** Pas de suppression physique : la suppression d'un projet est logique (`supprimeLe`). */
export type ProjetRepository = Crud<Projet>;
export type LotRepository = Crud<Lot> & RepositorySuppression;
export type TacheRepository = Crud<Tache> & RepositorySuppression;

// -----------------------------------------------------------------------------
// Opérationnel
// -----------------------------------------------------------------------------

export type AffectationProjetRepository = Crud<AffectationProjet> & RepositorySuppression;
export type SaisieTempsRepository = Crud<SaisieTemps> & RepositorySuppression;
export type BlocageRepository = Crud<Blocage>;
export type LivrableRepository = Crud<Livrable>;
/** Versions immuables : création et lecture uniquement. */
export type VersionLivrableRepository = RepositoryLecture<VersionLivrable> & {
  creer(donnees: Omit<VersionLivrable, "id">): Promise<VersionLivrable>;
};

// -----------------------------------------------------------------------------
// Administration projet
// -----------------------------------------------------------------------------

export type JalonRepository = Crud<Jalon> & RepositorySuppression;
export type LigneBudgetRepository = Crud<LigneBudget> & RepositorySuppression;
export type RisqueRepository = Crud<Risque>;
export type ActionProjetRepository = Crud<ActionProjet>;

/** Une météo publiée n'est plus modifiable. */
export type MeteoProjetRepository = RepositoryLecture<MeteoProjet> & {
  creer(donnees: Omit<MeteoProjet, "id">): Promise<MeteoProjet>;
  trouverParSemaine(projetId: Id, semaine: string): Promise<MeteoProjet | null>;
};

// -----------------------------------------------------------------------------
// Gouvernance
// -----------------------------------------------------------------------------

export type DemandePassagePhaseRepository = Crud<DemandePassagePhase>;
export type DemandeChangementRepository = Crud<DemandeChangement>;
export type ParcoursRepository = Crud<DossierParcours>;
export type ReponseTestSubjectifRepository = Crud<ReponseTestSubjectif> & RepositorySuppression;
/** Une décision d'arbitrage n'est jamais modifiée. */
export type ArbitrageRepository = RepositoryLecture<Arbitrage> & RepositoryCreation<Arbitrage>;

/** Ce que fournit l'appelant ; id, horodatage et hash sont calculés par le stockage. */
export type NouvelEvenementAudit = Omit<
  EvenementAudit,
  "id" | "horodatage" | "hash" | "hashPrecedent"
>;

/**
 * Journal d'audit IMMUABLE : ajout et lecture uniquement.
 * Il n'existe volontairement AUCUNE méthode de modification ou de suppression.
 * TODO: brancher BDD interne — table en INSERT seul (droits SQL sans
 * UPDATE/DELETE), idéalement sur un schéma dédié.
 */
export interface AuditRepository {
  ajouter(evenement: NouvelEvenementAudit): Promise<EvenementAudit>;
  lister(
    filtre?: Filtre<EvenementAudit>,
    options?: OptionsListe<EvenementAudit>,
  ): Promise<EvenementAudit[]>;
  /** Tous les événements dans l'ordre chronologique (vérification d'intégrité). */
  listerChronologique(): Promise<EvenementAudit[]>;
}

export type NotificationRepository = RepositoryLecture<Notification> & {
  creer(donnees: Omit<Notification, "id" | "creeLe" | "lue">): Promise<Notification>;
  marquerLue(id: Id): Promise<void>;
};

// -----------------------------------------------------------------------------
// Agrégat
// -----------------------------------------------------------------------------

export interface Repositories {
  utilisateurs: UtilisateurRepository;
  cellules: CelluleRepository;
  typesLivrable: TypeLivrableRepository;
  categoriesBudget: CategorieBudgetRepository;
  modelesProjet: ModeleProjetRepository;
  portefeuilles: PortefeuilleRepository;
  programmes: ProgrammeRepository;
  projets: ProjetRepository;
  lots: LotRepository;
  taches: TacheRepository;
  affectations: AffectationProjetRepository;
  saisiesTemps: SaisieTempsRepository;
  blocages: BlocageRepository;
  livrables: LivrableRepository;
  versionsLivrable: VersionLivrableRepository;
  jalons: JalonRepository;
  lignesBudget: LigneBudgetRepository;
  risques: RisqueRepository;
  actions: ActionProjetRepository;
  meteos: MeteoProjetRepository;
  demandesPassagePhase: DemandePassagePhaseRepository;
  demandesChangement: DemandeChangementRepository;
  parcours: ParcoursRepository;
  reponsesTestSubjectif: ReponseTestSubjectifRepository;
  arbitrages: ArbitrageRepository;
  audit: AuditRepository;
  notifications: NotificationRepository;
}
