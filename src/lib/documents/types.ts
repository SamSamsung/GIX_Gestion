import type { TypeDocumentGenere } from "@/domain";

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
  signataires?: { lieuDate: string; titre: string; nom: string; fonction: string }[];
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
}
