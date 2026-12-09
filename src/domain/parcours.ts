/**
 * Modèle métier et calculs purs de l'étape 2 :
 * Frise chronologique parallèle (STB → CDC optionnel → Branche Admin / Branche Essais)
 * et Fiche descriptive progressive.
 */
import type { Centimes, DateHeureISO, DateISO, Id, Projet } from "./entities";
import {
  CONFIG_ORGANISATION,
  clonerSignatairesParDefaut,
  type ClauseDocument,
  type SignataireDocument,
} from "@/config/organisation";
import {
  AvisRapportEssai,
  StatutBrancheAdmin,
  StatutBrancheEssais,
  StatutTestObjectif,
} from "./enums";

export const DELAIS_STB = CONFIG_ORGANISATION.stb.delais;
export type DelaiSTB = string;

export const PRIORITES_STB: readonly string[] = CONFIG_ORGANISATION.stb.priorites.map((p) => p.code);
export type PrioriteSTB = string;

export const LIBELLE_PRIORITE_STB: Record<string, string> = Object.fromEntries(
  CONFIG_ORGANISATION.stb.priorites.map((p) => [p.code, p.libelle]),
);

export const DIVISIONS_STB = CONFIG_ORGANISATION.stb.divisions;

export const SPECIALITES_STB = CONFIG_ORGANISATION.stb.specialites;

export interface DonneesSTB {
  soumis: boolean;
  soumisParId: Id | null;
  soumisLe: DateHeureISO | null;
  dateEmission: DateISO | null;
  delai: DelaiSTB;
  priorite: PrioriteSTB;
  budget: string;
  division: string;
  specialite: string;
  poc: string;
  casUsage: string;
  contraintes: string;
  developpementP1: string;
  developpementP2: string;
  developpementP3: string;
  divers: string;
}

export type PrioriteExigenceCDC = "P" | "S";

export interface ModificationCDC {
  id: Id;
  indiceDate: string;
  descriptif: string;
  partiesConcernees: string;
}

export interface SigleCDC {
  id: Id;
  sigle: string;
  signification: string;
}

export interface ExigenceItemCDC {
  id: Id;
  priorite: PrioriteExigenceCDC;
  description: string;
}

export interface RubriqueExigenceCDC {
  id: Id;
  titre: string;
  exigences: ExigenceItemCDC[];
}

export interface PhasePlanningCDC {
  id: Id;
  titre: string;
  description: string;
}

export const AIDES_REDACTION_CDC = CONFIG_ORGANISATION.cdc.aidesRedaction;

export const PHASES_PLANNING_CDC_DEFAUT = CONFIG_ORGANISATION.cdc.phasesPlanningParDefaut;

export type SignataireCDC = SignataireDocument;
export const SIGNATAIRES_CDC_DEFAUT: readonly SignataireCDC[] = CONFIG_ORGANISATION.signatairesParDefaut;

/**
 * Formate le préfixe d'exigence en intégrant le nom de la rubrique (ex. `Exi_Authentification 1_1`).
 */
export function formaterCodeExigenceCdc(
  titreRubrique: string,
  indexRubrique: number,
  indexExigence: number,
): string {
  const nom = titreRubrique.trim().replace(/\s+/g, " ") || "item";
  return `Exi_${nom} ${indexRubrique + 1}_${indexExigence + 1}`;
}

export interface DonneesCDC {
  statut: "NON_DEMARRE" | "EN_COURS" | "FINALISE" | "NON_REQUIS";
  redigeParId: Id | null;
  derniereMajLe: DateHeureISO | null;
  objet: string;
  justificationBesoin: string;
  anneeNotificationMarche: string;
  modifications: ModificationCDC[];
  documentsReference: string;
  sigles: SigleCDC[];
  contexteBesoin: string;
  correspondants: string;
  rubriquesExigences: RubriqueExigenceCDC[];
  annexeSchemaDescription: string;
  annexeSchemaImageDataUrl: string | null;
  annexeSchemaImageNom: string | null;
  annexePlanningPhases: PhasePlanningCDC[];
  signataires: SignataireCDC[];
}

export interface CommentaireRelectureCCTP {
  id: Id;
  auteurId: Id;
  auteurNom: string;
  date: DateHeureISO;
  decision: "SOUMIS" | "MODIFICATIONS_DEMANDEES" | "VALIDE";
  commentaire: string;
  version: number;
}

export interface TermeCCTP {
  id: Id;
  terme: string;
  definition: string;
}

export interface EcheanceCCTP {
  id: Id;
  /** Jalon temporel libre choisi par l'utilisateur (ex. « T0 + 6 semaines »). */
  echeance: string;
  activite: string;
}

export interface PosteCCTP {
  id: Id;
  titre: string;
  echeances: EcheanceCCTP[];
}

export interface FournitureCCTP {
  id: Id;
  intitule: string;
  description: string;
}

/** Clause éditable : un texte d'introduction suivi de points à puces (un point par ligne). */
export interface ClauseCCTP {
  id: Id;
  texte: string;
  points: string;
}

export const AIDES_REDACTION_CCTP = CONFIG_ORGANISATION.cctp.aidesRedaction;

export interface DonneesCCTP {
  // Cycle de relecture Cellule ⇄ Section Administration
  version: number;
  redigeParId: Id | null;
  soumisLe: DateHeureISO | null;
  derniereMajLe: DateHeureISO | null;
  historiqueSA: CommentaireRelectureCCTP[];
  // Page de garde
  objet: string;
  justificationBesoin: string;
  anneeNotificationMarche: string;
  modifications: ModificationCDC[];
  // 2. Documents de référence (un par ligne)
  documentsReference: string;
  // 3. Terminologie, sigles et abréviations
  termes: TermeCCTP[];
  sigles: SigleCDC[];
  // 4. Contexte du besoin
  contexteBesoin: string;
  // 5. Parties prenantes
  pouvoirAdjudicateurNom: string;
  pouvoirAdjudicateurAdresse: string;
  titulaireSociete: string;
  titulaireAdresse: string;
  // 6. Correspondants
  correspondantAcheteur: string;
  correspondantTitulaire: string;
  // 7. Exigences techniques (même fonctionnement que le CDC)
  rubriquesExigences: RubriqueExigenceCDC[];
  // 8. Conditions d'exécution
  postes: PosteCCTP[];
  clauseFournitureBase: string;
  fournitures: FournitureCCTP[];
  // 9. SDMAQ
  sdmaq: ClauseCCTP[];
  // 10. Livraison
  livraisonReceveur: string;
  livraisonAdresse: string;
  livraisonVille: string;
  bordereauLivraison: ClauseCCTP;
  // 11. Conditions d'acceptation
  criteresAcceptation: ClauseCCTP;
  operationsVerification: ClauseCCTP;
  decisionsVerification: string;
  // 12. Garantie
  garantie: string;
  // 13. Annexes
  annexeSchemaDescription: string;
  annexeSchemaImageDataUrl: string | null;
  annexeSchemaImageNom: string | null;
  annexePlanningPhases: PhasePlanningCDC[];
  signataires: SignataireDocument[];
}

/** Champs saisis dans l'éditeur CCTP (hors cycle de relecture SA). */
export type ContenuCCTP = Omit<
  DonneesCCTP,
  "version" | "redigeParId" | "soumisLe" | "derniereMajLe" | "historiqueSA"
>;

export function clauseEditable(c: ClauseDocument): ClauseCCTP {
  return { id: c.id, texte: c.texte, points: c.points.join("\n") };
}

/** Points d'une clause (une ligne = un point), sans lignes vides. */
export function pointsClause(points: string): string[] {
  return points
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-•]\s*/, ""))
    .filter(Boolean);
}

/** Contenu par défaut d'un CCTP, alimenté par CONFIG_ORGANISATION.cctp. */
export function creerContenuCctpParDefaut(
  projet: { nom?: string; objectifs?: string; description?: string; dateFin?: string | null },
  celluleId?: string | null,
): ContenuCCTP {
  const cfg = CONFIG_ORGANISATION.cctp;
  return {
    objet: projet.objectifs || "",
    justificationBesoin: projet.description || "",
    anneeNotificationMarche: projet.dateFin ? projet.dateFin.slice(0, 4) : String(new Date().getFullYear()),
    modifications: [],
    documentsReference: "",
    termes: [],
    sigles: [],
    contexteBesoin: "",
    pouvoirAdjudicateurNom: cfg.pouvoirAdjudicateurParDefaut.nom,
    pouvoirAdjudicateurAdresse: cfg.pouvoirAdjudicateurParDefaut.adresse,
    titulaireSociete: "",
    titulaireAdresse: "",
    correspondantAcheteur: "",
    correspondantTitulaire: "",
    rubriquesExigences: [
      { id: "rub_1", titre: "", exigences: [{ id: "exi_1_1", priorite: "P", description: "" }] },
    ],
    postes: cfg.postesParDefaut.map((p) => ({ ...p, echeances: p.echeances.map((e) => ({ ...e })) })),
    clauseFournitureBase: cfg.clauseFournitureBase,
    fournitures: [],
    sdmaq: cfg.sdmaqParDefaut.map(clauseEditable),
    livraisonReceveur: cfg.livraisonParDefaut.receveur,
    livraisonAdresse: cfg.livraisonParDefaut.adresse,
    livraisonVille: cfg.livraisonParDefaut.ville,
    bordereauLivraison: clauseEditable(cfg.bordereauLivraisonParDefaut),
    criteresAcceptation: clauseEditable(cfg.criteresAcceptationParDefaut),
    operationsVerification: clauseEditable(cfg.operationsVerificationParDefaut),
    decisionsVerification: cfg.decisionsVerificationParDefaut,
    garantie: cfg.garantieParDefaut,
    annexeSchemaDescription: "",
    annexeSchemaImageDataUrl: null,
    annexeSchemaImageNom: null,
    annexePlanningPhases: cfg.phasesPlanningParDefaut.map((p) => ({ ...p })),
    signataires: clonerSignatairesParDefaut(celluleId),
  };
}

/**
 * Reprend dans le CCTP les informations déjà saisies dans le CDC
 * (seuls les champs non vides du CDC remplacent ceux du CCTP).
 */
export function importerCdcDansCctp<T extends ContenuCCTP>(cctp: T, cdc: DonneesCDC): T {
  const rubriques = cdc.rubriquesExigences
    .map((r) => ({
      ...r,
      exigences: r.exigences.filter((e) => e.description.trim()).map((e) => ({ ...e })),
    }))
    .filter((r) => r.titre.trim() || r.exigences.length > 0);
  const choisir = (cdcVal: string, actuel: string) => (cdcVal.trim() ? cdcVal : actuel);
  return {
    ...cctp,
    objet: choisir(cdc.objet, cctp.objet),
    justificationBesoin: choisir(cdc.justificationBesoin, cctp.justificationBesoin),
    anneeNotificationMarche: choisir(cdc.anneeNotificationMarche, cctp.anneeNotificationMarche),
    documentsReference: choisir(cdc.documentsReference, cctp.documentsReference),
    sigles: cdc.sigles.some((x) => x.sigle.trim()) ? cdc.sigles.map((x) => ({ ...x })) : cctp.sigles,
    contexteBesoin: choisir(cdc.contexteBesoin, cctp.contexteBesoin),
    rubriquesExigences: rubriques.length > 0 ? rubriques : cctp.rubriquesExigences,
    annexeSchemaDescription: choisir(cdc.annexeSchemaDescription, cctp.annexeSchemaDescription),
    annexeSchemaImageDataUrl: cdc.annexeSchemaImageDataUrl ?? cctp.annexeSchemaImageDataUrl,
    annexeSchemaImageNom: cdc.annexeSchemaImageDataUrl ? cdc.annexeSchemaImageNom : cctp.annexeSchemaImageNom,
    annexePlanningPhases:
      cdc.annexePlanningPhases.length > 0 ? cdc.annexePlanningPhases.map((p) => ({ ...p })) : cctp.annexePlanningPhases,
    signataires: cdc.signataires.length > 0 ? cdc.signataires.map((x) => ({ ...x })) : cctp.signataires,
  };
}

/** Le CCTP contient-il assez d'éléments pour être soumis à la Section Administration ? */
export function verifierCctpSoumettable(cctp: Pick<ContenuCCTP, "objet" | "rubriquesExigences">): string | null {
  if (cctp.objet.trim().length < 3) {
    return "Renseignez l'objet du CCTP avant de le soumettre à la Section Administration.";
  }
  const nbExigences = cctp.rubriquesExigences.reduce(
    (n, r) => n + r.exigences.filter((e) => e.description.trim().length >= 5).length,
    0,
  );
  if (nbExigences === 0) {
    return "Ajoutez au moins une exigence technique (§ 7) avant de soumettre le CCTP à la Section Administration.";
  }
  return null;
}

export interface DonneesCCAP {
  redigeParId: Id | null;
  redigeLe: DateHeureISO | null;
  /** Champs libres de l'ancien formulaire (conservés pour les dossiers existants). */
  clausesAdministratives: string;
  penalitesRetard: string;
  modalitesPaiement: string;
  garantiesAssurances: string;
  /** Saisies de la SA dans le CCAP valant acte d'engagement ; absent tant que le formulaire n'a pas été enregistré. */
  redaction?: ContenuCCAP;
}

/** Choix « non / oui » d'une case à cocher de l'article 24 (null = non renseigné). */
export type ChoixOuiNonCCAP = "oui" | "non" | null;

/** Listes à puces du CCAP : une ligne par puce ; vide = liste par défaut (CCTP ou modèle). */
export type CleListeCCAP = "prestations" | "resultats" | "cessionDroits" | "documentsTechniques" | "defautsCouverts";

export interface LigneEcheancierCCAP {
  id: Id;
  libelle: string;
  /** Montant HT en euros, tel que saisi (« 15 750,00 »). */
  montantHT: string;
}

export type UniteDelaiCCAP = "jours" | "semaines" | "mois";

/** Jalon contractuel (article 7.2) : « T0 + {delai} {unite} – {intitule} ». */
export interface JalonCCAP {
  id: Id;
  delai: string;
  unite: UniteDelaiCCAP;
  intitule: string;
}

export interface LigneLibreCCAP {
  id: Id;
  a: string;
  b: string;
}

/**
 * Contenu du CCAP saisi par la SA. Règle commune aux documents : un champ vide reprend la valeur
 * automatique (CCTP, marché, projet, configuration) ; un champ rempli la remplace.
 */
export interface ContenuCCAP {
  // Couverture & annexes
  titreProjet: string;
  /** Vide = procédure par défaut de la configuration. */
  procedurePassation: string;
  numeroMarche: string;
  titulaireSociete: string;
  devisNumero: string;
  devisDate: string;
  annexesSupplementaires: LigneLibreCCAP[];
  // 3. Facturation
  siret: string;
  codeServiceChorus: string;
  numeroEngagement: string;
  emailFactures: string;
  // 4. Documents contractuels
  documentsReference: string;
  ndaNumero: string;
  ndaDate: string;
  // 5. Définitions (vide = sigles et termes du CCTP)
  definitions: LigneLibreCCAP[];
  designationFournitures: string;
  // 6. Objet et montant
  designationProjet: string;
  beneficiaire: string;
  montantHT: string;
  montantTTC: string;
  // 7. Durée et jalons (vide = jalons repris du calendrier du CCTP)
  dureeMois: string;
  jalons: JalonCCAP[];
  // 8. Paiement
  echeancier: LigneEcheancierCCAP[];
  delaiPaiementJours: string;
  // 9. Livraison
  livraisonDestinataire: string;
  livraisonAdresse: string;
  // 11.3 Documentation
  documentsTechniquesProjet: string;
  // 15. Garantie
  garantieMois: string;
  delaiPriseEnChargeJours: string;
  delaiReparationJours: string;
  // 16. Pénalités
  penaliteTauxJour: string;
  penalitePlafond: string;
  delaiObservationsJours: string;
  tableauLibre: LigneLibreCCAP[];
  // 21. Nantissement
  nantissementContact: string;
  nantissementCourriel: string;
  // 24. Engagement et signatures
  avance: ChoixOuiNonCCAP;
  reconduction: ChoixOuiNonCCAP;
  titulaireSignataire: string;
  titulaireFonction: string;
  lieuDateTitulaire: string;
  lieuDateRPA: string;
  // Listes à puces
  listes: Partial<Record<CleListeCCAP, string>>;
}

export function creerContenuCCAPVide(): ContenuCCAP {
  return {
    titreProjet: "",
    procedurePassation: "",
    numeroMarche: "",
    titulaireSociete: "",
    devisNumero: "",
    devisDate: "",
    annexesSupplementaires: [],
    siret: "",
    codeServiceChorus: "",
    numeroEngagement: "",
    emailFactures: "",
    documentsReference: "",
    ndaNumero: "",
    ndaDate: "",
    definitions: [],
    designationFournitures: "",
    designationProjet: "",
    beneficiaire: "",
    montantHT: "",
    montantTTC: "",
    dureeMois: "",
    jalons: [],
    echeancier: [],
    delaiPaiementJours: "",
    livraisonDestinataire: "",
    livraisonAdresse: "",
    documentsTechniquesProjet: "",
    garantieMois: "",
    delaiPriseEnChargeJours: "",
    delaiReparationJours: "",
    penaliteTauxJour: "",
    penalitePlafond: "",
    delaiObservationsJours: "",
    tableauLibre: [],
    nantissementContact: "",
    nantissementCourriel: "",
    avance: null,
    reconduction: null,
    titulaireSignataire: "",
    titulaireFonction: "",
    lieuDateTitulaire: "",
    lieuDateRPA: "",
    listes: {},
  };
}

export interface DonneesMarche {
  depotValide: boolean;
  referenceMarche: string;
  dateDepot: DateISO | null;
  valideParId: Id | null;
  acteEngagementSigne: boolean;
  ccapSigneNomFichier: string | null;
  dateSignatureActe: DateISO | null;
  montantEngageCentimes: Centimes | null;
  signeDeposeParId: Id | null;
  signeDeposeLe: DateHeureISO | null;
  commentaireActe: string;
}

export interface CritereTestObjectif {
  id: Id;
  code: string;
  intitule: string;
  methode: string;
  cibleAttendue: string;
  resultatMesure: string;
  statut: StatutTestObjectif;
  commentaire: string;
  testeParId: Id | null;
  testeLe: DateHeureISO | null;
}

export interface QuestionTestSubjectif {
  id: Id;
  categorie: string;
  intitule: string;
  echelleMinLibelle: string;
  echelleMaxLibelle: string;
}

export type CategorieEvaluation = "INSTALLATION" | "ERGONOMIE" | "PERFORMANCE" | "ROBUSTESSE";

export const CATEGORIES_EVALUATION = CONFIG_ORGANISATION.pe.categories;

export const AIDES_REDACTION_PE = CONFIG_ORGANISATION.pe.aidesRedaction;

export interface CritereEvaluation {
  id: Id;
  categorie: CategorieEvaluation;
  intitule: string;
  methodologie: string;
  configuration: string;
  mesures: string;
  materielNecessaire: string;
}

export interface PhotoProduitPE {
  id: Id;
  dataUrl: string;
  nom: string;
  legende: string;
  principale: boolean;
}

export interface EvolutionPE {
  id: Id;
  edition: string;
  date: string;
  nature: string;
}

export interface ConfigurationPE {
  id: Id;
  numero: string;
  produit: string;
  nom: string;
}

export interface EvaluationCellule {
  /** Notes entières 1..5 indexées par id de CritereEvaluation (retirée = laissée aux opérateurs). */
  notes: Record<Id, number>;
  /** Observations par id de CritereEvaluation. */
  observations: Record<Id, string>;
  /** Remarques synthétiques par catégorie (Installation, Ergonomie, Performance, Robustesse). */
  remarquesParCategorie: Partial<Record<CategorieEvaluation, string>>;
  trigramme: string;
  modifieParId: Id | null;
  modifieLe: DateHeureISO | null;
}

export function creerEvaluationCelluleVide(): EvaluationCellule {
  return {
    notes: {},
    observations: {},
    remarquesParCategorie: {},
    trigramme: "CEL",
    modifieParId: null,
    modifieLe: null,
  };
}

export interface DonneesProgrammeEssai {
  redigeParId: Id | null;
  redigeLe: DateHeureISO | null;
  // Champs généraux PE (compatibles avec l'historique et le modèle officiel)
  auteur: string;
  numeroDocument: string;
  titreEvaluation: string;
  evolutions: EvolutionPE[];
  nomProduit: string;
  photos: PhotoProduitPE[];
  fabricant: string;
  referencesProduit: string;
  versionTestee: string;
  dateEssais: string;
  testeurs: string;
  destinatairesExternes: string;
  destinatairesInternes: string;
  referencesDoc: string;
  abreviations: SigleCDC[];
  contexteGeneral: string;
  descriptionMateriel: string;
  configurations: ConfigurationPE[];
  /** Critères unifiés PE -> FE classés sous les 4 catégories (Installation, Ergonomie, Performance, Robustesse). */
  criteres: CritereEvaluation[];
  objectifsCalendaires: string;
  contraintesChronologiques: string;
  conventionPreuve: string;
  annexesTexte: string;
  /** Évaluation consolidée de la cellule (chaque critère noté ici passe en lecture seule pour les opérateurs). */
  evaluationCellule: EvaluationCellule;
  // Champs hérités conservés pour la rétrocompatibilité
  objectifGeneral: string;
  protocole: string;
  conditionsEssai: string;
  testsObjectifs: CritereTestObjectif[];
  questionsSubjectives: QuestionTestSubjectif[];
  campagneSubjectiveStatut: "NON_OUVERTE" | "OUVERTE" | "CLOTUREE";
  campagneOuverteLe: DateHeureISO | null;
}

export interface ReponseTestSubjectif {
  id: Id;
  projetId: Id;
  participantId: Id;
  /** Note entière 1..5 par id de CritereEvaluation (ou QuestionTestSubjectif en repli). */
  notes: Record<Id, number>;
  /** Observations éventuelles par id de critère. */
  observations?: Record<Id, string>;
  /** Remarques éventuelles par catégorie. */
  remarquesParCategorie?: Partial<Record<CategorieEvaluation, string>>;
  trigramme?: string;
  avisGeneral: string;
  pointsPositifs: string;
  pointsNegatifs: string;
  recommande: boolean;
  soumiseLe: DateHeureISO;
  creeLe: DateHeureISO;
  modifieLe: DateHeureISO;
}

export function obtenirPhotoPrincipalePE(programme: Pick<DonneesProgrammeEssai, "photos">): PhotoProduitPE | null {
  const photos = programme.photos ?? [];
  if (photos.length === 0) return null;
  return photos.find((p) => p.principale) ?? photos[0] ?? null;
}

export function genererTrigramme(nom: string): string {
  const propre = nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .trim();
  if (!propre) return "OPE";
  const mots = propre.split(/\s+/).filter(Boolean);
  if (mots.length >= 2) {
    const p1 = mots[0]![0] ?? "";
    const p2 = mots[1]!.slice(0, 2);
    return (p1 + p2).toUpperCase().padEnd(3, "X").slice(0, 3);
  }
  return mots[0]!.slice(0, 3).toUpperCase().padEnd(3, "X");
}

/**
 * Répartit les critères du PE pour un opérateur : tout critère noté par la cellule passe en lecture seule.
 */
export function criteresPourOperateurs(
  programme: Pick<DonneesProgrammeEssai, "criteres" | "evaluationCellule">,
): { dejaEvaluesCellule: CritereEvaluation[]; aEvaluerOperateurs: CritereEvaluation[] } {
  const notesCellule = programme.evaluationCellule?.notes ?? {};
  const dejaEvaluesCellule: CritereEvaluation[] = [];
  const aEvaluerOperateurs: CritereEvaluation[] = [];
  for (const c of programme.criteres ?? []) {
    const n = notesCellule[c.id];
    if (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5) {
      dejaEvaluesCellule.push(c);
    } else {
      aEvaluerOperateurs.push(c);
    }
  }
  return { dejaEvaluesCellule, aEvaluerOperateurs };
}

/** Clés des lignes du tableau de la partie 9 (analyse comparative) du Rapport d'Évaluation. */
export type CleComparatifRE = "INSTALLATION" | "ERGONOMIE" | "PERFORMANCE" | "ROBUSTESSE" | "COUT";
/** Clés des lignes du tableau de la partie 10 (synthèse des notes sur 10). */
export type CleSyntheseRE = CategorieEvaluation | "GARANTIE_MCO" | "QUALITE_PRIX";
/** Niveau de l'échelle de la partie 9 : de -2 (très insuffisant) à +2 (très bon). */
export type NiveauComparatifRE = -2 | -1 | 0 | 1 | 2;

export interface FournisseurRE {
  nom: string;
  adresse: string;
  contact: string;
  telephone: string;
  email: string;
  prixTTC: string;
}

/**
 * Rédaction du Rapport d'Évaluation (`RE_Modele_BOULANGIX.odt`).
 * Règle commune aux fiches : un champ vide reprend automatiquement la valeur du PE,
 * des résultats des tests (FE) ou du marché ; un champ saisi la remplace.
 */
export interface ContenuRapportEssai {
  auteur: string;
  numeroDocument: string;
  titreEvaluation: string;
  evolutions: EvolutionPE[];
  nomProduit: string;
  fabricant: string;
  referencesProduit: string;
  versionTestee: string;
  dateEssais: string;
  testeurs: string;
  destinatairesExternes: string;
  destinatairesInternes: string;
  referencesDoc: string;
  abreviations: SigleCDC[];
  contexteGeneral: string;
  descriptionMateriel: string;
  /** 6. Introduction des résultats détaillés. */
  introductionResultats: string;
  /** 6.x Description des résultats par catégorie. */
  descriptionsCategories: Partial<Record<CategorieEvaluation, string>>;
  /** 6.x Commentaire / mesure saisi par critère (remplace la synthèse des observations). */
  commentairesCriteres: Record<Id, string>;
  /** 7. Fournisseur / Coût / MCO. */
  texteFournisseur: string;
  fournisseur: FournisseurRE;
  /** 8. Comparatif marché/prix. */
  comparatifMarche: string;
  /** 9. Analyse comparative. */
  sansMaterielActuel: boolean;
  /** Vrai dès que la cellule a choisi une décision (partie 11) ; sinon le RE et la FDP restent « En évaluation ». */
  decisionChoisie?: boolean;
  materielActuel: string;
  comparatif: Partial<Record<CleComparatifRE, { actuel: NiveauComparatifRE | null; nouveau: NiveauComparatifRE | null }>>;
  /** 10. Notes sur 10 saisies (les catégories vides reprennent la moyenne FE × 2). */
  notesSynthese: Partial<Record<CleSyntheseRE, number | null>>;
  /** 11. Conclusion (la décision et sa justification restent `recommandation` et `conclusion`). */
  pointsForts: string;
  limites: string;
  preconisations: string;
  /** 12. Annexes. */
  annexesTexte: string;
}

export function creerContenuRapportVide(): ContenuRapportEssai {
  return {
    auteur: "",
    numeroDocument: "",
    titreEvaluation: "",
    evolutions: [],
    nomProduit: "",
    fabricant: "",
    referencesProduit: "",
    versionTestee: "",
    dateEssais: "",
    testeurs: "",
    destinatairesExternes: "",
    destinatairesInternes: "",
    referencesDoc: "",
    abreviations: [],
    contexteGeneral: "",
    descriptionMateriel: "",
    introductionResultats: "",
    descriptionsCategories: {},
    commentairesCriteres: {},
    texteFournisseur: "",
    fournisseur: { nom: "", adresse: "", contact: "", telephone: "", email: "", prixTTC: "" },
    comparatifMarche: "",
    sansMaterielActuel: false,
    materielActuel: "",
    comparatif: {},
    notesSynthese: {},
    pointsForts: "",
    limites: "",
    preconisations: "",
    annexesTexte: "",
  };
}

export interface DonneesRapportEssai {
  finalise: boolean;
  finaliseParId: Id | null;
  finaliseLe: DateHeureISO | null;
  /** Justification de la décision (partie 11 du RE). */
  conclusion: string;
  /** Décision : Validé / Validé sous conditions / Non recommandé. */
  recommandation: AvisRapportEssai;
  /** Rédaction du rapport (absente tant que la cellule n'a rien saisi : tout est alors automatique). */
  redaction?: ContenuRapportEssai;
}

export type StatutFicheProduit = "VALIDE" | "SOUS_CONDITIONS" | "NON_RECOMMANDE" | "EN_EVALUATION";

export interface NoteEvaluationFDP {
  /** Note manuelle de 1 à 5 (null = calcul automatique depuis les essais). */
  note: number | null;
  commentaire: string;
}

/**
 * Compléments saisis par la cellule sur la Fiche Descriptive Produit.
 * Règle : un champ vide est remplacé automatiquement par les informations des autres fiches
 * (STB, CDC, CCTP, marché, essais) ; les listes saisies s'ajoutent aux éléments automatiques.
 */
export interface DonneesFicheDescriptive {
  redigeParId: Id | null;
  derniereMajLe: DateHeureISO | null;
  photoDataUrl: string | null;
  photoNom: string | null;
  nomMateriel: string;
  reference: string;
  version: string;
  categorie: string;
  /** Vide = statut déduit de la recommandation du rapport d'essai. */
  statut: "" | StatutFicheProduit;
  fabricantNom: string;
  fabricantPays: string;
  fabricantSite: string;
  fabricantGarantie: string;
  fabricantSupport: string;
  contactDistributeur: string;
  contactSite: string;
  contactNom: string;
  contactFonction: string;
  contactTelephone: string;
  contactEmail: string;
  domaines: string;
  presentation: string;
  caracteristiques: string;
  ergonomie: NoteEvaluationFDP;
  robustesse: NoteEvaluationFDP;
  performances: NoteEvaluationFDP;
  prix: string;
  prixCommentaire: string;
  pointsForts: string;
  limites: string;
  conditionsEmploi: string;
  retourOperateurs: string;
  avisCellule: string;
  noticeUtilisateur: string;
  autresDocuments: string;
}

export function creerFicheDescriptiveVide(): DonneesFicheDescriptive {
  return {
    redigeParId: null,
    derniereMajLe: null,
    photoDataUrl: null,
    photoNom: null,
    nomMateriel: "",
    reference: "",
    version: "",
    categorie: "",
    statut: "",
    fabricantNom: "",
    fabricantPays: "",
    fabricantSite: "",
    fabricantGarantie: "",
    fabricantSupport: "",
    contactDistributeur: "",
    contactSite: "",
    contactNom: "",
    contactFonction: "",
    contactTelephone: "",
    contactEmail: "",
    domaines: "",
    presentation: "",
    caracteristiques: "",
    ergonomie: { note: null, commentaire: "" },
    robustesse: { note: null, commentaire: "" },
    performances: { note: null, commentaire: "" },
    prix: "",
    prixCommentaire: "",
    pointsForts: "",
    limites: "",
    conditionsEmploi: "",
    retourOperateurs: "",
    avisCellule: "",
    noticeUtilisateur: "",
    autresDocuments: "",
  };
}

export interface DossierParcours {
  id: Id;
  projetId: Id;
  stb: DonneesSTB;
  cdc: DonneesCDC;
  statutAdmin: StatutBrancheAdmin;
  cctp: DonneesCCTP;
  ccap: DonneesCCAP;
  marche: DonneesMarche;
  statutEssais: StatutBrancheEssais;
  programmeEssai: DonneesProgrammeEssai;
  rapportEssai: DonneesRapportEssai;
  ficheDescriptive: DonneesFicheDescriptive;
  creeLe: DateHeureISO;
  modifieLe: DateHeureISO;
}

// TODO: remplacer par les questions exactes du test subjectif fournies ultérieurement.
export const QUESTIONS_SUBJECTIVES_DEFAUT: QuestionTestSubjectif[] = [
  {
    id: "q_ergonomie",
    categorie: "Ergonomie",
    intitule: "Prise en main et facilité d'utilisation au poste de travail",
    echelleMinLibelle: "Très difficile",
    echelleMaxLibelle: "Très intuitive",
  },
  {
    id: "q_adequation",
    categorie: "Adéquation métier",
    intitule: "Réponse concrète au besoin opérationnel exprimé",
    echelleMinLibelle: "Inadaptée",
    echelleMaxLibelle: "Parfaitement adaptée",
  },
  {
    id: "q_fiabilite",
    categorie: "Fiabilité",
    intitule: "Stabilité et qualité d'exécution constatées pendant l'essai",
    echelleMinLibelle: "Instable",
    echelleMaxLibelle: "Très fiable",
  },
  {
    id: "q_gain",
    categorie: "Performance terrain",
    intitule: "Gain de temps ou de confort apporté dans le travail quotidien",
    echelleMinLibelle: "Aucun gain",
    echelleMaxLibelle: "Gain majeur",
  },
  {
    id: "q_deploiement",
    categorie: "Déploiement",
    intitule: "Préparation des utilisateurs à une mise en service généralisée",
    echelleMinLibelle: "Prématuré",
    echelleMaxLibelle: "Prêt à déployer",
  },
];

export function creerProgrammeEssaiInitial(
  projet: Pick<Partial<Projet>, "nom" | "description" | "objectifs"> = {},
): DonneesProgrammeEssai {
  return {
    redigeParId: null,
    redigeLe: null,
    auteur: "",
    numeroDocument: "",
    titreEvaluation: projet.objectifs || "",
    evolutions: [{ id: "ev_1", edition: "01", date: "", nature: "Édition originale" }],
    nomProduit: projet.nom || "",
    photos: [],
    fabricant: "",
    referencesProduit: "",
    versionTestee: "",
    dateEssais: "",
    testeurs: "",
    destinatairesExternes: "",
    destinatairesInternes: "",
    referencesDoc: "",
    abreviations: [],
    contexteGeneral: "",
    descriptionMateriel: projet.description || "",
    configurations: [],
    criteres: [],
    objectifsCalendaires: "",
    contraintesChronologiques: "",
    conventionPreuve: "",
    annexesTexte: "",
    evaluationCellule: creerEvaluationCelluleVide(),
    objectifGeneral: "",
    protocole: "",
    conditionsEssai: "",
    testsObjectifs: [],
    questionsSubjectives: structuredClone(QUESTIONS_SUBJECTIVES_DEFAUT),
    campagneSubjectiveStatut: "NON_OUVERTE",
    campagneOuverteLe: null,
  };
}

export function creerDossierParcoursInitial(
  projet: Pick<
    Projet,
    "id" | "nom" | "description" | "objectifs" | "beneficiaires" | "perimetre" | "dateFin" | "budgetTotal"
  > & { celluleId?: string },
): Omit<DossierParcours, "id" | "creeLe" | "modifieLe"> {
  return {
    projetId: projet.id,
    stb: {
      soumis: false,
      soumisParId: null,
      soumisLe: null,
      dateEmission: null,
      delai: CONFIG_ORGANISATION.stb.delaiParDefaut,
      priorite: CONFIG_ORGANISATION.stb.prioriteParDefaut,
      budget: projet.budgetTotal ? `${Math.round(projet.budgetTotal / 100).toLocaleString("fr-FR")} €` : "",
      division: "",
      specialite: "",
      poc: "",
      casUsage: projet.objectifs || projet.description || "",
      contraintes: "",
      developpementP1: "",
      developpementP2: "",
      developpementP3: "",
      divers: "",
    },
    cdc: {
      statut: "NON_DEMARRE",
      redigeParId: null,
      derniereMajLe: null,
      objet: projet.objectifs || projet.perimetre || "",
      justificationBesoin: projet.description || "",
      anneeNotificationMarche: projet.dateFin ? projet.dateFin.slice(0, 4) : String(new Date().getFullYear()),
      modifications: [],
      documentsReference: "",
      sigles: [],
      contexteBesoin: "",
      correspondants: "",
      rubriquesExigences: [
        {
          id: "rub_1",
          titre: "",
          exigences: [{ id: "exi_1_1", priorite: "P", description: "" }],
        },
      ],
      annexeSchemaDescription: "",
      annexeSchemaImageDataUrl: null,
      annexeSchemaImageNom: null,
      annexePlanningPhases: PHASES_PLANNING_CDC_DEFAUT.map((p) => ({ ...p })),
      signataires: clonerSignatairesParDefaut(projet.celluleId),
    },
    statutAdmin: StatutBrancheAdmin.NON_DEMARREE,
    cctp: {
      version: 0,
      redigeParId: null,
      soumisLe: null,
      derniereMajLe: null,
      historiqueSA: [],
      ...creerContenuCctpParDefaut(projet, projet.celluleId),
    },
    ccap: {
      redigeParId: null,
      redigeLe: null,
      clausesAdministratives: "",
      penalitesRetard: "",
      modalitesPaiement: "",
      garantiesAssurances: "",
    },
    marche: {
      depotValide: false,
      referenceMarche: "",
      dateDepot: null,
      valideParId: null,
      acteEngagementSigne: false,
      ccapSigneNomFichier: null,
      dateSignatureActe: null,
      montantEngageCentimes: projet.budgetTotal ?? null,
      signeDeposeParId: null,
      signeDeposeLe: null,
      commentaireActe: "",
    },
    statutEssais: StatutBrancheEssais.NON_DEMARREE,
    programmeEssai: creerProgrammeEssaiInitial(projet),
    rapportEssai: {
      finalise: false,
      finaliseParId: null,
      finaliseLe: null,
      conclusion: "",
      recommandation: AvisRapportEssai.FAVORABLE_AVEC_RESERVES,
    },
    ficheDescriptive: creerFicheDescriptiveVide(),
  };
}

export function estPointNonRetourFinancement(parcours: Pick<DossierParcours, "statutAdmin" | "marche">): boolean {
  return parcours.statutAdmin === StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE || parcours.marche.acteEngagementSigne;
}

export interface SyntheseCritereFE {
  id: Id;
  categorie: CategorieEvaluation;
  intitule: string;
  noteCellule: number | null;
  observationCellule: string;
  notesOperateurs: {
    participantId: Id;
    nom: string;
    trigramme: string;
    note: number | null;
    observation: string;
  }[];
  nbNotes: number;
  moyenne: number | null;
}

export interface SyntheseCategorieFE {
  categorie: CategorieEvaluation;
  libelle: string;
  titreFe: string;
  criteres: SyntheseCritereFE[];
  moyenne: number | null;
  nbCriteres: number;
  nbCriteresNotes: number;
  nbNotesCellule: number;
}

export interface SyntheseFE {
  categories: SyntheseCategorieFE[];
  moyenneGenerale: number | null;
  pyramide: {
    ergonomie: number | null;
    performance: number | null;
    robustesse: number | null;
  };
  nbCriteresTotal: number;
  nbCriteresNotesCellule: number;
  nbCriteresRestantsOperateurs: number;
  nbRepondantsOperateurs: number;
  tauxRecommandation: number | null;
}

export function calculerSyntheseFE(
  programme: DonneesProgrammeEssai,
  reponses: readonly ReponseTestSubjectif[],
  nomsParticipants: ReadonlyMap<string, string> = new Map(),
): SyntheseFE {
  const criteres = programme.criteres ?? [];
  const evalCellule = programme.evaluationCellule ?? creerEvaluationCelluleVide();

  // Comme dans le classeur FE (AVERAGEIF / AVERAGE en cascade), les moyennes sont calculées sur les
  // valeurs exactes et arrondies à 2 décimales une seule fois, à l'affichage : pas d'arrondi cumulé.
  const arrondi2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;
  const moyennesExactes = new Map<string, number | null>();
  const criteresResolus: SyntheseCritereFE[] = criteres.map((c) => {
    const rawCellule = evalCellule.notes?.[c.id];
    const noteCellule =
      typeof rawCellule === "number" && Number.isInteger(rawCellule) && rawCellule >= 1 && rawCellule <= 5
        ? rawCellule
        : null;
    const observationCellule = (evalCellule.observations?.[c.id] ?? "").trim();

    const notesOperateurs = reponses.map((r) => {
      const nom = nomsParticipants.get(r.participantId) ?? r.participantId;
      const trigramme = (r.trigramme ?? "").trim() || genererTrigramme(nom);
      const rawOp = r.notes?.[c.id];
      const note =
        noteCellule === null && typeof rawOp === "number" && Number.isInteger(rawOp) && rawOp >= 1 && rawOp <= 5
          ? rawOp
          : null;
      const observation = (r.observations?.[c.id] ?? "").trim();
      return { participantId: r.participantId, nom, trigramme, note, observation };
    });

    const toutesNotes: number[] = [];
    if (noteCellule !== null) toutesNotes.push(noteCellule);
    for (const no of notesOperateurs) {
      if (no.note !== null) toutesNotes.push(no.note);
    }

    const moyenneExacte = toutesNotes.length > 0 ? toutesNotes.reduce((s, x) => s + x, 0) / toutesNotes.length : null;
    moyennesExactes.set(c.id, moyenneExacte);
    const moyenne = moyenneExacte !== null ? arrondi2(moyenneExacte) : null;

    return {
      id: c.id,
      categorie: c.categorie,
      intitule: c.intitule,
      noteCellule,
      observationCellule,
      notesOperateurs,
      nbNotes: toutesNotes.length,
      moyenne,
    };
  });

  const moyennesExactesCat = new Map<string, number | null>();
  const categories: SyntheseCategorieFE[] = CATEGORIES_EVALUATION.map((cat) => {
    const liste = criteresResolus.filter((c) => c.categorie === cat.id);
    const moyennesValides = liste.map((c) => moyennesExactes.get(c.id) ?? null).filter((m): m is number => m !== null);
    const moyenneExacte =
      moyennesValides.length > 0 ? moyennesValides.reduce((s, x) => s + x, 0) / moyennesValides.length : null;
    moyennesExactesCat.set(cat.id, moyenneExacte);
    const moyenne = moyenneExacte !== null ? arrondi2(moyenneExacte) : null;
    return {
      categorie: cat.id,
      libelle: cat.libelle,
      titreFe: cat.titreFe,
      criteres: liste,
      moyenne,
      nbCriteres: liste.length,
      nbCriteresNotes: moyennesValides.length,
      nbNotesCellule: liste.filter((c) => c.noteCellule !== null).length,
    };
  });

  const moyCats = categories.map((c) => moyennesExactesCat.get(c.categorie) ?? null).filter((m): m is number => m !== null);
  const moyenneGenerale = moyCats.length > 0 ? arrondi2(moyCats.reduce((s, x) => s + x, 0) / moyCats.length) : null;

  const moyCat = (id: CategorieEvaluation) => categories.find((c) => c.categorie === id)?.moyenne ?? null;
  const nbCriteresNotesCellule = criteresResolus.filter((c) => c.noteCellule !== null).length;
  const nbRepondantsOperateurs = reponses.length;
  const tauxRecommandation =
    nbRepondantsOperateurs > 0
      ? Math.round((reponses.filter((r) => r.recommande).length / nbRepondantsOperateurs) * 100)
      : null;

  return {
    categories,
    moyenneGenerale,
    pyramide: {
      ergonomie: moyCat("ERGONOMIE"),
      performance: moyCat("PERFORMANCE"),
      robustesse: moyCat("ROBUSTESSE"),
    },
    nbCriteresTotal: criteres.length,
    nbCriteresNotesCellule,
    nbCriteresRestantsOperateurs: criteres.length - nbCriteresNotesCellule,
    nbRepondantsOperateurs,
    tauxRecommandation,
  };
}

export interface SyntheseEssais {
  objectifs: {
    total: number;
    testes: number;
    conformes: number;
    nonConformes: number;
    nonApplicables: number;
    tauxConformite: number | null;
  };
  subjectifs: {
    nbRepondants: number;
    moyenneGlobale: number | null;
    tauxRecommandation: number | null;
    parQuestion: {
      id: Id;
      categorie: string;
      intitule: string;
      moyenne: number | null;
      nbNotes: number;
    }[];
  };
}

export function calculerSyntheseEssais(
  programme: DonneesProgrammeEssai,
  reponses: readonly ReponseTestSubjectif[],
): SyntheseEssais {
  const tests = programme.testsObjectifs;
  const conformes = tests.filter((t) => t.statut === StatutTestObjectif.CONFORME).length;
  const nonConformes = tests.filter((t) => t.statut === StatutTestObjectif.NON_CONFORME).length;
  const nonApplicables = tests.filter((t) => t.statut === StatutTestObjectif.NON_APPLICABLE).length;
  const evalues = conformes + nonConformes;
  const testes = tests.filter((t) => t.statut !== StatutTestObjectif.NON_TESTE).length;

  const parQuestion = programme.questionsSubjectives.map((q) => {
    const notes = reponses
      .map((r) => r.notes[q.id])
      .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
    const moyenne = notes.length > 0 ? Number((notes.reduce((s, x) => s + x, 0) / notes.length).toFixed(2)) : null;
    return { id: q.id, categorie: q.categorie, intitule: q.intitule, moyenne, nbNotes: notes.length };
  });

  const notesValides = parQuestion.map((q) => q.moyenne).filter((m): m is number => m !== null);
  let moyenneGlobale =
    notesValides.length > 0 ? Number((notesValides.reduce((s, x) => s + x, 0) / notesValides.length).toFixed(2)) : null;

  if (moyenneGlobale === null && (programme.criteres?.length ?? 0) > 0) {
    moyenneGlobale = calculerSyntheseFE(programme, reponses).moyenneGenerale;
  }

  const nbRepondants = reponses.length;
  const tauxRecommandation =
    nbRepondants > 0 ? Math.round((reponses.filter((r) => r.recommande).length / nbRepondants) * 100) : null;

  return {
    objectifs: {
      total: tests.length,
      testes,
      conformes,
      nonConformes,
      nonApplicables,
      tauxConformite: evalues > 0 ? Math.round((conformes / evalues) * 100) : null,
    },
    subjectifs: {
      nbRepondants,
      moyenneGlobale,
      tauxRecommandation,
      parQuestion,
    },
  };
}

export function calculerCompletionFicheDescriptive(
  projet: Pick<Projet, "objectifs" | "perimetre" | "dateDebut" | "budgetTotal">,
  parcours: DossierParcours,
): {
  pourcentage: number;
  sectionsCompletes: number;
  sectionsTotal: number;
  details: { libelle: string; complete: boolean }[];
} {
  const details = [
    { libelle: "Besoin STB", complete: parcours.stb.soumis || parcours.stb.casUsage.trim().length > 0 },
    { libelle: "Cadrage projet", complete: projet.objectifs.trim().length > 0 && projet.perimetre.trim().length > 0 },
    { libelle: "Cahier des charges", complete: parcours.cdc.statut === "FINALISE" || parcours.cdc.statut === "NON_REQUIS" },
    {
      libelle: "CCTP validé par la SA",
      complete:
        parcours.statutAdmin === StatutBrancheAdmin.CCTP_VALIDE ||
        parcours.statutAdmin === StatutBrancheAdmin.CCAP_REDIGE ||
        parcours.statutAdmin === StatutBrancheAdmin.MARCHE_DEPOSE ||
        parcours.statutAdmin === StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE,
    },
    { libelle: "Acte d'engagement (CCAP signé)", complete: estPointNonRetourFinancement(parcours) },
    { libelle: "Programme & Rapport d'essai", complete: parcours.rapportEssai.finalise },
  ];
  const sectionsCompletes = details.filter((d) => d.complete).length;
  const sectionsTotal = details.length;
  return {
    pourcentage: Math.round((sectionsCompletes / sectionsTotal) * 100),
    sectionsCompletes,
    sectionsTotal,
    details,
  };
}
