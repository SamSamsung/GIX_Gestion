import type { CategorieEvaluation, TypeDocumentGenere } from "@/domain";

export interface ChampDocument {
  label: string;
  valeur: string;
}

export interface TableauDocument {
  entetes: string[];
  lignes: string[][];
}

export interface SectionDocument {
  titre: string;
  paragraphes?: string[];
  champs?: ChampDocument[];
  tableau?: TableauDocument;
}

export interface DonneesDocumentSTB {
  nomProjet: string;
  dateEmission: string;
  delai: string;
  priorite: string;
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

export interface DonneesDocumentCDC {
  nomProjet: string;
  objet: string;
  justificationBesoin: string;
  anneeNotificationMarche: string;
  modifications: { indiceDate: string; descriptif: string; partiesConcernees: string }[];
  documentsReference: string[];
  sigles: { sigle: string; signification: string }[];
  contexteBesoin: string;
  correspondants: string;
  rubriquesExigences: {
    titre: string;
    exigences: { priorite: "P" | "S"; description: string }[];
  }[];
  annexeSchemaDescription: string;
  annexeSchemaImageDataUrl: string | null;
  annexePlanningPhases: { titre: string; description: string }[];
  signataires?: SignataireDocumentExport[];
}

export interface SignataireDocumentExport {
  lieuDate: string;
  titre: string;
  nom: string;
  fonction: string;
}

/**
 * Bloc de contenu d'un document contractuel (CDC, CCTP, futur CCAP),
 * rendu à l'identique par l'aperçu web, le générateur `.odt` et le générateur `.pdf`.
 */
export type BlocContractuel =
  | { type: "paragraphe"; texte: string }
  /** Petit intertitre en gras (ex. « Poste 1 : »). */
  | { type: "intertitre"; texte: string }
  /** Liste à puces simple. */
  | { type: "puces"; elements: string[] }
  /** Ligne « Libellé : texte » avec libellé en gras (termes, phases, échéances…). */
  | { type: "libelle"; libelle: string; texte: string; puce?: boolean; retrait?: boolean }
  | { type: "exigence"; code: string; priorite: "P" | "S"; description: string }
  /** Tableau à bordures noires ; `largeurs` en fractions de la largeur utile (somme = 1). */
  | { type: "tableau"; entetes: string[]; largeurs: number[]; lignes: string[][]; lignesMin?: number }
  | { type: "image"; dataUrl: string; alt: string };

export interface SectionContractuelle {
  titre: string;
  blocs: BlocContractuel[];
  sousSections?: { titre: string; blocs: BlocContractuel[] }[];
}

/** Modèle commun des documents officiels à couverture, sommaire, sections numérotées et signataires. */
export interface DonneesDocumentContractuel {
  /** Intitulé du document en couverture (ex. « CAHIER DES CHARGES (CDC) »). */
  intitule: string;
  nomProjet: string;
  objet: string;
  justificationBesoin: string;
  anneeNotificationMarche: string;
  modifications: { indiceDate: string; descriptif: string; partiesConcernees: string }[];
  sections: SectionContractuelle[];
  mentionApprobation: string;
  signataires: SignataireDocumentExport[];
  /** Libellé du pied de page gauche (repli : `identite.piedDePageCellule`). */
  piedDePage?: string;
}

/** Fragment de texte du CCAP ; `manquant` = valeur à compléter (surlignée en jaune comme dans le modèle). */
export interface SegmentCCAP {
  t: string;
  manquant?: boolean;
  gras?: boolean;
  italique?: boolean;
}

export type BlocCCAP =
  | { type: "p"; segments: SegmentCCAP[]; retrait?: boolean; italique?: boolean }
  | { type: "puces"; items: SegmentCCAP[][] }
  | { type: "numeros"; items: SegmentCCAP[][] }
  /** Tableau à bordures fines ; `largeurs` en fractions (somme = 1) ; `alignDroite` = index des colonnes alignées à droite. */
  | {
      type: "tableau";
      entetes: string[] | null;
      largeurs: number[];
      lignes: string[][];
      alignDroite?: number[];
      derniereLigneGras?: boolean;
    }
  /** Ligne « non ☐  oui ☐ » de l'article 24. */
  | { type: "cases"; valeur: "oui" | "non" | null };

export interface SousArticleCCAP {
  numero: string;
  titre: string;
  blocs: BlocCCAP[];
}

export interface ArticleCCAP {
  numero: number;
  /** Identifiant d'ancre pour l'aperçu (« art-6 »). */
  id: string;
  titre: string;
  blocs: BlocCCAP[];
  sousArticles: SousArticleCCAP[];
}

/** CCAP valant acte d'engagement résolu (`CCAP_VALANT_BOULANGIX.odt`), rendu à l'identique en aperçu, ODT et PDF. */
export interface DonneesDocumentCCAP {
  numeroMarche: string;
  titreProjet: string;
  procedurePassation: string;
  annexes: { intitule: string; libelle: SegmentCCAP[] }[];
  articles: ArticleCCAP[];
}

/** Note d'évaluation affichée en étoiles (0 à 5) dans la Fiche Descriptive Produit. */
export interface EvaluationFdp {
  critere: string;
  /** Note arrondie à la demi-étoile (null = pas encore évalué). */
  note: number | null;
  commentaire: string;
}

/** Contenu résolu (auto-rempli + compléments) de la Fiche Descriptive Produit officielle. */
export interface DonneesDocumentFDP {
  photoDataUrl: string | null;
  identification: {
    nomMateriel: string;
    reference: string;
    version: string;
    categorie: string;
    numeroRapport: string;
  };
  statut: "VALIDE" | "SOUS_CONDITIONS" | "NON_RECOMMANDE" | "EN_EVALUATION";
  fabricant: { nom: string; pays: string; site: string; garantie: string; support: string };
  contact: {
    distributeur: string;
    site: string;
    nom: string;
    fonction: string;
    telephone: string;
    email: string;
  };
  domaines: string[];
  presentation: string;
  caracteristiques: string[];
  evaluations: EvaluationFdp[];
  prix: { montant: string; commentaire: string };
  pointsForts: string[];
  limites: string[];
  conditionsEmploi: string[];
  retourOperateurs: string;
  avisCellule: string;
  documents: { noticeUtilisateur: string; rapportEssais: string; autres: string[] };
  /** Date de dernière mise à jour automatique (jj/mm/aaaa). */
  misAJourLe: string;
}

/** Contenu du Programme d'Évaluation officiel (`PE_Modele_BOULANGIX.odt`). */
export interface DonneesDocumentPE {
  nomProjet: string;
  auteur: string;
  numeroDocument: string;
  titreEvaluation: string;
  evolutions: { edition: string; date: string; nature: string }[];
  nomProduit: string;
  photos: { dataUrl: string; nom: string; legende: string; principale: boolean }[];
  fabricant: string;
  referencesProduit: string;
  versionTestee: string;
  dateEssais: string;
  testeurs: string;
  destinatairesExternes: string[];
  destinatairesInternes: string[];
  referencesDoc: string[];
  abreviations: { sigle: string; signification: string }[];
  contexteGeneral: string;
  descriptionMateriel: string;
  objectifGeneral: string;
  configurations: { numero: string; produit: string; nom: string }[];
  criteresParCategorie: {
    categorie: CategorieEvaluation;
    libelle: string;
    titrePe: string;
    description: string;
    criteres: {
      intitule: string;
      methodologie: string;
      configuration: string;
      mesures: string;
      materielNecessaire: string;
    }[];
  }[];
  objectifsCalendaires: string;
  contraintesChronologiques: string;
  conventionPreuve: string;
  annexesTexte: string;
}

/** Rapport d'Évaluation (`RE_Modele_BOULANGIX.odt`), entièrement résolu (valeurs saisies ou automatiques). */
export interface DonneesDocumentRE {
  nomProjet: string;
  auteur: string;
  numeroDocument: string;
  titreEvaluation: string;
  evolutions: { edition: string; date: string; nature: string }[];
  nomProduit: string;
  photos: { dataUrl: string; nom: string; legende: string; principale: boolean }[];
  fabricant: string;
  referencesProduit: string;
  versionTestee: string;
  dateEssais: string;
  testeurs: string;
  destinatairesExternes: string[];
  destinatairesInternes: string[];
  referencesDoc: string[];
  abreviations: { sigle: string; signification: string }[];
  contexteGeneral: string;
  descriptionMateriel: string;
  introductionResultats: string;
  /** 6.x : une sous-partie par catégorie ayant au moins un critère (ou les 4 si aucun critère). */
  categories: {
    categorie: CategorieEvaluation;
    titre: string;
    colonneLibre: string;
    description: string;
    moyenne: number | null;
    criteres: {
      id: string;
      intitule: string;
      note: number | null;
      nbNotes: number;
      /** Détail des notes prises en compte dans la moyenne (note cellule seule, sinon notes des opérateurs). */
      notes: { cle: string; etiquette: string; note: number; couleur: string }[];
      /** Résumé des commentaires rédigé par la cellule (à terme proposé par une IA) ; vide si non rédigé. */
      resume: string;
      /** Tous les commentaires bruts (cellule puis opérateurs), chacun avec la couleur de son auteur. */
      commentaires: CommentaireRE[];
    }[];
  }[];
  /** Légende des couleurs des commentaires (uniquement les auteurs ayant commenté). */
  legendeCommentaires: { cle: string; libelle: string; couleur: string }[];
  texteFournisseur: string;
  fournisseur: { cle: "nom" | "adresse" | "contact" | "telephone" | "email" | "prixTTC"; libelle: string; valeur: string }[];
  comparatifMarche: string;
  comparatif: {
    sansMaterielActuel: boolean;
    materielActuel: string;
    lignes: { cle: string; libelle: string; actuel: number | null; nouveau: number | null; nouveauAuto: boolean }[];
  };
  synthese: { lignes: { cle: string; libelle: string; note: number | null; auto: boolean }[]; noteFinale: number | null };
  pointsForts: string[];
  limites: string[];
  preconisations: string;
  /** Décision choisie par la cellule ; `null` tant qu'aucune n'a été choisie (« En évaluation »). */
  decision: "FAVORABLE" | "FAVORABLE_AVEC_RESERVES" | "DEFAVORABLE" | null;
  justification: string;
  finalise: boolean;
  annexesTexte: string;
  nbRepondants: number;
}

/** Commentaire d'un critère dans le RE, coloré selon son auteur. */
export interface CommentaireRE {
  /** « cellule » ou identifiant du participant. */
  cle: string;
  /** Étiquette courte affichée devant le texte (« Cellule », trigramme). */
  etiquette: string;
  auteur: string;
  texte: string;
  couleur: string;
}

/** Synthèse et feuilles de la Fiche d'Évaluation (`FE_MODELE_BOULANGIX.ods` sans colonne ITEM). */
export interface DonneesDocumentFE {
  nomProjet: string;
  nomProduit: string;
  numeroDocument: string;
  dateGeneration: string;
  evaluateurs: {
    cle: string;
    onglet: string;
    trigramme: string;
    nom: string;
    estCellule: boolean;
    remarquesParCategorie: Partial<Record<CategorieEvaluation, string>>;
  }[];
  categories: {
    categorie: CategorieEvaluation;
    titreFe: string;
    moyenne: number | null;
    criteres: {
      id: string;
      intitule: string;
      noteCellule: number | null;
      notesParEvaluateur: (number | null)[];
      observationsParEvaluateur: string[];
      moyenne: number | null;
    }[];
  }[];
  moyenneGenerale: number | null;
  pyramide: {
    ergonomie: number | null;
    performance: number | null;
    robustesse: number | null;
  };
  nbRepondantsOperateurs: number;
  tauxRecommandation: number | null;
}

export interface DocumentModele {
  type: TypeDocumentGenere;
  celluleId?: string;
  titre: string;
  sousTitre: string;
  reference: string;
  dateGeneration: string;
  badgeStatut?: string;
  avertissement?: {
    variante: "info" | "attention" | "danger" | "succes";
    titre: string;
    texte: string;
  };
  metadonnees: ChampDocument[];
  sections: SectionDocument[];
  piedDePage: string;
  stbOfficiel?: DonneesDocumentSTB;
  cdcOfficiel?: DonneesDocumentCDC;
  /** Document contractuel générique (CCTP, futur CCAP). Le CDC est converti à la volée depuis `cdcOfficiel`. */
  contractuel?: DonneesDocumentContractuel;
  fdpOfficiel?: DonneesDocumentFDP;
  peOfficiel?: DonneesDocumentPE;
  feOfficiel?: DonneesDocumentFE;
  reOfficiel?: DonneesDocumentRE;
  ccapOfficiel?: DonneesDocumentCCAP;
}
