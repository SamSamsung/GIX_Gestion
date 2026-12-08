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

export interface DocumentModele {
  type: TypeDocumentGenere;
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
}
