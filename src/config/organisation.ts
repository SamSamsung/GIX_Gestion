/**
 * =============================================================================
 * CONFIGURATION CENTRALE DE L'ORGANISATION, DES DOCUMENTS ET DES CELLULES
 * =============================================================================
 *
 * Modifiez CE SEUL FICHIER pour adapter l'application, les formulaires STB / CDC / CCTP / PE / FE
 * (et le futur CCAP), ainsi que tous les exports (.ods, .odt, .pdf) et aperçus :
 *
 *  1. `identite`             : nom de l'application, marque, entité, groupe, slogan, sigles, mention DIFFUSION RESTREINTE…
 *  2. `images`               : filigrane STB, logos d'en-tête CDC / CCTP / PE / FE et visuel de couverture PE.
 *  3. `cellules`             : liste des cellules / boulangeries (id, code annuaire GIX-*, libellé) et surcharges éventuelles.
 *  4. `stb`                  : gabarit .ods de référence et menus déroulants (Délais, Priorités, Divisions, Spécialités).
 *  5. `cdc`                  : aides à la rédaction, phases de planning par défaut et mention d'approbation.
 *  6. `cctp`                 : aides à la rédaction, parties prenantes, livraison et clauses standard (SDMAQ, acceptation…) du CCTP.
 *  7. `fdp`                  : libellés, couleurs, icônes et règles d'auto-remplissage de la Fiche Descriptive Produit.
 *  8. `pe`                   : titre, couleurs, 4 catégories d'évaluation et aides à la rédaction du Programme d'Évaluation.
 *  9. `fe`                   : titre, couleurs et axes de la pyramide radar de la Fiche d'Évaluation.
 * 10. `exigences`            : définitions Primordial (P) / Souhaitable (S) communes au CDC et au CCTP.
 * 11. `signatairesParDefaut` : bloc de signataires par défaut du CDC / CCTP (et du futur CCAP), personnalisable par cellule.
 *
 * Conseil : après ajout d'une nouvelle cellule ici (ex. `id: "cel_paris", code: "PARIS", libelle: "Boulangerie Paris"`),
 * ses groupes d'annuaire `GIX-CHEFS-CELLULE-PARIS`, `GIX-SUIVEURS-PARIS` et `GIX-MEMBRES-PARIS`
 * sont générés automatiquement dans `src/config/annuaire.ts`.
 */

export interface IdentiteOrganisation {
  /** Titre général affiché dans le bandeau web et les pieds de page génériques. */
  nomApplication: string;
  /** Nom de marque affiché dans l'éditeur de documents (ex. « Boulangi’X »). */
  nomMarque: string;
  /** Intitulé court en haut à droite de la page de garde (ex. « Boulangerie »). */
  entite: string;
  /** Titre du bloc organisation en couverture (ex. « Groupe Boulanger »). */
  groupe: string;
  /** Sous-titre du bloc organisation en couverture (ex. « Boulangerie Innovation Prospective »). */
  direction: string;
  /** Libellé affiché en bas à gauche des pages CDC / CCTP (ex. « Cellule Boulanger »). */
  piedDePageCellule: string;
  /** Mention d'en-tête et pied de page réglementaire (ex. « DIFFUSION RESTREINTE »). */
  mentionDiffusion: string;
  /** Exemple affiché dans le champ « Nom du projet » de la nouvelle STB. */
  placeholderNomProjetStb: string;
  /** Devise affichée sous le logo secondaire en couverture du Programme d'Évaluation. */
  slogan: string;
  /** Intitulé documentaire en couverture du Programme d'Évaluation (ex. « Document BOULANGIX – Cellule Innovation »). */
  documentCellule: string;
  /** Sigle court en couverture du Programme d'Évaluation (ex. « BOULANGIX - CI »). */
  sigleCellule: string;
  /** En-tête des pages intérieures du Programme d'Évaluation (ex. « BOULANGIX - Cellule Innovation »). */
  entetePe: string;
  /** Exemple de mention interne pour les destinataires du PE (ex. « BOULANGIX/CI/INTERNE »). */
  formatDiffusionInterne: string;
}

export interface ImagesOrganisation {
  /** URL publique (dossier `public/`) utilisée par l'aperçu web STB et les exports `.ods`. */
  stbFiligraneWeb: string;
  /** Chemin relatif au dépôt vers l'image JPEG (baseline non progressive) pour le PDF/ODT STB. */
  stbFiligranePdf: string;
  /** Logo gauche de la couverture CDC/CCAP/PE/FE pour l'aperçu web (dossier `public/`). */
  logoCelluleWeb: string;
  /** Logo gauche de la couverture CDC/CCAP/PE/FE pour les exports PDF/ODT/ODS (JPEG baseline recommandé). */
  logoCellulePdf: string;
  /** Texte alternatif du logo gauche. */
  logoCelluleAlt: string;
  /** Logo droit (entité / boulangerie) pour l'aperçu web (dossier `public/`). */
  logoEntiteWeb: string;
  /** Logo droit (entité / boulangerie) pour les exports PDF/ODT (JPEG baseline recommandé). */
  logoEntitePdf: string;
  /** Texte alternatif du logo droit. */
  logoEntiteAlt: string;
  /** Visuel décoratif en couverture du Programme d'Évaluation pour l'aperçu web (dossier `public/`). */
  peCouvertureWeb: string;
  /** Visuel décoratif en couverture du Programme d'Évaluation pour les exports PDF/ODT (JPEG baseline). */
  peCouverturePdf: string;
}

export interface SignataireDocument {
  id: string;
  /** Ligne supérieure centrée (ex. « À Versailles, le »). */
  lieuDate: string;
  /** Ligne au-dessus du nom (ex. « Le Polytechnicien » ; laisser vide si aucun titre). */
  titre: string;
  /** Nom affiché en gras (ou libellé principal si seul, ex. « Monsieur l'industriel »). */
  nom: string;
  /** Fonction(s) sous le nom — utilisez `\n` pour passer à la ligne suivante. */
  fonction: string;
}

export interface OptionPrioriteStb {
  /** Code court enregistré dans le tableur `.ods` (ex. « P1 »). */
  code: string;
  /** Libellé affiché dans les menus déroulants de l'application. */
  libelle: string;
}

export interface PhasePlanningDocument {
  id: string;
  titre: string;
  description: string;
}

/** Clause type « texte d'introduction + liste à puces » (SDMAQ, livraison, acceptation…). */
export interface ClauseDocument {
  id: string;
  /** Phrase d'introduction ou paragraphe complet. */
  texte: string;
  /** Points à puces affichés sous le texte (facultatif). */
  points: readonly string[];
}

export interface EcheanceDocument {
  id: string;
  /** Jalon temporel libre (ex. « T0 + 6 semaines »). */
  echeance: string;
  /** Activité / fourniture attendue à cette échéance. */
  activite: string;
}

export interface PosteDocument {
  id: string;
  titre: string;
  echeances: readonly EcheanceDocument[];
}

export interface IconeFdp {
  /** Icône pour l'aperçu web (dossier `public/`). */
  web: string;
  /** Icône JPEG baseline pour les exports PDF / ODT. */
  pdf: string;
}

export interface CelluleOrganisation {
  id: string;
  /** Code court majuscule utilisé notamment pour générer les groupes annuaire `GIX-*-<CODE>`. */
  code: string;
  libelle: string;
  /** Surcharges optionnelles si cette cellule / boulangerie utilise un nom ou une entité spécifique. */
  identite?: Partial<IdentiteOrganisation>;
  /** Surcharges optionnelles si cette cellule / boulangerie possède ses propres logos / filigranes. */
  images?: Partial<ImagesOrganisation>;
  /** Surcharges optionnelles des signataires par défaut pour les documents de cette cellule. */
  signatairesParDefaut?: readonly SignataireDocument[];
}

/**
 * Décision du RE (partie 11) : source unique des libellés et couleurs, reprise telle quelle
 * comme statut de la Fiche Descriptive Produit pour que les deux restent synchronisés.
 */
const DECISIONS_EVALUATION = {
  FAVORABLE: { libelle: "Validé", couleur: "#127622" },
  FAVORABLE_AVEC_RESERVES: { libelle: "Validé sous conditions", couleur: "#ff860d" },
  DEFAVORABLE: { libelle: "Non recommandé", couleur: "#c9211e" },
} as const;

export const CONFIG_ORGANISATION = {
  identite: {
    nomApplication: "GIX Gestion",
    nomMarque: "Boulangi’X",
    entite: "Boulangerie",
    groupe: "Groupe Boulanger",
    direction: "Boulangerie Innovation Prospective",
    piedDePageCellule: "Cellule Boulanger",
    mentionDiffusion: "DIFFUSION RESTREINTE",
    placeholderNomProjetStb: "Ex. : Nouveau pétrin connecté en boulangerie",
    slogan: "S’engager pour le pain",
    documentCellule: "Document BOULANGIX – Cellule Innovation",
    sigleCellule: "BOULANGIX - CI",
    entetePe: "BOULANGIX - Cellule Innovation",
    formatDiffusionInterne: "BOULANGIX/CI/INTERNE",
  } satisfies IdentiteOrganisation,

  images: {
    stbFiligraneWeb: "/images/boulangix-watermark.png",
    stbFiligranePdf: "src/server/documents/templates/boulangix-watermark-pdf.jpg",
    logoCelluleWeb: "/images/cdc-logo-cellule.png",
    logoCellulePdf: "src/server/documents/templates/cdc-logo-cellule.jpg",
    logoCelluleAlt: "Boulangi'X Cellule Innovation",
    logoEntiteWeb: "/images/cdc-logo-boulangerie.png",
    logoEntitePdf: "src/server/documents/templates/cdc-logo-boulangerie.jpg",
    logoEntiteAlt: "La Boulangerie de l'X",
    peCouvertureWeb: "/images/pe-couverture.jpg",
    peCouverturePdf: "src/server/documents/templates/pe-couverture.jpg",
  } satisfies ImagesOrganisation,

  /**
   * Ajoutez ici une nouvelle cellule ou boulangerie.
   * Vous pouvez optionnellement définir `identite`, `images` ou `signatairesParDefaut` sur une entrée
   * pour qu'elle surcharge uniquement ces champs par rapport à la configuration globale ci-dessus.
   */
  cellules: [
    { id: "cel_dev", code: "DEV", libelle: "Cellule Développement" },
    { id: "cel_infra", code: "INFRA", libelle: "Cellule Infrastructure" },
    { id: "cel_data", code: "DATA", libelle: "Cellule Métier & Données" },
  ] satisfies readonly CelluleOrganisation[],

  stb: {
    /** Gabarit Calc officiel utilisé pour l'export `.ods` (les listes ci-dessous y sont injectées dynamiquement). */
    gabaritOds: "src/server/documents/templates/stb-modele-boulangix.ods",
    delais: ["< 18 mois", "> 18 mois"] as readonly string[],
    delaiParDefaut: "< 18 mois",
    priorites: [
      { code: "P1", libelle: "P1 — Prioritaire / urgent" },
      { code: "P2", libelle: "P2 — Important" },
      { code: "P3", libelle: "P3 — Secondaire / confort" },
    ] satisfies readonly OptionPrioriteStb[],
    prioriteParDefaut: "P2",
    divisions: [
      "Vente",
      "Sécurité",
      "Nouvelles Recettes",
      "Filiales",
      "Formation",
      "Technique",
      "Administration",
    ] as readonly string[],
    specialites: [
      "Pains au chocolat",
      "Pains au raison",
      "Chaussons aux pommes",
      "Viennoise nature",
      "Viennoise au chocolat",
      "Tarte a la pomme",
      "Galette des rois",
      "Tarte a la fraise",
      "Baguettes",
    ] as readonly string[],
  },

  cdc: {
    aidesRedaction: {
      objet: "Description de l’objet du projet.",
      documentsReference: "Liste de tous les documents constituants le dossier du projet.",
      contexteBesoin: "Quel est le contexte qui conduit au développement de ce projet.",
      rubriquesExigences:
        "Donnez un titre à chaque rubrique (6.1, 6.2…) et ajoutez autant d'exigences Primordiales (P) ou Souhaitables (S) que nécessaire.",
    },
    phasesPlanningParDefaut: [
      { id: "ph_1", titre: "Phase I", description: "Réunion de lancement, fourniture du poste 1, tests tout au long de la phase." },
      { id: "ph_2", titre: "Phase II", description: "Réunion de clôture de la première phase, fourniture du poste 2 et tests." },
      { id: "ph_3", titre: "Phase III", description: "Fourniture du poste 3." },
      { id: "ph_4", titre: "Phase IV", description: "Fourniture du poste 4." },
    ] satisfies readonly PhasePlanningDocument[],
    mentionApprobation: "Lu et approuvé,",
  },

  /** Définitions des niveaux d'exigence, reprises à l'identique dans le CDC et le CCTP. */
  exigences: {
    introduction: "Les exigences sont à considérer et définies comme suit :",
    primordial:
      "c’est le noyau dur des exigences qui correspond au besoin prioritaire du système à réaliser ; leur satisfaction est obligatoire.",
    souhaitable:
      "ce niveau est affecté aux exigences correspondant au besoin que le système est destiné à remplir de manière occasionnelle et qu’il serait intéressant de réaliser si leur impact, en particulier financier, est acceptable ; leur satisfaction est facultative mais fait l’objet d’une évaluation. Les exigences en S pourront faire l’objet d’un avenant si nécessaire.",
  },

  cctp: {
    titre: "Cahier des clauses techniques particulières (CCTP)",
    aidesRedaction: {
      objet: "Décrivez en une ou deux phrases ce que le système doit permettre.",
      documentsReference: "Un document par ligne : ils sont numérotés automatiquement [DR-01], [DR-02]…",
      termes: "Ajoutez chaque terme employé dans le document avec sa signification.",
      sigles: "Ajoutez chaque sigle utilisé avec sa signification.",
      contexteBesoin:
        "Expliquez le contexte du besoin, détaillez les blocs et briques du projet, le gain apporté par la solution et l’objectif du projet.",
      correspondants: "Indiquez le nom et l’organisme d’origine de chaque correspondant.",
      rubriquesExigences:
        "Donnez un titre à chaque rubrique (7.1, 7.2…) puis détaillez ce que doit permettre le système, en choisissant (P) ou (S).",
      postes:
        "Découpez la réalisation en postes ; pour chacun, choisissez les échéances (ex. T0 + 6 semaines) et l’activité attendue.",
      fournitures: "Listez les fournitures attendues du titulaire (documents, matériels, licences, formations…).",
      clausesModifiables: "Clauses standard proposées : modifiez, supprimez ou ajoutez les vôtres.",
    },
    /** Pouvoir adjudicateur pré-rempli au § 5.1 (modifiable par projet). */
    pouvoirAdjudicateurParDefaut: {
      nom: "Boulangix",
      adresse: "",
    },
    /** Lieu de livraison pré-rempli au § 10.1 (modifiable par projet). */
    livraisonParDefaut: {
      receveur: "",
      adresse: "",
      ville: "",
    },
    clauseFournitureBase: "Le titulaire doit fournir le logiciel conforme aux exigences techniques.",
    postesParDefaut: [
      {
        id: "poste_1",
        titre: "Poste 1",
        echeances: [
          { id: "ech_1_1", echeance: "T0 + 6 semaines", activite: "" },
          { id: "ech_1_2", echeance: "T0 + 12 semaines", activite: "" },
          { id: "ech_1_3", echeance: "T0 + 18 semaines", activite: "" },
        ],
      },
    ] satisfies readonly PosteDocument[],
    sdmaqParDefaut: [
      {
        id: "sdmaq_1",
        texte:
          "Le titulaire organise une réunion de lancement, au plus tard trois semaines après la date de notification du présent contrat, afin de vérifier la bonne compréhension des enjeux et objectifs par le titulaire et la mise en place des moyens et outils pour le management (organisation, gestion des risques, planning, etc.). Il y présente :",
        points: [
          "L’organisation et les moyens associés, adaptés à la maîtrise et la tenue des objectifs fixés,",
          "Les coordonnées des membres de l’équipe projet, tâche par tâche.",
        ],
      },
      {
        id: "sdmaq_2",
        texte:
          "A la demande du manager en charge de l’opération ou du titulaire, des réunions d’avancement ou réunions techniques peuvent être organisées au besoin, en particulier si des points bloquants venaient affecter le projet.",
        points: [],
      },
      {
        id: "sdmaq_3",
        texte: "Le titulaire présente à chaque réunion d’avancement au minimum les points suivants :",
        points: [
          "Le planning des travaux : avancement des travaux (dont jalons passés et à venir), écarts (par rapport à la date d’origine, à la date contractuelle et à la date replanifiée le cas échéant) et justification de ces écarts ;",
          "Une synthèse des activités techniques réalisées ;",
          "Le détail des travaux prévus sur la période à venir ;",
          "L’état des entrées et prestations ;",
          "L’état des risques : évolution des risques, de leurs criticités et prise en compte des actions de maîtrise.",
        ],
      },
      {
        id: "sdmaq_4",
        texte:
          "En cas de retard du projet, le titulaire adresse sous 30 jours une lettre au manager de projet stipulant ce retard et en expliquant les raisons.",
        points: [],
      },
      {
        id: "sdmaq_5",
        texte:
          "Le titulaire assure le secrétariat des réunions et établit les comptes rendus de réunion, constitués d’une liste des :",
        points: [
          "Sujets abordés ;",
          "Conclusions ;",
          "Points critiques abordés ;",
          "Actions décidées identifiant les responsables et délais associés.",
        ],
      },
      {
        id: "sdmaq_6",
        texte:
          "Le titulaire établit et tient à jour un état de la production documentaire. Une synthèse de cet état documentaire est jointe à l’état d’avancement. Elle est présentée en réunion d’avancement.",
        points: [],
      },
      {
        id: "sdmaq_7",
        texte: "Le titulaire organise une réunion de clôture avec le manager responsable de l’opération à la fin du marché.",
        points: [],
      },
    ] satisfies readonly ClauseDocument[],
    bordereauLivraisonParDefaut: {
      id: "bordereau",
      texte: "Toute livraison doit être accompagnée d'un bordereau de livraison qui précise :",
      points: [
        "le numéro du marché ;",
        "le nom du titulaire du marché avec précision du sous-traitant ou co-traitant ayant réalisé ou participé à la réalisation le cas échéant ;",
        "le tableau précisant les fournitures attendues, ainsi que celles réellement livrées, au titre du lot.",
      ],
    } satisfies ClauseDocument,
    criteresAcceptationParDefaut: {
      id: "criteres",
      texte: "La réception des fournitures est subordonnée :",
      points: [
        "à leur conformité vis-à-vis des exigences et clauses techniques, en terme qualitatif et quantitatif ;",
        "au respect des conditions d'exécution ;",
        "au respect des conditions de livraison.",
      ],
    } satisfies ClauseDocument,
    operationsVerificationParDefaut: {
      id: "verifications",
      texte: "Les opérations de vérifications consisteront notamment à vérifier :",
      points: [
        "l’existence de toutes les fournitures ;",
        "la prise en compte et le respect des exigences des clauses techniques ;",
        "une vérification d’emploi sera effectuée, elle consistera à vérifier la mise en œuvre du système.",
      ],
    } satisfies ClauseDocument,
    decisionsVerificationParDefaut: "Les dispositions applicables figurent dans le CCAP.",
    garantieParDefaut: "Cf. CCAP",
    phasesPlanningParDefaut: [
      { id: "ph_1", titre: "Phase I", description: "Réunion de lancement, fourniture du poste 1, tests tout au long de la phase." },
      { id: "ph_2", titre: "Phase II", description: "Réunion de clôture de la première phase, fourniture du poste 2 et tests." },
      { id: "ph_3", titre: "Phase III", description: "Fourniture du poste 3." },
      { id: "ph_4", titre: "Phase IV", description: "Fourniture du poste 4." },
    ] satisfies readonly PhasePlanningDocument[],
    mentionApprobation: "Lu et approuvé,",
  },

  /**
   * Cahier des Clauses Administratives Particulières (CCAP) valant acte d'engagement,
   * fidèle à `CCAP_VALANT_BOULANGIX.odt`. Tout ce qui est propre à l'organisation (texte vert
   * du modèle) se règle ici ; ce qui est propre à un marché est saisi par la SA dans l'application.
   */
  ccap: {
    /** Pied de page et en-tête de section. */
    titre: "Cahier des clauses administratives particulières",
    /** Bandeau bleu de la couverture (une ligne par entrée). */
    titreCouverture: ["Cahier des clauses administratives particulières", "(CCAP)", "Valant acte d’engagement"],
    couleurs: {
      /** Titres d'articles, bandeau de couverture, pied de page. */
      bleu: "#4472c4",
      /** Nom de l'organisme en haut à droite de la couverture. */
      organisme: "#158466",
      /** Texte de la procédure de passation (couverture). */
      procedure: "#00a933",
      /** Surlignage des éléments restant à compléter. */
      aCompleter: "#ffff00",
    },
    /** Logo en haut à gauche de la couverture (aperçu web / exports PDF-ODT). */
    logoWeb: "/images/cdc-logo-boulangerie.png",
    logoPdf: "src/server/documents/templates/cdc-logo-boulangerie.jpg",
    logoAlt: "La Boulangerie de l'X",
    /** Bloc en haut à droite de la couverture. */
    entete: { organisme: "Boulangerie", lignes: ["MARCHES PUBLICS", "MARCHES DE SERVICES"] },
    procedurePassation:
      "Marché passé sans publicité ni mise en concurrence préalables, en application des dispositions de l’article R2322-16 du Code de la commande publique",
    /** Article 4.1 : forme du marché. */
    formeMarche:
      "Le présent marché est un marché passé sans publicité ni mise en concurrence préalables, en application des dispositions des articles L1113-1 4° et R 2322-16 du Code de la commande publique.",
    /** Parties contractantes (article 1 et suivants). */
    administration: {
      /** « Le présent marché est conclu au nom de … ». */
      nom: "la Boulangerie nationale",
      /** « L'accès aux locaux et emprises de … » (article 20). */
      locaux: "la Boulangerie nationale",
      /** Destinataire par défaut des livraisons (article 9). */
      destinataireLivraison: "Boulangerie Nationale",
      /** Représentant, sans article (« représentée par BOULANGIX »). */
      representant: "BOULANGIX",
      /** Représentant avec son article (« la BOULANGIX assure le suivi… »). */
      representantArticle: "la BOULANGIX",
    },
    /** Représentant du Pouvoir Adjudicateur (RPA) habilité à signer. */
    rpa: { identite: "polytechnicien Samuel LELOUCH", fonction: "commandant de BOULANGIX" },
    /** « … financé sur les crédits budgétaires de l’Agence, désigné ci-après « Service gestionnaire » ». */
    serviceGestionnaire: "l’Agence",
    /** Article 18. */
    tribunal: "tribunal administratif de Versailles",
    /** Valeurs par défaut proposées à la SA (modifiables par marché). */
    parDefaut: {
      tvaPourcent: 20,
      delaiPaiementJours: 30,
      garantieMois: 12,
      penaliteTauxJourPourcent: 0.5,
      penalitePlafondPourcent: 10,
      reponseReclamationJours: 30,
      tableauLibreLignes: 12,
      documentsTechniquesProjet: "le tech pack, la fiche technique, le brief produit",
      designationFournitures: "les équipements et accessoires",
      echeancier: [
        "Versement initial – début du contrat",
        "Échéance intermédiaire – réalisation des prestations correspondantes",
        "Solde – clôture du contrat",
      ],
    },
    /** Listes à puces du modèle (une entrée par puce), reprises tant que la SA ne les modifie pas. */
    listesParDefaut: {
      /** 6.1 : utilisée seulement si le CCTP ne liste aucune fourniture. */
      prestations: [
        "la conception et la mise au point des équipements ;",
        "la sélection des matières et accessoires nécessaires à leur réalisation ;",
        "la réalisation et la fourniture des équipements.",
      ],
      /** 14.2 : résultats réalisés dans le cadre du marché. */
      resultats: [
        "Les dessins et modèles des équipements ;",
        "Les plans, croquis et représentations techniques ;",
        "Les patrons, gabarits et gradations ;",
        "Les dossiers de fabrication et fiches techniques ;",
        "Les documents de conception et de réalisation ;",
        "Les prototypes et leurs évolutions ;",
        "Les documents et supports nécessaires à la reproduction des équipements.",
      ],
      /** 14.2 : droits cédés. */
      cessionDroits: [
        "Reproduction des résultats, en tout ou partie, sur tout support ;",
        "Représentation et communication des résultats aux personnes autorisées par l'acheteur ;",
        "Adaptation, modification, évolution et transformation des dessins, modèles et documents techniques ;",
        "Utilisation des résultats pour les besoins opérationnels de la Boulangerie nationale ;",
        "Transmission des résultats à tout prestataire ou industriel mandaté par l'acheteur pour les besoins de maintenance, d'évolution ou de fabrication des équipements.",
      ],
      /** 14.4 : documents techniques remis. */
      documentsTechniques: [
        "Les dessins et représentations des équipements ;",
        "Les patrons et gabarits de fabrication ;",
        "Les gradations et tableaux de tailles ;",
        "Les fiches techniques des matières et composants ;",
        "Les nomenclatures des fournitures et accessoires ;",
        "Les instructions de fabrication et d'assemblage ;",
        "Les documents nécessaires à l'entretien et à la maintenance des équipements.",
      ],
      /** 15.2 : défauts couverts par la garantie. */
      defautsCouverts: [
        "Les défauts de confection et d'assemblage ;",
        "Les défauts de couture, de piquage et de finition ;",
        "Les défauts affectant les fermetures, attaches, boucles et accessoires ;",
        "Les défauts de résistance ou de tenue des matières dans des conditions normales d'utilisation ;",
        "Les défauts de conformité aux caractéristiques techniques définies dans le CCTP ;",
        "Les défauts dimensionnels ou de gradation imputables à la fabrication ;",
        "Toute non-conformité constatée par rapport aux échantillons ou prototypes validés, dans les conditions prévues au marché.",
      ],
    },
  },

  /**
   * Fiche Descriptive Produit (FDP) : 1 page A4 mise à jour automatiquement à partir
   * de la STB, du CDC, du CCTP, du marché et des essais, puis complétée par la cellule.
   */
  fdp: {
    titre: "FICHE DESCRIPTIVE PRODUIT",
    couleurs: {
      bandeau: "#355269",
      identification: "#dee6ef",
      bordure: "#3465a4",
      presentation: "#eeeeee",
      pointsForts: "#dde8cb",
      pointsFortsTitre: "#127622",
      limites: "#ffdbb6",
      limitesTitre: "#b85c00",
      retourOperateurs: "#e0c2cd",
      retourOperateursTitre: "#650953",
      avisCellule: "#dee6ef",
      avisCelluleTitre: "#3465a4",
    },
    icones: {
      fabricant: { web: "/images/fdp/fabricant.png", pdf: "src/server/documents/templates/fdp-fabricant.jpg" },
      contact: { web: "/images/fdp/contact.png", pdf: "src/server/documents/templates/fdp-contact.jpg" },
      presentation: { web: "/images/fdp/presentation.png", pdf: "src/server/documents/templates/fdp-presentation.jpg" },
      caracteristiques: {
        web: "/images/fdp/caracteristiques.png",
        pdf: "src/server/documents/templates/fdp-caracteristiques.jpg",
      },
      resultats: { web: "/images/fdp/resultats.png", pdf: "src/server/documents/templates/fdp-resultats.jpg" },
      pointsForts: { web: "/images/fdp/points-forts.png", pdf: "src/server/documents/templates/fdp-points-forts.jpg" },
      limites: { web: "/images/fdp/limites.png", pdf: "src/server/documents/templates/fdp-limites.jpg" },
    } satisfies Record<string, IconeFdp>,
    statuts: {
      VALIDE: DECISIONS_EVALUATION.FAVORABLE,
      SOUS_CONDITIONS: DECISIONS_EVALUATION.FAVORABLE_AVEC_RESERVES,
      NON_RECOMMANDE: DECISIONS_EVALUATION.DEFAVORABLE,
      EN_EVALUATION: { libelle: "En évaluation", couleur: "#94a3b8" },
    },
    /** Textes gris affichés dans les cadres tant qu'aucune information n'est disponible. */
    aidesRedaction: {
      presentation: "Description complète du produit en quelques lignes.",
      caracteristiques: "Liste des caractéristiques techniques fournies par le fabricant.",
      pointsForts: "Lister les points forts du produit (cf. Rapport d’évaluation).",
      limites: "Lister les points limitants du produit (cf. Rapport d’évaluation).",
      conditionsEmploi: "Points particuliers et restrictions si besoin.",
      retourOperateurs: "Retour synthétique des essais par les utilisateurs finaux.",
      avisCellule: "Avis de la cellule qui détaille le statut défini à l’issue des tests.",
    },
    /** Questions du test subjectif utilisées pour noter chaque critère (moyenne sur 5). */
    questionsEvaluation: {
      ergonomie: ["q_ergonomie"],
      robustesse: ["q_fiabilite"],
      performances: ["q_gain", "q_adequation"],
    } as Record<"ergonomie" | "robustesse" | "performances", readonly string[]>,
    /** Nombre maximal d'éléments repris automatiquement par cadre (points forts, limites…). */
    maxElementsAuto: 5,
  },

  /** Programme d'Évaluation (PE) : gabarit officiel et 4 catégories de critères notés sur 5 dans la FE. */
  pe: {
    titre: "Programme D’ÉVALUATION",
    couleurs: {
      bandeau: "#355269",
      accent: "#5983b0",
      tableauProgramme: "#355269",
      enteteGris: "#999999",
      mentionRouge: "#f10d0c",
      fondTableau: "#eef3f8",
      bordure: "#94a3b8",
    },
    couvertureEtiquettes: ["LIEU", "GATEAUX", "PERSONNEL", "VIENNOISES"] as const,
    categories: [
      {
        id: "INSTALLATION",
        libelle: "Installation",
        titrePe: "Installation",
        titreFe: "INSTALLATION",
        description: "Concerne l’installation du produit et la prise en main.",
      },
      {
        id: "ERGONOMIE",
        libelle: "Ergonomie",
        titrePe: "Ergonomie",
        titreFe: "ERGONOMIE",
        description:
          "Concerne l’ergonomie générale du produit, l’intuitivité de la navigation dans les menus et dans la mise en œuvre.",
      },
      {
        id: "PERFORMANCE",
        libelle: "Performance",
        titrePe: "Performance",
        titreFe: "PERFORMANCE",
        description: "Concerne la performance technique du produit dans son domaine d’emploi.",
      },
      {
        id: "ROBUSTESSE",
        libelle: "Robustesse",
        titrePe: "Robustesse / résistance aux chocs",
        titreFe: "ROBUSTESSE",
        description:
          "Concerne la robustesse au sens large du terme. Le produit est-il résistant par sa matière, par sa conception, par son électronique...",
      },
    ] as const,
    aidesRedaction: {
      destinataires:
        "Précisez les destinataires externes et les destinataires internes.",
      contexteGeneral:
        "Expliquez pourquoi le test de ce matériel est réalisé, pour répondre à quel besoin et dans quel contexte.",
      descriptionMateriel:
        "Description détaillée du produit, de ses fonctionnalités et de ses accessoires.",
      programmeEssais:
        "Expliquez l’objectif du test, selon quels critères il est évalué et comment les tests sont réalisés.",
      criteres:
        "Ajoutez vos critères sous chaque catégorie : ces mêmes critères devront être notés sur 5 dans la Fiche d’Évaluation.",
      objectifsCalendaires: "Description du planning voulu.",
      contraintesChronologiques:
        "Description détaillée du planning : ordre de mise à disposition des équipes, contraintes de rendu produit, fonctionnalités et accessoires.",
      conventionPreuve: "Précisez quel type de rendu des essais est prévu pour l’industriel.",
    },
  },

  /**
   * Rapport d'Évaluation (RE) : gabarit officiel `RE_Modele_BOULANGIX.odt`.
   * Les parties 1 à 5 reprennent le PE, les parties 6 et 10 sont calculées depuis les résultats
   * des tests (FE), les parties 7, 8, 9 et 11 sont rédigées par la cellule.
   */
  re: {
    titre: "RAPPORT D’ÉVALUATION",
    /** Titres des 12 parties, dans l'ordre du gabarit. */
    sections: {
      destinataires: "Destinataires",
      references: "Références",
      abreviations: "Abréviations",
      contexte: "Contexte général",
      description: "Description du matériel",
      resultats: "Résultats détaillés des essais",
      fournisseur: "Fournisseur / Coût / MCO",
      marche: "Comparatif marché/prix.",
      comparatif: "Analyse comparative",
      synthese: "Synthèse des notes",
      conclusion: "Conclusion",
      annexes: "Annexes",
    },
    /** Titres des sous-parties 6.x par catégorie de critères (ordre du gabarit). */
    titresCategories: {
      INSTALLATION: "Installation",
      ERGONOMIE: "Ergonomie",
      PERFORMANCE: "Performances",
      ROBUSTESSE: "Robustesse",
    },
    /** Colonne libre des tableaux 6.x : « Mesure » pour les performances, « Commentaires » sinon. */
    colonneLibreCategories: {
      INSTALLATION: "Commentaires",
      ERGONOMIE: "Commentaires",
      PERFORMANCE: "Mesure",
      ROBUSTESSE: "Commentaires",
    },
    /**
     * Couleurs des commentaires de la partie 6 : une pour la cellule, puis une par opérateur
     * (attribuées dans l'ordre alphabétique des trigrammes, la palette reboucle au-delà).
     */
    couleursCommentaires: {
      cellule: "#1f3b63",
      operateurs: ["#7c3aed", "#b45309", "#0f766e", "#be185d", "#4d7c0f", "#0369a1", "#9f1239", "#6d28d9"],
    },
    /** Cadre fournisseur de la partie 7 (objet du gabarit). */
    champsFournisseur: [
      { cle: "nom", libelle: "Fournisseur" },
      { cle: "adresse", libelle: "Adresse" },
      { cle: "contact", libelle: "Contact" },
      { cle: "telephone", libelle: "TPH" },
      { cle: "email", libelle: "Mail" },
      { cle: "prixTTC", libelle: "Prix" },
    ] as const,
    /** Lignes du tableau de la partie 9 (comparaison matériel actuel / nouveau matériel). */
    lignesComparatif: [
      { cle: "INSTALLATION", libelle: "Installation" },
      { cle: "ERGONOMIE", libelle: "Ergonomie" },
      { cle: "PERFORMANCE", libelle: "Performances" },
      { cle: "ROBUSTESSE", libelle: "Robustesse" },
      { cle: "COUT", libelle: "Coût" },
    ] as const,
    /** Échelle de la partie 9 : remplace le « - / + » du gabarit par un niveau cliquable. */
    echelleComparatif: [
      { valeur: -2, symbole: "− −", libelle: "Très insuffisant", couleur: "#c9211e" },
      { valeur: -1, symbole: "−", libelle: "Insuffisant", couleur: "#ff860d" },
      { valeur: 0, symbole: "=", libelle: "Correct", couleur: "#94a3b8" },
      { valeur: 1, symbole: "+", libelle: "Bon", couleur: "#5c9e31" },
      { valeur: 2, symbole: "+ +", libelle: "Très bon", couleur: "#127622" },
    ] as const,
    /** Lignes du tableau de la partie 10 (notes sur 10). Les 4 premières sont calculées depuis la FE. */
    lignesSynthese: [
      { cle: "INSTALLATION", libelle: "Installation", auto: true },
      { cle: "ERGONOMIE", libelle: "Ergonomie", auto: true },
      { cle: "PERFORMANCE", libelle: "Performances / DRI", auto: true },
      { cle: "ROBUSTESSE", libelle: "Robustesse", auto: true },
      { cle: "GARANTIE_MCO", libelle: "Garantie / MCO", auto: false },
      { cle: "QUALITE_PRIX", libelle: "Rapport qualité/prix", auto: false },
    ] as const,
    /** Décision de la partie 11 (mêmes libellés et couleurs que le statut de la FDP). */
    decisions: DECISIONS_EVALUATION,
    /** Seuils de reprise automatique des critères en points forts / limites (moyenne sur 5). */
    seuilPointFort: 4,
    seuilLimite: 2.5,
    aidesRedaction: {
      contexteGeneral:
        "Expliquez pourquoi le test de ce matériel est réalisé, pour répondre à quel besoin et dans quel contexte.",
      descriptionMateriel: "Description détaillée du produit, de ses fonctionnalités et de ses accessoires.",
      resultats:
        "Explication des tests, du déroulé, et des résultats obtenus. Faire les chapitres selon programme d’essais.",
      descriptionCategorie: "Description détaillée des résultats des tests",
      fournisseur: "Description du planning voulu.",
      comparatifMarche:
        "Estimer la position du prix du produit en comparaison avec la concurrence et décrire pourquoi. Ce rapport doit prendre en compte la qualité générale, le prix, le MCO (coût, délais et réparabilité), le sérieux de l’entreprise et la concurrence.",
      comparatif: "Comparaison avec le matériel actuellement utilisé (si déjà en dotation).",
      synthese: "Moyenne des notes par critères et note générale",
      pointsForts: "Lister les points forts constatés sur le produit.",
      limites: "Lister les points limitants ou contraintes constatés sur le produit.",
      preconisations:
        "Préconisations de la CIP concernant l’utilisation du produit et points d’attention à prendre en compte à l’issue des tests.",
      decision: "Expliquer en une phrase la raison de la décision.",
    },
  },

  /** Fiche d'Évaluation (FE) : matrice de notes sur 5 (Cellule + Opérateurs) et pyramide 3 axes. */
  fe: {
    titre: "FICHE D’EVALUATION",
    couleurs: {
      bandeau: "#2f4e63",
      section: "#35586c",
      radarRemplissage: "#3b82f6",
      radarContour: "#1d4ed8",
    },
    axesPyramide: [
      { categorie: "ERGONOMIE", libelleCourt: "Ergo.", libelle: "Ergonomie" },
      { categorie: "PERFORMANCE", libelleCourt: "Perf.", libelle: "Performance" },
      { categorie: "ROBUSTESSE", libelleCourt: "Robu.", libelle: "Robustesse" },
    ] as const,
  },

  /**
   * Signataires proposés par défaut dans les documents contractuels (CDC, CCTP et futur CCAP).
   * Chaque projet peut ensuite les personnaliser directement depuis l'interface d'édition.
   */
  signatairesParDefaut: [
    {
      id: "sig_1",
      lieuDate: "À ..............., le ..........",
      titre: "",
      nom: "Monsieur l'industriel",
      fonction: "",
    },
    {
      id: "sig_2",
      lieuDate: "À Versailles, le",
      titre: "Le Polytechnicien",
      nom: "Zev HAMERLYNCK",
      fonction: "commandant la Division Technique\nBoulanger",
    },
    {
      id: "sig_3",
      lieuDate: "À VERSAILLES, le ..........",
      titre: "Le Polytechnicien",
      nom: "Samuel LELOUCH",
      fonction: "commandant Boulanger\nReprésentant du pouvoir adjudicateur",
    },
  ] satisfies readonly SignataireDocument[],
} as const;

export interface ConfigCelluleResolue {
  cellule?: CelluleOrganisation;
  identite: IdentiteOrganisation;
  images: ImagesOrganisation;
  signatairesParDefaut: readonly SignataireDocument[];
}

/**
 * Retourne la configuration effective pour une cellule donnée (fusion globale + surcharges éventuelles).
 */
export function obtenirConfigCellule(celluleId?: string | null): ConfigCelluleResolue {
  const cellules: readonly CelluleOrganisation[] = CONFIG_ORGANISATION.cellules;
  const cellule = celluleId ? cellules.find((c) => c.id === celluleId) : undefined;
  return {
    cellule,
    identite: {
      ...CONFIG_ORGANISATION.identite,
      ...(cellule?.identite ?? {}),
    },
    images: {
      ...CONFIG_ORGANISATION.images,
      ...(cellule?.images ?? {}),
    },
    signatairesParDefaut: cellule?.signatairesParDefaut ?? CONFIG_ORGANISATION.signatairesParDefaut,
  };
}

/** Clone prêt à être édité des signataires par défaut pour un nouveau projet ou une réinitialisation. */
export function clonerSignatairesParDefaut(celluleId?: string | null): SignataireDocument[] {
  return obtenirConfigCellule(celluleId).signatairesParDefaut.map((s) => ({ ...s }));
}
