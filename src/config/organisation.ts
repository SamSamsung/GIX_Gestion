/**
 * =============================================================================
 * CONFIGURATION CENTRALE DE L'ORGANISATION, DES DOCUMENTS ET DES CELLULES
 * =============================================================================
 *
 * Modifiez CE SEUL FICHIER pour adapter l'application, les formulaires STB / CDC
 * (et le futur CCAP), ainsi que tous les exports (.ods, .odt, .pdf) et aperçus :
 *
 *  1. `identite`             : nom de l'application, marque, entité, groupe, mention DIFFUSION RESTREINTE, pied de page…
 *  2. `images`               : filigrane STB (web PNG + PDF/ODT JPG) et logos d'en-tête CDC / CCAP.
 *  3. `cellules`             : liste des cellules / boulangeries (id, code annuaire GIX-*, libellé) et surcharges éventuelles.
 *  4. `stb`                  : gabarit .ods de référence et menus déroulants (Délais, Priorités, Divisions, Spécialités).
 *  5. `cdc`                  : aides à la rédaction, phases de planning par défaut et mention d'approbation.
 *  6. `signatairesParDefaut` : bloc de signataires par défaut du CDC (et du futur CCAP), personnalisable par cellule.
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
  /** Intitulé court en haut à droite de la page de garde du CDC (ex. « Boulangerie »). */
  entite: string;
  /** Titre du bloc organisation en couverture (ex. « Groupe Boulanger »). */
  groupe: string;
  /** Sous-titre du bloc organisation en couverture (ex. « Boulangerie Innovation Prospective »). */
  direction: string;
  /** Libellé affiché en bas à gauche des pages CDC (ex. « Cellule Boulanger »). */
  piedDePageCellule: string;
  /** Mention d'en-tête et pied de page réglementaire (ex. « DIFFUSION RESTREINTE »). */
  mentionDiffusion: string;
  /** Exemple affiché dans le champ « Nom du projet » de la nouvelle STB. */
  placeholderNomProjetStb: string;
}

export interface ImagesOrganisation {
  /** URL publique (dossier `public/`) utilisée par l'aperçu web STB et les exports `.ods`. */
  stbFiligraneWeb: string;
  /** Chemin relatif au dépôt vers l'image JPEG (baseline non progressive) pour le PDF/ODT STB. */
  stbFiligranePdf: string;
  /** Logo gauche de la couverture CDC/CCAP pour l'aperçu web (dossier `public/`). */
  logoCelluleWeb: string;
  /** Logo gauche de la couverture CDC/CCAP pour les exports PDF/ODT (JPEG baseline recommandé). */
  logoCellulePdf: string;
  /** Texte alternatif du logo gauche. */
  logoCelluleAlt: string;
  /** Logo droit (entité / boulangerie) pour l'aperçu web (dossier `public/`). */
  logoEntiteWeb: string;
  /** Logo droit (entité / boulangerie) pour les exports PDF/ODT (JPEG baseline recommandé). */
  logoEntitePdf: string;
  /** Texte alternatif du logo droit. */
  logoEntiteAlt: string;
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

  /**
   * Signataires proposés par défaut dans les documents contractuels (CDC et futur CCAP).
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
