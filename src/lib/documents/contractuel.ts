/**
 * Conversion des données métier CDC / CCTP vers le modèle commun de document contractuel
 * (couverture, sommaire, sections numérotées, signataires), partagé par l'aperçu web
 * et les générateurs `.odt` / `.pdf`.
 */
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import { formaterCodeExigenceCdc, pointsClause, type ContenuCCTP, type ClauseCCTP } from "@/domain/parcours";
import type {
  BlocContractuel,
  DonneesDocumentCDC,
  DonneesDocumentContractuel,
  SectionContractuelle,
  SignataireDocumentExport,
} from "./types";

const TIRET = "—";

function paragraphe(texte: string): BlocContractuel {
  return { type: "paragraphe", texte: texte.trim() || TIRET };
}

function lignes(texte: string): string[] {
  return texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Blocs communs « définitions P / S » placés en tête des exigences techniques. */
export function blocsDefinitionsExigences(): BlocContractuel[] {
  const ex = CONFIG_ORGANISATION.exigences;
  return [
    { type: "paragraphe", texte: ex.introduction },
    { type: "libelle", libelle: "Primordial (P)", texte: ex.primordial, puce: true },
    { type: "libelle", libelle: "Souhaitable (S)", texte: ex.souhaitable, puce: true },
  ];
}

/** Sous-sections d'exigences avec codes `Exi_<Rubrique> i_j` (identiques au CDC). */
export function sousSectionsExigences(
  rubriques: { titre: string; exigences: { priorite: "P" | "S"; description: string }[] }[],
): NonNullable<SectionContractuelle["sousSections"]> {
  return rubriques.map((rub, ri) => ({
    titre: rub.titre || `Rubrique ${ri + 1}`,
    blocs: rub.exigences.map((ex, ei) => ({
      type: "exigence" as const,
      code: formaterCodeExigenceCdc(rub.titre, ri, ei),
      priorite: ex.priorite,
      description: ex.description || TIRET,
    })),
  }));
}

function blocsAnnexeSchema(description: string, imageDataUrl: string | null): BlocContractuel[] {
  const blocs: BlocContractuel[] = [];
  if (description.trim()) blocs.push({ type: "paragraphe", texte: description.trim() });
  if (imageDataUrl) blocs.push({ type: "image", dataUrl: imageDataUrl, alt: "Annexe 1 : Schéma générique" });
  if (blocs.length === 0) blocs.push(paragraphe(""));
  return blocs;
}

function blocsPlanning(phases: { titre: string; description: string }[]): BlocContractuel[] {
  if (phases.length === 0) return [paragraphe("")];
  return phases.map((ph) => ({ type: "libelle" as const, libelle: ph.titre, texte: ph.description }));
}

function tableauSigles(sigles: { sigle: string; signification: string }[]): BlocContractuel {
  return {
    type: "tableau",
    entetes: ["Sigle", "Signification"],
    largeurs: [0.4, 0.6],
    lignes: sigles.map((s) => [s.sigle, s.signification]),
    lignesMin: 3,
  };
}

function signatairesOuDefaut(
  saisis: SignataireDocumentExport[] | undefined,
  celluleId?: string,
): SignataireDocumentExport[] {
  const propres = (saisis ?? [])
    .map((s) => ({ lieuDate: s.lieuDate.trim(), titre: s.titre.trim(), nom: s.nom.trim(), fonction: s.fonction.trim() }))
    .filter((s) => s.lieuDate || s.titre || s.nom || s.fonction);
  if (propres.length > 0) return propres;
  return obtenirConfigCellule(celluleId).signatairesParDefaut.map((s) => ({
    lieuDate: s.lieuDate,
    titre: s.titre,
    nom: s.nom,
    fonction: s.fonction,
  }));
}

/** CDC officiel → document contractuel (mise en page inchangée : sections 1 à 7). */
export function contractuelDepuisCdc(cdc: DonneesDocumentCDC, celluleId?: string): DonneesDocumentContractuel {
  return {
    intitule: "CAHIER DES CHARGES (CDC)",
    nomProjet: cdc.nomProjet,
    objet: cdc.objet,
    justificationBesoin: cdc.justificationBesoin,
    anneeNotificationMarche: cdc.anneeNotificationMarche,
    modifications: cdc.modifications,
    sections: [
      { titre: "Objet", blocs: [paragraphe(cdc.objet)] },
      {
        titre: "Principaux documents de référence",
        blocs: cdc.documentsReference.length > 0 ? [{ type: "puces", elements: cdc.documentsReference }] : [paragraphe("")],
      },
      { titre: "Terminologie, sigles et abréviations", blocs: [tableauSigles(cdc.sigles)] },
      { titre: "Contexte du besoin", blocs: [paragraphe(cdc.contexteBesoin)] },
      { titre: "Correspondants", blocs: [paragraphe(cdc.correspondants)] },
      {
        titre: "Exigences techniques",
        blocs: blocsDefinitionsExigences(),
        sousSections: sousSectionsExigences(cdc.rubriquesExigences),
      },
      {
        titre: "Annexes",
        blocs: [],
        sousSections: [
          {
            titre: "Annexe 1 : Schéma générique.",
            blocs: blocsAnnexeSchema(cdc.annexeSchemaDescription, cdc.annexeSchemaImageDataUrl),
          },
          { titre: "Annexe 2 : Planning prévisionnel", blocs: blocsPlanning(cdc.annexePlanningPhases) },
        ],
      },
    ],
    mentionApprobation: CONFIG_ORGANISATION.cdc.mentionApprobation,
    signataires: signatairesOuDefaut(cdc.signataires, celluleId),
  };
}

function blocsClause(c: ClauseCCTP): BlocContractuel[] {
  const blocs: BlocContractuel[] = [];
  if (c.texte.trim()) blocs.push({ type: "paragraphe", texte: c.texte.trim() });
  const pts = pointsClause(c.points);
  if (pts.length > 0) blocs.push({ type: "puces", elements: pts });
  return blocs;
}

/** Libellé `[DR-xx]` des documents de référence (conservé si déjà saisi par l'utilisateur). */
export function blocsDocumentsReference(texte: string): BlocContractuel[] {
  const docs = lignes(texte);
  if (docs.length === 0) return [paragraphe("")];
  return docs.map((d, i) => {
    const m = d.match(/^(\[[^\]]+\])\s*:?\s*(.*)$/);
    if (m) return { type: "libelle" as const, libelle: m[1]!, texte: m[2] ?? "", retrait: true };
    return { type: "libelle" as const, libelle: `[DR-${String(i + 1).padStart(2, "0")}]`, texte: d, retrait: true };
  });
}

/** Nettoie le contenu CCTP saisi (lignes vides, exigences vides…) avant conversion. */
export function nettoyerContenuCctp(cctp: ContenuCCTP): ContenuCCTP {
  return {
    ...cctp,
    modifications: cctp.modifications.filter(
      (m) => m.indiceDate.trim() || m.descriptif.trim() || m.partiesConcernees.trim(),
    ),
    termes: cctp.termes.filter((t) => t.terme.trim() || t.definition.trim()),
    sigles: cctp.sigles.filter((s) => s.sigle.trim() || s.signification.trim()),
    rubriquesExigences: cctp.rubriquesExigences
      .map((r) => ({ ...r, titre: r.titre.trim(), exigences: r.exigences.filter((e) => e.description.trim()) }))
      .filter((r) => r.titre || r.exigences.length > 0),
    postes: cctp.postes
      .map((p) => ({
        ...p,
        echeances: p.echeances.filter((e) => e.echeance.trim() || e.activite.trim()),
      }))
      .filter((p) => p.titre.trim() || p.echeances.length > 0),
    fournitures: cctp.fournitures.filter((f) => f.intitule.trim() || f.description.trim()),
    sdmaq: cctp.sdmaq.filter((c) => c.texte.trim() || c.points.trim()),
    annexePlanningPhases: cctp.annexePlanningPhases.filter((p) => p.titre.trim() || p.description.trim()),
  };
}

/** CCTP officiel (modèle Boulangi'X) → document contractuel : sections 1 à 13. */
export function contractuelDepuisCctp(
  brut: ContenuCCTP,
  nomProjet: string,
  celluleId?: string,
): DonneesDocumentContractuel {
  const cctp = nettoyerContenuCctp(brut);
  const cfg = CONFIG_ORGANISATION.cctp;

  const blocsTerminologie: BlocContractuel[] = [];
  if (cctp.termes.length > 0) {
    blocsTerminologie.push({ type: "paragraphe", texte: "Dans l’ensemble du document, les termes suivants seront utilisés :" });
    for (const t of cctp.termes) {
      blocsTerminologie.push({ type: "libelle", libelle: t.terme.trim() || TIRET, texte: t.definition.trim() });
    }
  }
  blocsTerminologie.push(tableauSigles(cctp.sigles.map((s) => ({ sigle: s.sigle.trim(), signification: s.signification.trim() }))));

  const blocsPostes: BlocContractuel[] = [];
  for (const poste of cctp.postes) {
    blocsPostes.push({ type: "intertitre", texte: `${poste.titre.trim() || "Poste"} :` });
    for (const e of poste.echeances) {
      blocsPostes.push({ type: "libelle", libelle: e.echeance.trim() || TIRET, texte: e.activite.trim(), retrait: true });
    }
  }
  if (blocsPostes.length === 0) blocsPostes.push(paragraphe(""));

  const blocsFournitures: BlocContractuel[] = [];
  if (cctp.clauseFournitureBase.trim()) blocsFournitures.push({ type: "paragraphe", texte: cctp.clauseFournitureBase.trim() });
  for (const f of cctp.fournitures) {
    blocsFournitures.push({ type: "libelle", libelle: f.intitule.trim() || TIRET, texte: f.description.trim(), puce: true });
  }
  if (blocsFournitures.length === 0) blocsFournitures.push(paragraphe(""));

  const blocsSdmaq = cctp.sdmaq.flatMap(blocsClause);

  const lieuLivraison = [cctp.livraisonReceveur, cctp.livraisonAdresse, cctp.livraisonVille]
    .map((l) => l.trim())
    .filter(Boolean);

  const sections: SectionContractuelle[] = [
    { titre: "Objet", blocs: [paragraphe(cctp.objet)] },
    { titre: "Principaux documents de référence", blocs: blocsDocumentsReference(cctp.documentsReference) },
    { titre: "Terminologie, sigles et abréviations", blocs: blocsTerminologie },
    { titre: "Contexte du besoin", blocs: [paragraphe(cctp.contexteBesoin)] },
    {
      titre: "Parties prenantes :",
      blocs: [],
      sousSections: [
        {
          titre: "Pouvoir adjudicateur",
          blocs: [
            { type: "paragraphe", texte: `Le pouvoir adjudicateur est le ${cctp.pouvoirAdjudicateurNom.trim() || TIRET} :` },
            ...lignes(cctp.pouvoirAdjudicateurAdresse).map((l) => ({ type: "paragraphe" as const, texte: l })),
          ],
        },
        {
          titre: "Partenaire du projet",
          blocs: [
            { type: "paragraphe", texte: `Le titulaire du marché est la société ${cctp.titulaireSociete.trim() || TIRET} :` },
            ...lignes(cctp.titulaireAdresse).map((l) => ({ type: "paragraphe" as const, texte: l })),
          ],
        },
      ],
    },
    {
      titre: "Correspondants",
      blocs: [
        { type: "libelle", libelle: "Pour l’acheteur", texte: cctp.correspondantAcheteur.trim() || TIRET },
        { type: "libelle", libelle: "Pour le titulaire", texte: cctp.correspondantTitulaire.trim() || TIRET },
      ],
    },
    {
      titre: "Exigences techniques",
      blocs: blocsDefinitionsExigences(),
      sousSections: sousSectionsExigences(cctp.rubriquesExigences),
    },
    {
      titre: "Conditions d’exécution des prestations ou conditions de réalisation des fournitures",
      blocs: [],
      sousSections: [
        { titre: "Conditions d’exécution et de réalisation", blocs: blocsPostes },
        { titre: "Fournitures attendues", blocs: blocsFournitures },
      ],
    },
    {
      titre: "Spécification du management et d’assurance qualité (SDMAQ)",
      blocs: blocsSdmaq.length > 0 ? blocsSdmaq : [paragraphe("")],
    },
    {
      titre: "Livraison",
      blocs: [],
      sousSections: [
        {
          titre: "Conditions matérielles de livraison",
          blocs: [
            { type: "paragraphe", texte: "La livraison du logiciel et des documents se fera à :" },
            ...(lieuLivraison.length > 0
              ? lieuLivraison.map((l) => ({ type: "paragraphe" as const, texte: l }))
              : [paragraphe("")]),
          ],
        },
        { titre: "Bordereau de livraison", blocs: blocsClause(cctp.bordereauLivraison) },
      ],
    },
    {
      titre: "Conditions d’acceptation des prestations/des fournitures",
      blocs: [],
      sousSections: [
        { titre: "Critères d’acceptation", blocs: blocsClause(cctp.criteresAcceptation) },
        { titre: "Les opérations de vérification", blocs: blocsClause(cctp.operationsVerification) },
        { titre: "Décisions à la suite des opérations de vérification", blocs: [paragraphe(cctp.decisionsVerification)] },
      ],
    },
    { titre: "Garantie", blocs: [paragraphe(cctp.garantie)] },
    {
      titre: "Annexes",
      blocs: [],
      sousSections: [
        {
          titre: "Annexe 1 : Schéma générique.",
          blocs: blocsAnnexeSchema(cctp.annexeSchemaDescription, cctp.annexeSchemaImageDataUrl),
        },
        { titre: "Annexe 2 : Planning prévisionnel", blocs: blocsPlanning(cctp.annexePlanningPhases) },
      ],
    },
  ];

  // Sous-sections sans contenu : afficher un tiret plutôt qu'un titre orphelin.
  for (const sec of sections) {
    for (const ss of sec.sousSections ?? []) {
      if (ss.blocs.length === 0) ss.blocs.push(paragraphe(""));
    }
  }

  return {
    intitule: cfg.titre,
    nomProjet,
    objet: cctp.objet.trim(),
    justificationBesoin: cctp.justificationBesoin.trim(),
    anneeNotificationMarche: cctp.anneeNotificationMarche.trim(),
    modifications: cctp.modifications.map((m) => ({
      indiceDate: m.indiceDate.trim(),
      descriptif: m.descriptif.trim(),
      partiesConcernees: m.partiesConcernees.trim(),
    })),
    sections,
    mentionApprobation: cfg.mentionApprobation,
    signataires: signatairesOuDefaut(cctp.signataires, celluleId),
    piedDePage: cfg.titre,
  };
}

/** Entrées du sommaire (numérotation 1., 1.1.) dérivées des sections. */
export function entreesSommaire(doc: DonneesDocumentContractuel): { numero: string; titre: string; niveau: 1 | 2 }[] {
  return doc.sections.flatMap((sec, si) => [
    { numero: `${si + 1}.`, titre: sec.titre, niveau: 1 as const },
    ...(sec.sousSections ?? []).map((ss, ssi) => ({
      numero: `${si + 1}.${ssi + 1}.`,
      titre: ss.titre,
      niveau: 2 as const,
    })),
  ]);
}
