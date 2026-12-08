/**
 * Modèle métier et calculs purs de l'étape 2 :
 * Frise chronologique parallèle (STB → CDC optionnel → Branche Admin / Branche Essais)
 * et Fiche descriptive progressive.
 */
import type { Centimes, DateHeureISO, DateISO, Id, Projet } from "./entities";
import {
  CONFIG_ORGANISATION,
  clonerSignatairesParDefaut,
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

export interface DonneesCCTP {
  version: number;
  redigeParId: Id | null;
  soumisLe: DateHeureISO | null;
  objetMarche: string;
  descriptionTechnique: string;
  clausesTechniques: string;
  delaisExecution: string;
  criteresAttribution: string;
  historiqueSA: CommentaireRelectureCCTP[];
}

export interface DonneesCCAP {
  redigeParId: Id | null;
  redigeLe: DateHeureISO | null;
  clausesAdministratives: string;
  penalitesRetard: string;
  modalitesPaiement: string;
  garantiesAssurances: string;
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

export interface DonneesProgrammeEssai {
  redigeParId: Id | null;
  redigeLe: DateHeureISO | null;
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
  /** Note entière 1..5 par id de QuestionTestSubjectif. */
  notes: Record<Id, number>;
  avisGeneral: string;
  pointsPositifs: string;
  pointsNegatifs: string;
  recommande: boolean;
  soumiseLe: DateHeureISO;
  creeLe: DateHeureISO;
  modifieLe: DateHeureISO;
}

export interface DonneesRapportEssai {
  finalise: boolean;
  finaliseParId: Id | null;
  finaliseLe: DateHeureISO | null;
  conclusion: string;
  recommandation: AvisRapportEssai;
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
      objetMarche: projet.nom,
      descriptionTechnique: "",
      clausesTechniques: "",
      delaisExecution: "",
      criteresAttribution: "",
      historiqueSA: [],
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
    programmeEssai: {
      redigeParId: null,
      redigeLe: null,
      objectifGeneral: "",
      protocole: "",
      conditionsEssai: "",
      testsObjectifs: [],
      questionsSubjectives: structuredClone(QUESTIONS_SUBJECTIVES_DEFAUT),
      campagneSubjectiveStatut: "NON_OUVERTE",
      campagneOuverteLe: null,
    },
    rapportEssai: {
      finalise: false,
      finaliseParId: null,
      finaliseLe: null,
      conclusion: "",
      recommandation: AvisRapportEssai.FAVORABLE_AVEC_RESERVES,
    },
  };
}

export function estPointNonRetourFinancement(parcours: Pick<DossierParcours, "statutAdmin" | "marche">): boolean {
  return parcours.statutAdmin === StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE || parcours.marche.acteEngagementSigne;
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
  const moyenneGlobale =
    notesValides.length > 0 ? Number((notesValides.reduce((s, x) => s + x, 0) / notesValides.length).toFixed(2)) : null;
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
