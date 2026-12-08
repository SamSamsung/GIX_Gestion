/**
 * Énumérations du domaine.
 * Implémentées en objets `as const` + types union (pas d'`enum` TS) :
 * sérialisables en JSON, compatibles avec n'importe quelle BDD.
 */

const valeurs = <T extends Record<string, string>>(o: T) => Object.values(o) as T[keyof T][];

// --- Rôles applicatifs -------------------------------------------------------
export const Role = {
  PORTEUR_PROJET: "PORTEUR_PROJET",
  MEMBRE_CELLULE: "MEMBRE_CELLULE",
  SUIVEUR_PROJET: "SUIVEUR_PROJET",
  CHEF_CELLULE: "CHEF_CELLULE",
  SERVICE_ADMINISTRATIF: "SERVICE_ADMINISTRATIF",
  CHEF_DEPARTEMENT: "CHEF_DEPARTEMENT",
} as const;
export type Role = (typeof Role)[keyof typeof Role];
export const ROLES = valeurs(Role);

export const LIBELLE_ROLE: Record<Role, string> = {
  PORTEUR_PROJET: "Porteur de projet (opérateur)",
  MEMBRE_CELLULE: "Membre de cellule",
  SUIVEUR_PROJET: "Suiveur de projet",
  CHEF_CELLULE: "Chef de cellule",
  SERVICE_ADMINISTRATIF: "Service administratif",
  CHEF_DEPARTEMENT: "Chef de département",
};

// --- Cycle de vie projet -----------------------------------------------------
export const Phase = {
  INITIALISATION: "INITIALISATION",
  CADRAGE: "CADRAGE",
  PLANIFICATION: "PLANIFICATION",
  EXECUTION: "EXECUTION",
  CLOTURE: "CLOTURE",
} as const;
export type Phase = (typeof Phase)[keyof typeof Phase];

/** Statut administratif du projet, orthogonal à la phase. */
export const StatutProjet = {
  ACTIF: "ACTIF",
  SUSPENDU: "SUSPENDU", // décision d'arbitrage
  ARCHIVE: "ARCHIVE", // après validation de la clôture
} as const;
export type StatutProjet = (typeof StatutProjet)[keyof typeof StatutProjet];

// --- Météo -------------------------------------------------------------------
export const Meteo = {
  VERT: "VERT",
  ORANGE: "ORANGE",
  ROUGE: "ROUGE",
} as const;
export type Meteo = (typeof Meteo)[keyof typeof Meteo];

// --- Tâches ------------------------------------------------------------------
export const StatutTache = {
  A_FAIRE: "A_FAIRE",
  EN_COURS: "EN_COURS",
  BLOQUEE: "BLOQUEE",
  EN_REVUE: "EN_REVUE",
  TERMINEE: "TERMINEE",
} as const;
export type StatutTache = (typeof StatutTache)[keyof typeof StatutTache];

export const StatutBlocage = {
  OUVERT: "OUVERT",
  RESOLU: "RESOLU",
} as const;
export type StatutBlocage = (typeof StatutBlocage)[keyof typeof StatutBlocage];

// --- Livrables ---------------------------------------------------------------
export const StatutLivrable = {
  ATTENDU: "ATTENDU", // créé (souvent par le modèle), pas encore déposé
  DEPOSE: "DEPOSE", // en attente de validation
  VALIDE: "VALIDE",
  REJETE: "REJETE", // à redéposer
} as const;
export type StatutLivrable = (typeof StatutLivrable)[keyof typeof StatutLivrable];

// --- Risques & actions -------------------------------------------------------
/** Échelle 1..4 pour probabilité et impact ; criticité = probabilité × impact. */
export type Niveau = 1 | 2 | 3 | 4;

export const StatutRisque = {
  OUVERT: "OUVERT",
  EN_TRAITEMENT: "EN_TRAITEMENT",
  CLOS: "CLOS",
} as const;
export type StatutRisque = (typeof StatutRisque)[keyof typeof StatutRisque];

export const StatutAction = {
  A_FAIRE: "A_FAIRE",
  EN_COURS: "EN_COURS",
  FAITE: "FAITE",
  ANNULEE: "ANNULEE",
} as const;
export type StatutAction = (typeof StatutAction)[keyof typeof StatutAction];

// --- Demandes soumises à approbation -----------------------------------------
export const StatutDemande = {
  BROUILLON: "BROUILLON",
  SOUMISE: "SOUMISE",
  APPROUVEE: "APPROUVEE",
  REFUSEE: "REFUSEE",
  ANNULEE: "ANNULEE",
} as const;
export type StatutDemande = (typeof StatutDemande)[keyof typeof StatutDemande];

export const TypeChangement = {
  PERIMETRE: "PERIMETRE",
  BUDGET: "BUDGET",
  DATE_CLE: "DATE_CLE",
} as const;
export type TypeChangement = (typeof TypeChangement)[keyof typeof TypeChangement];

// --- Parcours parallèle (frise chronologique étape 2) -----------------------
export const StatutBrancheAdmin = {
  NON_DEMARREE: "NON_DEMARREE",
  CCTP_BROUILLON: "CCTP_BROUILLON",
  CCTP_SOUMIS_SA: "CCTP_SOUMIS_SA",
  CCTP_MODIFICATIONS_DEMANDEES: "CCTP_MODIFICATIONS_DEMANDEES",
  CCTP_VALIDE: "CCTP_VALIDE",
  CCAP_REDIGE: "CCAP_REDIGE",
  MARCHE_DEPOSE: "MARCHE_DEPOSE",
  ACTE_ENGAGEMENT_SIGNE: "ACTE_ENGAGEMENT_SIGNE",
} as const;
export type StatutBrancheAdmin = (typeof StatutBrancheAdmin)[keyof typeof StatutBrancheAdmin];

export const LIBELLE_STATUT_ADMIN: Record<StatutBrancheAdmin, string> = {
  NON_DEMARREE: "Non démarrée",
  CCTP_BROUILLON: "CCTP en rédaction",
  CCTP_SOUMIS_SA: "CCTP en relecture SA",
  CCTP_MODIFICATIONS_DEMANDEES: "Modifications demandées par la SA",
  CCTP_VALIDE: "CCTP validé par la SA",
  CCAP_REDIGE: "CCAP rédigé",
  MARCHE_DEPOSE: "Marché déposé",
  ACTE_ENGAGEMENT_SIGNE: "Acte d'engagement signé (point de non-retour)",
};

export const StatutBrancheEssais = {
  NON_DEMARREE: "NON_DEMARREE",
  PROGRAMME_REDIGE: "PROGRAMME_REDIGE",
  ESSAIS_EN_COURS: "ESSAIS_EN_COURS",
  RAPPORT_FINALISE: "RAPPORT_FINALISE",
} as const;
export type StatutBrancheEssais = (typeof StatutBrancheEssais)[keyof typeof StatutBrancheEssais];

export const LIBELLE_STATUT_ESSAIS: Record<StatutBrancheEssais, string> = {
  NON_DEMARREE: "Non démarrée",
  PROGRAMME_REDIGE: "Programme d'essai rédigé",
  ESSAIS_EN_COURS: "Essais en cours",
  RAPPORT_FINALISE: "Rapport d'essai finalisé",
};

export const StatutTestObjectif = {
  NON_TESTE: "NON_TESTE",
  CONFORME: "CONFORME",
  NON_CONFORME: "NON_CONFORME",
  NON_APPLICABLE: "NON_APPLICABLE",
} as const;
export type StatutTestObjectif = (typeof StatutTestObjectif)[keyof typeof StatutTestObjectif];

export const LIBELLE_STATUT_TEST_OBJECTIF: Record<StatutTestObjectif, string> = {
  NON_TESTE: "Non testé",
  CONFORME: "Conforme",
  NON_CONFORME: "Non conforme",
  NON_APPLICABLE: "Non applicable",
};

export const AvisRapportEssai = {
  FAVORABLE: "FAVORABLE",
  FAVORABLE_AVEC_RESERVES: "FAVORABLE_AVEC_RESERVES",
  DEFAVORABLE: "DEFAVORABLE",
} as const;
export type AvisRapportEssai = (typeof AvisRapportEssai)[keyof typeof AvisRapportEssai];

export const LIBELLE_AVIS_RAPPORT: Record<AvisRapportEssai, string> = {
  FAVORABLE: "Favorable",
  FAVORABLE_AVEC_RESERVES: "Favorable avec réserves",
  DEFAVORABLE: "Défavorable",
};

export const TypeDocumentGenere = {
  STB: "STB",
  CDC: "CDC",
  CCTP: "CCTP",
  CCAP: "CCAP",
  PROGRAMME_ESSAI: "PROGRAMME_ESSAI",
  FICHE_EVALUATION: "FICHE_EVALUATION",
  RAPPORT_ESSAI: "RAPPORT_ESSAI",
  FICHE_DESCRIPTIVE: "FICHE_DESCRIPTIVE",
} as const;
export type TypeDocumentGenere = (typeof TypeDocumentGenere)[keyof typeof TypeDocumentGenere];

// --- Audit -------------------------------------------------------------------
export const TypeEntite = {
  UTILISATEUR: "UTILISATEUR",
  PORTEFEUILLE: "PORTEFEUILLE",
  PROGRAMME: "PROGRAMME",
  PROJET: "PROJET",
  PARCOURS: "PARCOURS",
  REPONSE_ESSAI: "REPONSE_ESSAI",
  LOT: "LOT",
  TACHE: "TACHE",
  AFFECTATION: "AFFECTATION",
  SAISIE_TEMPS: "SAISIE_TEMPS",
  BLOCAGE: "BLOCAGE",
  LIVRABLE: "LIVRABLE",
  JALON: "JALON",
  LIGNE_BUDGET: "LIGNE_BUDGET",
  RISQUE: "RISQUE",
  ACTION: "ACTION",
  METEO: "METEO",
  DEMANDE_PASSAGE_PHASE: "DEMANDE_PASSAGE_PHASE",
  DEMANDE_CHANGEMENT: "DEMANDE_CHANGEMENT",
  ARBITRAGE: "ARBITRAGE",
  MODELE_PROJET: "MODELE_PROJET",
  REFERENTIEL: "REFERENTIEL",
} as const;
export type TypeEntite = (typeof TypeEntite)[keyof typeof TypeEntite];

export const TypeNotification = {
  RELANCE_METEO: "RELANCE_METEO",
  ALERTE_METEO_EN_RETARD: "ALERTE_METEO_EN_RETARD",
  LIVRABLE_A_VALIDER: "LIVRABLE_A_VALIDER",
  LIVRABLE_REJETE: "LIVRABLE_REJETE",
  BLOCAGE_SIGNALE: "BLOCAGE_SIGNALE",
  DEMANDE_A_TRAITER: "DEMANDE_A_TRAITER",
  DEMANDE_TRAITEE: "DEMANDE_TRAITEE",
  TACHE_AFFECTEE: "TACHE_AFFECTEE",
  BESOIN_STB_DEPOSE: "BESOIN_STB_DEPOSE",
  CCTP_A_RELIRE: "CCTP_A_RELIRE",
  CCTP_MODIFICATIONS: "CCTP_MODIFICATIONS",
  CCTP_VALIDE: "CCTP_VALIDE",
  ACTE_ENGAGEMENT_SIGNE: "ACTE_ENGAGEMENT_SIGNE",
  TEST_SUBJECTIF_A_REPONDRE: "TEST_SUBJECTIF_A_REPONDRE",
  RAPPORT_ESSAI_PRET: "RAPPORT_ESSAI_PRET",
} as const;
export type TypeNotification = (typeof TypeNotification)[keyof typeof TypeNotification];
