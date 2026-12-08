/**
 * Builders déclaratifs de documents (STB, CDC, CCTP, CCAP, Programme d'essai,
 * Rapport d'essai, Fiche descriptive de projet).
 * Partagés entre l'aperçu client temps réel et les générateurs PDF / LibreOffice (.odt).
 * TODO: adapter les libellés et la structure exacte dès réception des templates officiels.
 */
import {
  CATEGORIES_EVALUATION,
  LIBELLE_AVIS_RAPPORT,
  LIBELLE_STATUT_ADMIN,
  LIBELLE_STATUT_TEST_OBJECTIF,
  TypeDocumentGenere,
  calculerCompletionFicheDescriptive,
  calculerSyntheseEssais,
  calculerSyntheseFE,
  creerEvaluationCelluleVide,
  creerFicheDescriptiveVide,
  estPointNonRetourFinancement,
  formaterCodeExigenceCdc,
  genererTrigramme,
  type CategorieEvaluation,
  type DossierParcours,
  type Projet,
  type ReponseTestSubjectif,
} from "@/domain";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import { aujourdhuiISO } from "@/lib/dates";
import { formaterDate, formaterMontant } from "@/lib/utils";
import { contractuelDepuisCctp } from "./contractuel";
import { LIBELLE_STATUT_FDP, compterCadresRenseignes, resoudreFicheProduit } from "./fiche-produit";
import type { BlocContractuel, DocumentModele, DonneesDocumentFE, DonneesDocumentPE } from "./types";

const v = (s: string | null | undefined, defaut = "Non renseigné") => (s && s.trim() ? s.trim() : defaut);
const LIBELLE_CDC: Record<DossierParcours["cdc"]["statut"], string> = {
  NON_DEMARRE: "Non démarré",
  EN_COURS: "En cours de rédaction",
  FINALISE: "Finalisé",
  NON_REQUIS: "Non requis (facultatif)",
};

export interface ContexteDocument {
  projetNom: string;
  projetCode: string;
  celluleId?: string;
  celluleNom: string;
  programmeNom?: string | null;
  suiveurNom?: string;
  porteurNom?: string | null;
}

function formaterDateSlash(iso: string | null | undefined): string {
  if (!iso) return "jj/mm/aaaa";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "jj/mm/aaaa";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function construireDocumentSTB(
  ctx: ContexteDocument,
  stb: DossierParcours["stb"],
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const dateEmission = formaterDateSlash(stb.dateEmission ?? stb.soumisLe ?? aujourdhuiISO());
  const poc = stb.poc.trim() || ctx.porteurNom?.trim() || "";
  const devTexte = [
    `P1 : ${v(stb.developpementP1, "—")}`,
    `P2 : ${v(stb.developpementP2, "—")}`,
    `P3 : ${v(stb.developpementP3, "—")}`,
  ].join("\n");

  return {
    type: TypeDocumentGenere.STB,
    celluleId: ctx.celluleId,
    titre: "SPECIFICATION TECHNIQUE DU BESOIN",
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: `STB-${ctx.projetCode}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: stb.soumis ? "STB soumise" : "Brouillon",
    stbOfficiel: {
      nomProjet: ctx.projetNom,
      dateEmission,
      delai: stb.delai,
      priorite: stb.priorite,
      budget: stb.budget.trim(),
      division: stb.division.trim(),
      specialite: stb.specialite.trim(),
      poc,
      casUsage: stb.casUsage.trim(),
      contraintes: stb.contraintes.trim(),
      developpementP1: stb.developpementP1.trim(),
      developpementP2: stb.developpementP2.trim(),
      developpementP3: stb.developpementP3.trim(),
      divers: stb.divers.trim(),
    },
    metadonnees: [
      { label: "Nom du projet", valeur: ctx.projetNom },
      { label: "Date d'émission", valeur: dateEmission },
      { label: "Délai", valeur: stb.delai },
      { label: "Priorité", valeur: stb.priorite },
      { label: "Budget", valeur: v(stb.budget) },
      { label: "Division", valeur: v(stb.division) },
      { label: "Spécialité", valeur: v(stb.specialite) },
      { label: "POC", valeur: v(poc) },
    ],
    sections: [
      {
        titre: "Cas d'usage",
        paragraphes: [v(stb.casUsage)],
      },
      {
        titre: "Contraintes",
        paragraphes: [v(stb.contraintes, "Aucune contrainte signalée")],
      },
      {
        titre: "Développement",
        paragraphes: [devTexte],
      },
      {
        titre: "Divers",
        paragraphes: [v(stb.divers, "—")],
      },
    ],
    piedDePage: `${cfg.identite.nomApplication} · ${ctx.projetCode} · Spécification Technique du Besoin`,
  };
}

export function construireDocumentCDC(
  ctx: ContexteDocument,
  cdc: DossierParcours["cdc"],
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const modifications = cdc.modifications
    .filter((m) => m.indiceDate.trim() || m.descriptif.trim() || m.partiesConcernees.trim())
    .map((m) => ({
      indiceDate: m.indiceDate.trim(),
      descriptif: m.descriptif.trim(),
      partiesConcernees: m.partiesConcernees.trim(),
    }));

  const documentsReference = cdc.documentsReference
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sigles = cdc.sigles
    .filter((s) => s.sigle.trim() || s.signification.trim())
    .map((s) => ({ sigle: s.sigle.trim(), signification: s.signification.trim() }));

  const rubriquesExigences = cdc.rubriquesExigences
    .map((r) => ({
      titre: r.titre.trim(),
      exigences: r.exigences
        .filter((ex) => ex.description.trim().length > 0)
        .map((ex) => ({ priorite: ex.priorite, description: ex.description.trim() })),
    }))
    .filter((r) => r.titre.length > 0 || r.exigences.length > 0);

  const annexePlanningPhases = cdc.annexePlanningPhases
    .filter((p) => p.titre.trim() || p.description.trim())
    .map((p) => ({ titre: p.titre.trim(), description: p.description.trim() }));

  const signatairesSaisis = (cdc.signataires ?? [])
    .filter((s) => s.lieuDate.trim() || s.titre.trim() || s.nom.trim() || s.fonction.trim())
    .map((s) => ({
      lieuDate: s.lieuDate.trim(),
      titre: s.titre.trim(),
      nom: s.nom.trim(),
      fonction: s.fonction.trim(),
    }));
  const signataires =
    signatairesSaisis.length > 0
      ? signatairesSaisis
      : cfg.signatairesParDefaut.map((s) => ({
          lieuDate: s.lieuDate,
          titre: s.titre,
          nom: s.nom,
          fonction: s.fonction,
        }));

  const exigencesParagraphes = rubriquesExigences.flatMap((r, ri) => [
    `6.${ri + 1}. ${r.titre || `Rubrique ${ri + 1}`}`,
    ...r.exigences.map(
      (ex, ei) => `${formaterCodeExigenceCdc(r.titre, ri, ei)} : (${ex.priorite}) ${ex.description}`,
    ),
  ]);

  return {
    type: TypeDocumentGenere.CDC,
    celluleId: ctx.celluleId,
    titre: "CAHIER DES CHARGES (CDC)",
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: `CDC-${ctx.projetCode}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: LIBELLE_CDC[cdc.statut],
    avertissement:
      cdc.statut === "NON_REQUIS"
        ? {
            variante: "info",
            titre: "Document facultatif écarté",
            texte: "La cellule a indiqué que ce projet ne nécessite pas de Cahier des Charges formel.",
          }
        : undefined,
    cdcOfficiel: {
      nomProjet: ctx.projetNom,
      objet: cdc.objet.trim(),
      justificationBesoin: cdc.justificationBesoin.trim(),
      anneeNotificationMarche: cdc.anneeNotificationMarche.trim(),
      modifications,
      documentsReference,
      sigles,
      contexteBesoin: cdc.contexteBesoin.trim(),
      correspondants: cdc.correspondants.trim(),
      rubriquesExigences,
      annexeSchemaDescription: cdc.annexeSchemaDescription.trim(),
      annexeSchemaImageDataUrl: cdc.annexeSchemaImageDataUrl,
      annexePlanningPhases,
      signataires,
    },
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Cellule en charge", valeur: ctx.celluleNom },
      { label: "Suiveur de projet", valeur: v(ctx.suiveurNom, "—") },
      { label: "Statut du document", valeur: LIBELLE_CDC[cdc.statut] },
    ],
    sections: [
      { titre: "1. Objet", paragraphes: [v(cdc.objet)] },
      {
        titre: "2. Principaux documents de référence",
        paragraphes: documentsReference.length > 0 ? documentsReference : ["Non renseigné"],
      },
      {
        titre: "3. Terminologie, sigles et abréviations",
        tableau: {
          entetes: ["Sigle", "Signification"],
          lignes: sigles.length > 0 ? sigles.map((s) => [s.sigle, s.signification]) : [["—", "—"]],
        },
      },
      { titre: "4. Contexte du besoin", paragraphes: [v(cdc.contexteBesoin)] },
      { titre: "5. Correspondants", paragraphes: [v(cdc.correspondants)] },
      {
        titre: "6. Exigences techniques",
        paragraphes: exigencesParagraphes.length > 0 ? exigencesParagraphes : ["Aucune exigence renseignée."],
      },
      {
        titre: "7. Annexes",
        champs: [
          { label: "Annexe 1 : Schéma générique", valeur: v(cdc.annexeSchemaDescription) },
          {
            label: "Annexe 2 : Planning prévisionnel",
            valeur: annexePlanningPhases.map((p) => `${p.titre} : ${p.description}`).join("\n") || "Non renseigné",
          },
        ],
      },
    ],
    piedDePage: `${cfg.identite.piedDePageCellule} · ${ctx.projetCode} · Cahier des Charges`,
  };
}

export function construireDocumentCCTP(
  ctx: ContexteDocument,
  parcours: DossierParcours,
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const { cctp, statutAdmin } = parcours;
  const contractuel = contractuelDepuisCctp(cctp, ctx.projetNom, ctx.celluleId);
  const version = Math.max(1, cctp.version);
  return {
    type: TypeDocumentGenere.CCTP,
    celluleId: ctx.celluleId,
    titre: CONFIG_ORGANISATION.cctp.titre,
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: `CCTP-${ctx.projetCode}-V${version}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: `${LIBELLE_STATUT_ADMIN[statutAdmin]} (v${version})`,
    contractuel,
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Cellule rédactrice", valeur: ctx.celluleNom },
      { label: "Version du CCTP", valeur: `v${version}` },
      { label: "Dernière soumission à la SA", valeur: cctp.soumisLe ? formaterDate(cctp.soumisLe) : "Non encore soumis" },
    ],
    sections: contractuel.sections.map((sec, si) => ({
      titre: `${si + 1}. ${sec.titre}`,
      paragraphes: [
        ...sec.blocs.map(texteBloc),
        ...(sec.sousSections ?? []).flatMap((ss, ssi) => [
          `${si + 1}.${ssi + 1}. ${ss.titre}`,
          ...ss.blocs.map(texteBloc),
        ]),
      ].filter(Boolean),
    })),
    piedDePage: `${cfg.identite.nomApplication} · ${ctx.projetCode} · CCTP`,
  };
}

/** Représentation texte brute d'un bloc (repli générique et indexation). */
function texteBloc(b: BlocContractuel): string {
  switch (b.type) {
    case "paragraphe":
    case "intertitre":
      return b.texte;
    case "puces":
      return b.elements.map((e) => `• ${e}`).join("\n");
    case "libelle":
      return `${b.puce ? "• " : ""}${b.libelle} : ${b.texte}`;
    case "exigence":
      return `${b.code} : (${b.priorite}) ${b.description}`;
    case "tableau":
      return b.lignes.map((l) => l.join(" | ")).join("\n");
    case "image":
      return "";
  }
}

export function construireDocumentCCAP(
  ctx: ContexteDocument,
  parcours: DossierParcours,
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const { ccap, marche, statutAdmin } = parcours;
  const nonRetour = estPointNonRetourFinancement(parcours);
  return {
    type: TypeDocumentGenere.CCAP,
    celluleId: ctx.celluleId,
    titre: "Cahier des Clauses Administratives Particulières (CCAP)",
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: marche.referenceMarche || `CCAP-${ctx.projetCode}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: LIBELLE_STATUT_ADMIN[statutAdmin],
    avertissement: nonRetour
      ? {
          variante: "succes",
          titre: "Acte d'engagement signé — Point de non-retour sur le financement",
          texte: `CCAP signé (${v(marche.ccapSigneNomFichier, "pièce jointe")}) le ${marche.dateSignatureActe ? formaterDate(marche.dateSignatureActe) : "—"} pour ${marche.montantEngageCentimes !== null ? formaterMontant(marche.montantEngageCentimes) : "montant non précisé"}.`,
        }
      : undefined,
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Cellule bénéficiaire", valeur: ctx.celluleNom },
      { label: "Référence marché", valeur: v(marche.referenceMarche, "En attente de dépôt") },
      { label: "Date de dépôt du marché", valeur: marche.dateDepot ? formaterDate(marche.dateDepot) : "Non déposé" },
      {
        label: "Montant engagé",
        valeur: marche.montantEngageCentimes !== null ? formaterMontant(marche.montantEngageCentimes) : "Non chiffré",
      },
      { label: "Statut juridique", valeur: nonRetour ? "Acte d'engagement signé" : "En préparation / validation" },
    ],
    sections: [
      {
        titre: "1. Clauses administratives générales",
        paragraphes: [v(ccap.clausesAdministratives)],
      },
      {
        titre: "2. Conditions financières, pénalités et garanties",
        champs: [
          { label: "Modalités de paiement", valeur: v(ccap.modalitesPaiement) },
          { label: "Pénalités de retard", valeur: v(ccap.penalitesRetard) },
          { label: "Garanties et assurances", valeur: v(ccap.garantiesAssurances) },
        ],
      },
    ],
    piedDePage: `${cfg.identite.nomApplication} · ${ctx.projetCode} · CCAP`,
  };
}

export function construireDocumentProgrammeEssai(
  ctx: ContexteDocument,
  programme: DossierParcours["programmeEssai"],
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const splitLignes = (s: string | null | undefined) =>
    (s ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

  const evolutions = (programme.evolutions ?? [])
    .filter((e) => e.edition.trim() || e.date.trim() || e.nature.trim())
    .map((e) => ({ edition: e.edition.trim(), date: e.date.trim(), nature: e.nature.trim() }));

  const photos = (programme.photos ?? [])
    .filter((p) => p.dataUrl.trim().length > 0)
    .map((p, idx, arr) => ({
      dataUrl: p.dataUrl,
      nom: p.nom.trim() || `Photo ${idx + 1}`,
      legende: p.legende.trim(),
      principale: arr.some((x) => x.principale) ? p.principale : idx === 0,
    }));

  const abreviations = (programme.abreviations ?? [])
    .filter((a) => a.sigle.trim() || a.signification.trim())
    .map((a) => ({ sigle: a.sigle.trim(), signification: a.signification.trim() }));

  const configurations = (programme.configurations ?? [])
    .filter((c) => c.numero.trim() || c.produit.trim() || c.nom.trim())
    .map((c) => ({ numero: c.numero.trim(), produit: c.produit.trim(), nom: c.nom.trim() }));

  const criteresParCategorie = CATEGORIES_EVALUATION.map((cat) => ({
    categorie: cat.id as CategorieEvaluation,
    libelle: cat.libelle,
    titrePe: cat.titrePe,
    description: cat.description,
    criteres: (programme.criteres ?? [])
      .filter((c) => c.categorie === cat.id && c.intitule.trim().length > 0)
      .map((c) => ({
        intitule: c.intitule.trim(),
        methodologie: c.methodologie.trim(),
        configuration: c.configuration.trim(),
        mesures: c.mesures.trim(),
        materielNecessaire: c.materielNecessaire.trim(),
      })),
  }));

  const peOfficiel: DonneesDocumentPE = {
    nomProjet: ctx.projetNom,
    auteur: (programme.auteur || ctx.suiveurNom || "").trim(),
    numeroDocument: (programme.numeroDocument || `PE-${ctx.projetCode}`).trim(),
    titreEvaluation: (programme.titreEvaluation || programme.objectifGeneral || ctx.projetNom).trim(),
    evolutions: evolutions.length > 0 ? evolutions : [{ edition: "01", date: "", nature: "Édition originale" }],
    nomProduit: (programme.nomProduit || ctx.projetNom).trim(),
    photos,
    fabricant: (programme.fabricant || "").trim(),
    referencesProduit: (programme.referencesProduit || "").trim(),
    versionTestee: (programme.versionTestee || "").trim(),
    dateEssais: (programme.dateEssais || "").trim(),
    testeurs: (programme.testeurs || "").trim(),
    destinatairesExternes: splitLignes(programme.destinatairesExternes),
    destinatairesInternes: splitLignes(programme.destinatairesInternes),
    referencesDoc: splitLignes(programme.referencesDoc),
    abreviations,
    contexteGeneral: (programme.contexteGeneral || "").trim(),
    descriptionMateriel: (programme.descriptionMateriel || "").trim(),
    objectifGeneral: (programme.objectifGeneral || programme.titreEvaluation || "").trim(),
    configurations,
    criteresParCategorie,
    objectifsCalendaires: (programme.objectifsCalendaires || "").trim(),
    contraintesChronologiques: (programme.contraintesChronologiques || programme.conditionsEssai || "").trim(),
    conventionPreuve: (programme.conventionPreuve || "").trim(),
    annexesTexte: (programme.annexesTexte || "").trim(),
  };

  const totalCriteres = criteresParCategorie.reduce((n, g) => n + g.criteres.length, 0);

  return {
    type: TypeDocumentGenere.PROGRAMME_ESSAI,
    celluleId: ctx.celluleId,
    titre: CONFIG_ORGANISATION.pe.titre,
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: `PE-${ctx.projetCode}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut:
      programme.campagneSubjectiveStatut === "OUVERTE"
        ? "Campagne ouverte aux opérateurs"
        : programme.campagneSubjectiveStatut === "CLOTUREE"
          ? "Campagne clôturée"
          : "En préparation",
    peOfficiel,
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Produit évalué", valeur: peOfficiel.nomProduit },
      { label: "Cellule pilote", valeur: ctx.celluleNom },
      { label: "Auteur", valeur: v(peOfficiel.auteur, v(ctx.suiveurNom, "—")) },
      { label: "Critères d'évaluation définis", valeur: `${totalCriteres} critère(s) sur 4 catégories` },
      { label: "Tests objectifs (legacy)", valeur: `${programme.testsObjectifs.length} critère(s)` },
    ],
    sections: [
      {
        titre: "1. Destinataires & Références",
        champs: [
          { label: "Diffusion externe", valeur: peOfficiel.destinatairesExternes.join(", ") || "—" },
          { label: "Diffusion interne", valeur: peOfficiel.destinatairesInternes.join(", ") || "—" },
          { label: "Références", valeur: peOfficiel.referencesDoc.join("\n") || "—" },
        ],
      },
      {
        titre: "4 & 5. Contexte général & Description du matériel",
        champs: [
          { label: "Contexte général", valeur: v(peOfficiel.contexteGeneral, "—") },
          { label: "Description du matériel", valeur: v(peOfficiel.descriptionMateriel, "—") },
          { label: "Objectif général", valeur: v(peOfficiel.objectifGeneral, "—") },
        ],
      },
      {
        titre: "6. Programme détaillé des essais (4 catégories)",
        ...(totalCriteres > 0
          ? {
              tableau: {
                entetes: ["Catégorie", "Critère", "Méthodologie", "Configuration", "Mesures"],
                lignes: criteresParCategorie.flatMap((g) =>
                  g.criteres.map((c) => [g.libelle, c.intitule, v(c.methodologie, "—"), v(c.configuration, "—"), v(c.mesures, "—")]),
                ),
              },
            }
          : programme.testsObjectifs.length > 0
            ? {
                tableau: {
                  entetes: ["Code", "Critère technique", "Méthode", "Cible", "Résultat", "Statut"],
                  lignes: programme.testsObjectifs.map((t) => [
                    t.code,
                    t.intitule,
                    v(t.methode, "—"),
                    v(t.cibleAttendue, "—"),
                    v(t.resultatMesure, "En attente"),
                    LIBELLE_STATUT_TEST_OBJECTIF[t.statut],
                  ]),
                },
              }
            : { paragraphes: ["Aucun critère d'évaluation défini pour le moment."] }),
      },
      {
        titre: "7 à 9. Calendrier et convention de preuve",
        champs: [
          { label: "Objectifs calendaires", valeur: v(peOfficiel.objectifsCalendaires, "—") },
          { label: "Contraintes chronologiques", valeur: v(peOfficiel.contraintesChronologiques, "—") },
          { label: "Convention de preuve", valeur: v(peOfficiel.conventionPreuve, "—") },
        ],
      },
    ],
    piedDePage: `${cfg.identite.entetePe} · ${ctx.projetCode} · Programme d'Évaluation`,
  };
}

export function construireDocumentFicheEvaluation(
  ctx: ContexteDocument,
  programme: DossierParcours["programmeEssai"],
  reponses: readonly ReponseTestSubjectif[],
  nomsParticipants: ReadonlyMap<string, string> = new Map(),
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const synthese = calculerSyntheseFE(programme, reponses, nomsParticipants);
  const evalCellule = programme.evaluationCellule ?? creerEvaluationCelluleVide();
  const noteFmt = (n: number | null) => (n !== null ? `${n.toFixed(2)} / 5` : "—");

  const evaluateurs: DonneesDocumentFE["evaluateurs"] = [
    {
      cle: "CELLULE",
      onglet: "CELLULE",
      trigramme: evalCellule.trigramme?.trim() || "CEL",
      nom: "Cellule",
      estCellule: true,
      remarquesParCategorie: evalCellule.remarquesParCategorie ?? {},
    },
    ...reponses.map((r, idx) => {
      const nom = nomsParticipants.get(r.participantId) ?? r.participantId;
      return {
        cle: r.participantId,
        onglet: `TEST ${String(idx + 1).padStart(2, "0")}`,
        trigramme: r.trigramme?.trim() || genererTrigramme(nom),
        nom,
        estCellule: false,
        remarquesParCategorie: r.remarquesParCategorie ?? {},
      };
    }),
  ];

  const categories: DonneesDocumentFE["categories"] = synthese.categories.map((cat) => ({
    categorie: cat.categorie,
    titreFe: cat.titreFe,
    moyenne: cat.moyenne,
    criteres: cat.criteres.map((c) => ({
      id: c.id,
      intitule: c.intitule,
      noteCellule: c.noteCellule,
      notesParEvaluateur: [c.noteCellule, ...c.notesOperateurs.map((o) => o.note)],
      observationsParEvaluateur: [c.observationCellule, ...c.notesOperateurs.map((o) => o.observation)],
      moyenne: c.moyenne,
    })),
  }));

  const feOfficiel: DonneesDocumentFE = {
    nomProjet: ctx.projetNom,
    nomProduit: (programme.nomProduit || ctx.projetNom).trim(),
    numeroDocument: (programme.numeroDocument || `FE-${ctx.projetCode}`).trim(),
    dateGeneration: aujourdhuiISO(),
    evaluateurs,
    categories,
    moyenneGenerale: synthese.moyenneGenerale,
    pyramide: synthese.pyramide,
    nbRepondantsOperateurs: synthese.nbRepondantsOperateurs,
    tauxRecommandation: synthese.tauxRecommandation,
  };

  return {
    type: TypeDocumentGenere.FICHE_EVALUATION,
    celluleId: ctx.celluleId,
    titre: CONFIG_ORGANISATION.fe.titre,
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: `FE-${ctx.projetCode}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut:
      synthese.moyenneGenerale !== null
        ? `Moyenne générale ${synthese.moyenneGenerale.toFixed(2)} / 5`
        : "En cours d'évaluation",
    feOfficiel,
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Critères évalués (cellule)", valeur: `${synthese.nbCriteresNotesCellule} / ${synthese.nbCriteresTotal}` },
      { label: "Avis opérateurs", valeur: `${synthese.nbRepondantsOperateurs}` },
      { label: "Moyenne générale", valeur: noteFmt(synthese.moyenneGenerale) },
    ],
    sections: [
      {
        titre: "Pyramide des statistiques (3 axes)",
        champs: [
          { label: "Ergonomie", valeur: noteFmt(synthese.pyramide.ergonomie) },
          { label: "Performance", valeur: noteFmt(synthese.pyramide.performance) },
          { label: "Robustesse", valeur: noteFmt(synthese.pyramide.robustesse) },
        ],
      },
      ...categories.map((cat) => ({
        titre: `${cat.titreFe} (${noteFmt(cat.moyenne)})`,
        ...(cat.criteres.length > 0
          ? {
              tableau: {
                entetes: ["Critère", ...evaluateurs.map((e) => `${e.onglet} (${e.trigramme})`), "Moyenne"],
                lignes: cat.criteres.map((c) => [
                  c.intitule,
                  ...c.notesParEvaluateur.map((n) => (n !== null ? `${n}/5` : "—")),
                  noteFmt(c.moyenne),
                ]),
              },
            }
          : { paragraphes: ["Aucun critère défini dans cette catégorie."] }),
      })),
    ],
    piedDePage: `${cfg.identite.nomApplication} · ${ctx.projetCode} · Fiche d'Évaluation`,
  };
}

export function construireDocumentRapportEssai(
  ctx: ContexteDocument,
  parcours: DossierParcours,
  reponses: readonly ReponseTestSubjectif[],
  nomsParticipants: ReadonlyMap<string, string> = new Map(),
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const synthese = calculerSyntheseEssais(parcours.programmeEssai, reponses);
  const utiliseCriteresFE = (parcours.programmeEssai.criteres?.length ?? 0) > 0;
  const syntheseFE = utiliseCriteresFE
    ? calculerSyntheseFE(parcours.programmeEssai, reponses, nomsParticipants)
    : null;

  return {
    type: TypeDocumentGenere.RAPPORT_ESSAI,
    celluleId: ctx.celluleId,
    titre: "Rapport d'Essai Consolidé",
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: `RE-${ctx.projetCode}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: parcours.rapportEssai.finalise
      ? `Finalisé · ${LIBELLE_AVIS_RAPPORT[parcours.rapportEssai.recommandation]}`
      : `Synthèse provisoire (${LIBELLE_AVIS_RAPPORT[parcours.rapportEssai.recommandation]})`,
    metadonnees: syntheseFE
      ? [
          { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
          { label: "Cellule", valeur: ctx.celluleNom },
          {
            label: "Critères notés par la cellule",
            valeur: `${syntheseFE.nbCriteresNotesCellule} / ${syntheseFE.nbCriteresTotal}`,
          },
          { label: "Avis opérateurs", valeur: `${syntheseFE.nbRepondantsOperateurs} participant(s)` },
          {
            label: "Moyenne générale (FE)",
            valeur: syntheseFE.moyenneGenerale !== null ? `${syntheseFE.moyenneGenerale.toFixed(2)} / 5` : "En attente",
          },
          {
            label: "Taux de recommandation",
            valeur: syntheseFE.tauxRecommandation !== null ? `${syntheseFE.tauxRecommandation} %` : "—",
          },
        ]
      : [
          { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
          { label: "Cellule", valeur: ctx.celluleNom },
          {
            label: "Tests objectifs conformes",
            valeur:
              synthese.objectifs.tauxConformite !== null
                ? `${synthese.objectifs.conformes}/${synthese.objectifs.conformes + synthese.objectifs.nonConformes} (${synthese.objectifs.tauxConformite} %)`
                : `${synthese.objectifs.total} défini(s), en attente de résultat`,
          },
          {
            label: "Réponses tests subjectifs",
            valeur: `${synthese.subjectifs.nbRepondants} participant(s)`,
          },
          {
            label: "Moyenne globale subjective",
            valeur: synthese.subjectifs.moyenneGlobale !== null ? `${synthese.subjectifs.moyenneGlobale} / 5` : "En attente",
          },
          {
            label: "Taux de recommandation",
            valeur: synthese.subjectifs.tauxRecommandation !== null ? `${synthese.subjectifs.tauxRecommandation} %` : "—",
          },
        ],
    sections: [
      ...(syntheseFE
        ? [
            {
              titre: "1. Synthèse par catégorie et pyramide des statistiques (FE)",
              tableau: {
                entetes: ["Catégorie", "Critères notés", "Dont cellule", "Moyenne / 5"],
                lignes: syntheseFE.categories.map((cat) => [
                  cat.libelle,
                  `${cat.nbCriteresNotes} / ${cat.nbCriteres}`,
                  String(cat.nbNotesCellule),
                  cat.moyenne !== null ? `${cat.moyenne.toFixed(2)} / 5` : "—",
                ]),
              },
            },
            {
              titre: "2. Détail des critères évalués (Cellule & Opérateurs)",
              tableau: {
                entetes: ["Catégorie", "Critère", "Cellule", "Nb notes", "Moyenne / 5"],
                lignes: syntheseFE.categories.flatMap((cat) =>
                  cat.criteres.map((c) => [
                    cat.libelle,
                    c.intitule,
                    c.noteCellule !== null ? `${c.noteCellule}/5` : "Opérateurs",
                    String(c.nbNotes),
                    c.moyenne !== null ? `${c.moyenne.toFixed(2)} / 5` : "—",
                  ]),
                ),
              },
            },
          ]
        : [
            {
              titre: "1. Bilan des tests objectifs (cellule)",
              ...(parcours.programmeEssai.testsObjectifs.length > 0
                ? {
                    tableau: {
                      entetes: ["Code", "Critère", "Attendu", "Mesuré", "Statut", "Commentaire"],
                      lignes: parcours.programmeEssai.testsObjectifs.map((t) => [
                        t.code,
                        t.intitule,
                        v(t.cibleAttendue, "—"),
                        v(t.resultatMesure, "—"),
                        LIBELLE_STATUT_TEST_OBJECTIF[t.statut],
                        v(t.commentaire, "—"),
                      ]),
                    },
                  }
                : { paragraphes: ["Aucun test objectif enregistré."] }),
            },
            {
              titre: "2. Moyennes par critère du test subjectif (tous opérateurs)",
              tableau: {
                entetes: ["Catégorie", "Critère évalué", "Nb avis", "Moyenne / 5"],
                lignes: synthese.subjectifs.parQuestion.map((q) => [
                  q.categorie,
                  q.intitule,
                  String(q.nbNotes),
                  q.moyenne !== null ? `${q.moyenne.toFixed(2)} / 5` : "—",
                ]),
              },
            },
          ]),
      ...(reponses.length > 0
        ? [
            {
              titre: "3. Avis individuels des opérateurs",
              tableau: {
                entetes: ["Participant", "Recommandé", "Avis général", "Points positifs / à améliorer"],
                lignes: reponses.map((r) => [
                  nomsParticipants.get(r.participantId) ?? r.participantId,
                  r.recommande ? "Oui" : "Non",
                  v(r.avisGeneral, "—"),
                  `+ ${v(r.pointsPositifs, "—")} / - ${v(r.pointsNegatifs, "—")}`,
                ]),
              },
            },
          ]
        : []),
      {
        titre: "4. Conclusion et recommandation finale",
        champs: [
          { label: "Avis de synthèse", valeur: LIBELLE_AVIS_RAPPORT[parcours.rapportEssai.recommandation] },
          { label: "Conclusion", valeur: v(parcours.rapportEssai.conclusion, "En cours de rédaction") },
          {
            label: "Date de finalisation",
            valeur: parcours.rapportEssai.finaliseLe ? formaterDate(parcours.rapportEssai.finaliseLe) : "Non encore finalisé",
          },
        ],
      },
    ],
    piedDePage: `${cfg.identite.nomApplication} · ${ctx.projetCode} · Rapport d'Essai`,
  };
}

export function construireDocumentFicheDescriptive(
  ctx: ContexteDocument,
  projet: Pick<Projet, "code" | "nom" | "description" | "objectifs" | "perimetre" | "dateDebut" | "budgetTotal">,
  parcours: DossierParcours,
  reponses: readonly ReponseTestSubjectif[],
  extras: { avancement?: number; budgetConsommeCentimes?: number } = {},
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const completion = calculerCompletionFicheDescriptive(projet, parcours);
  const fdp = resoudreFicheProduit(
    { projet, parcours, reponses, celluleNom: ctx.celluleNom, programmeNom: ctx.programmeNom },
    parcours.ficheDescriptive ?? creerFicheDescriptiveVide(),
  );
  const cadres = compterCadresRenseignes(fdp);
  const ligne = (l: string[]) => (l.length > 0 ? l.map((x) => `• ${x}`).join("\n") : "—");

  return {
    type: TypeDocumentGenere.FICHE_DESCRIPTIVE,
    celluleId: ctx.celluleId,
    titre: CONFIG_ORGANISATION.fdp.titre,
    sousTitre: `${projet.code} — ${projet.nom}`,
    reference: `FDP-${projet.code}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: `${LIBELLE_STATUT_FDP[fdp.statut]} · ${cadres.remplis}/${cadres.total} cadres renseignés`,
    fdpOfficiel: fdp,
    metadonnees: [
      { label: "Nom du matériel", valeur: fdp.identification.nomMateriel },
      { label: "Référence", valeur: v(fdp.identification.reference, "—") },
      { label: "Statut", valeur: LIBELLE_STATUT_FDP[fdp.statut] },
      { label: "Complétion du parcours", valeur: `${completion.pourcentage} %` },
      { label: "Avancement tâches", valeur: extras.avancement !== undefined ? `${extras.avancement} %` : "—" },
      {
        label: "Budget consommé",
        valeur: extras.budgetConsommeCentimes !== undefined ? formaterMontant(extras.budgetConsommeCentimes) : "—",
      },
    ],
    sections: [
      { titre: "5. Présentation", paragraphes: [v(fdp.presentation, "—")] },
      { titre: "6. Caractéristiques techniques", paragraphes: [ligne(fdp.caracteristiques)] },
      {
        titre: "7. Résultats de l'évaluation",
        tableau: {
          entetes: ["Critère", "Évaluation", "Commentaire"],
          lignes: [
            ...fdp.evaluations.map((e) => [e.critere, e.note !== null ? `${e.note}/5` : "—", v(e.commentaire, "—")]),
            ["PRIX", v(fdp.prix.montant, "—"), v(fdp.prix.commentaire, "—")],
          ],
        },
      },
      { titre: "8. Points forts", paragraphes: [ligne(fdp.pointsForts)] },
      { titre: "9. Limites", paragraphes: [ligne(fdp.limites)] },
      { titre: "10. Conditions d'emploi", paragraphes: [ligne(fdp.conditionsEmploi)] },
      { titre: "11. Retour d'expérience des opérateurs", paragraphes: [v(fdp.retourOperateurs, "—")] },
      { titre: "12. Avis cellule", paragraphes: [v(fdp.avisCellule, "—")] },
    ],
    piedDePage: `${cfg.identite.nomApplication} · ${projet.code} · Fiche Descriptive Produit`,
  };
}
