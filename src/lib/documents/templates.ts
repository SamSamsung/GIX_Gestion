/**
 * Builders déclaratifs de documents (STB, CDC, CCTP, CCAP, Programme d'essai,
 * Rapport d'essai, Fiche descriptive de projet).
 * Partagés entre l'aperçu client temps réel et les générateurs PDF / LibreOffice (.odt).
 * TODO: adapter les libellés et la structure exacte dès réception des templates officiels.
 */
import {
  LIBELLE_AVIS_RAPPORT,
  LIBELLE_STATUT_ADMIN,
  LIBELLE_STATUT_ESSAIS,
  LIBELLE_STATUT_TEST_OBJECTIF,
  TypeDocumentGenere,
  calculerCompletionFicheDescriptive,
  calculerSyntheseEssais,
  estPointNonRetourFinancement,
  formaterCodeExigenceCdc,
  type DossierParcours,
  type Projet,
  type ReponseTestSubjectif,
} from "@/domain";
import { obtenirConfigCellule } from "@/config/organisation";
import { aujourdhuiISO } from "@/lib/dates";
import { formaterDate, formaterMontant } from "@/lib/utils";
import type { DocumentModele } from "./types";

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
  return {
    type: TypeDocumentGenere.CCTP,
    celluleId: ctx.celluleId,
    titre: "Cahier des Clauses Techniques Particulières (CCTP)",
    sousTitre: `${ctx.projetCode} — ${v(cctp.objetMarche, ctx.projetNom)}`,
    reference: `CCTP-${ctx.projetCode}-V${Math.max(1, cctp.version)}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: `${LIBELLE_STATUT_ADMIN[statutAdmin]} (v${Math.max(1, cctp.version)})`,
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Cellule rédactrice", valeur: ctx.celluleNom },
      { label: "Version du CCTP", valeur: `v${Math.max(1, cctp.version)}` },
      { label: "Dernière soumission à la SA", valeur: cctp.soumisLe ? formaterDate(cctp.soumisLe) : "Non encore soumis" },
    ],
    sections: [
      {
        titre: "1. Objet du marché technique",
        paragraphes: [v(cctp.objetMarche, ctx.projetNom)],
      },
      {
        titre: "2. Description technique de la prestation / solution",
        paragraphes: [v(cctp.descriptionTechnique)],
      },
      {
        titre: "3. Clauses techniques particulières, délais et critères",
        champs: [
          { label: "Clauses techniques et normes", valeur: v(cctp.clausesTechniques) },
          { label: "Délais d'exécution", valeur: v(cctp.delaisExecution) },
          { label: "Critères techniques d'attribution", valeur: v(cctp.criteresAttribution) },
        ],
      },
      ...(cctp.historiqueSA.length > 0
        ? [
            {
              titre: "4. Historique des relectures (Cellule ⇄ Section Administration)",
              tableau: {
                entetes: ["Date", "Version", "Intervenant", "Décision", "Commentaire"],
                lignes: cctp.historiqueSA.map((h) => [
                  formaterDate(h.date),
                  `v${h.version}`,
                  h.auteurNom,
                  h.decision === "VALIDE"
                    ? "Validé par la SA"
                    : h.decision === "MODIFICATIONS_DEMANDEES"
                      ? "Modifications demandées"
                      : "Soumis à la SA",
                  v(h.commentaire, "—"),
                ]),
              },
            },
          ]
        : []),
    ],
    piedDePage: `${cfg.identite.nomApplication} · ${ctx.projetCode} · CCTP`,
  };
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
    sousTitre: `${ctx.projetCode} — ${v(parcours.cctp.objetMarche, ctx.projetNom)}`,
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
  return {
    type: TypeDocumentGenere.PROGRAMME_ESSAI,
    celluleId: ctx.celluleId,
    titre: "Programme d'Essai",
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: `PE-${ctx.projetCode}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut:
      programme.campagneSubjectiveStatut === "OUVERTE"
        ? "Campagne subjective ouverte"
        : programme.campagneSubjectiveStatut === "CLOTUREE"
          ? "Campagne clôturée"
          : "En préparation",
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Cellule pilote", valeur: ctx.celluleNom },
      { label: "Suiveur de projet", valeur: v(ctx.suiveurNom, "—") },
      { label: "Tests objectifs définis", valeur: `${programme.testsObjectifs.length} critère(s)` },
      { label: "Questions subjectives", valeur: `${programme.questionsSubjectives.length} critère(s)` },
    ],
    sections: [
      {
        titre: "1. Objectif général et protocole",
        champs: [
          { label: "Objectif du programme d'essai", valeur: v(programme.objectifGeneral) },
          { label: "Protocole d'essai", valeur: v(programme.protocole) },
          { label: "Conditions matérielles / environnement", valeur: v(programme.conditionsEssai) },
        ],
      },
      {
        titre: "2. Grille des tests objectifs (réalisés par la cellule)",
        ...(programme.testsObjectifs.length > 0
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
          : { paragraphes: ["Aucun test objectif défini pour le moment."] }),
      },
      {
        titre: "3. Questionnaire du test subjectif (opérateurs)",
        tableau: {
          entetes: ["Catégorie", "Question d'évaluation (note de 1 à 5)"],
          lignes: programme.questionsSubjectives.map((q) => [q.categorie, q.intitule]),
        },
      },
    ],
    piedDePage: `${cfg.identite.nomApplication} · ${ctx.projetCode} · Programme d'Essai`,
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
    metadonnees: [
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
  projet: Pick<
    Projet,
    | "code"
    | "nom"
    | "description"
    | "phase"
    | "statut"
    | "objectifs"
    | "perimetre"
    | "horsPerimetre"
    | "beneficiaires"
    | "hypothesesContraintes"
    | "dateDebut"
    | "dateFin"
    | "budgetTotal"
    | "reference"
  >,
  parcours: DossierParcours,
  reponses: readonly ReponseTestSubjectif[],
  extras: { avancement?: number; budgetConsommeCentimes?: number } = {},
): DocumentModele {
  const cfg = obtenirConfigCellule(ctx.celluleId);
  const completion = calculerCompletionFicheDescriptive(projet, parcours);
  const syntheseEssais = calculerSyntheseEssais(parcours.programmeEssai, reponses);
  const nonRetour = estPointNonRetourFinancement(parcours);
  const budgetRef = projet.reference?.budgetTotal ?? projet.budgetTotal;

  return {
    type: TypeDocumentGenere.FICHE_DESCRIPTIVE,
    celluleId: ctx.celluleId,
    titre: "Fiche Descriptive de Projet",
    sousTitre: `${projet.code} — ${projet.nom}`,
    reference: `FDP-${projet.code}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: `Complétion ${completion.pourcentage} % · ${nonRetour ? "Financement engagé" : parcours.stb.soumis ? "Parcours en cours" : "STB en attente"}`,
    avertissement: nonRetour
      ? {
          variante: "succes",
          titre: "Financement engagé (Acte d'engagement signé)",
          texte: `Montant engagé : ${parcours.marche.montantEngageCentimes !== null ? formaterMontant(parcours.marche.montantEngageCentimes) : "non renseigné"} · Signature le ${parcours.marche.dateSignatureActe ? formaterDate(parcours.marche.dateSignatureActe) : "—"}.`,
        }
      : undefined,
    metadonnees: [
      { label: "Programme", valeur: v(ctx.programmeNom, "Hors programme") },
      { label: "Cellule", valeur: ctx.celluleNom },
      { label: "Suiveur de projet", valeur: v(ctx.suiveurNom, "—") },
      { label: "Porteur de projet", valeur: v(ctx.porteurNom, "Non précisé") },
      { label: "Avancement tâches", valeur: extras.avancement !== undefined ? `${extras.avancement} %` : "—" },
      {
        label: "Budget de référence / consommé",
        valeur: `${budgetRef !== null ? formaterMontant(budgetRef) : "Non chiffré"} / ${extras.budgetConsommeCentimes !== undefined ? formaterMontant(extras.budgetConsommeCentimes) : "0 €"}`,
      },
    ],
    sections: [
      {
        titre: "1. Identité et besoin initial (STB)",
        champs: [
          { label: "Description", valeur: v(projet.description) },
          {
            label: "Division / Spécialité",
            valeur: [parcours.stb.division.trim(), parcours.stb.specialite.trim()].filter(Boolean).join(" — ") || "Non renseigné",
          },
          {
            label: "Délai / Priorité / POC",
            valeur: `${parcours.stb.delai} · ${parcours.stb.priorite}${parcours.stb.poc.trim() ? ` · POC : ${parcours.stb.poc.trim()}` : ""}`,
          },
          { label: "Cas d'usage (STB)", valeur: v(parcours.stb.casUsage, projet.objectifs) },
          { label: "Développement P1", valeur: v(parcours.stb.developpementP1, projet.objectifs) },
        ],
      },
      {
        titre: "2. Cadrage et Cahier des Charges",
        champs: [
          { label: "Objectifs", valeur: v(projet.objectifs) },
          { label: "Périmètre", valeur: v(projet.perimetre, parcours.cdc.objet) },
          { label: "Hors périmètre", valeur: v(projet.horsPerimetre) },
          { label: "Cahier des charges", valeur: LIBELLE_CDC[parcours.cdc.statut] },
          {
            label: "Dates prévisionnelles",
            valeur: projet.dateDebut ? `du ${formaterDate(projet.dateDebut)} au ${formaterDate(projet.dateFin)}` : "Non arrêtées",
          },
        ],
      },
      {
        titre: "3. Avancement des deux branches parallèles",
        tableau: {
          entetes: ["Branche", "Étape courante", "Indicateur clé"],
          lignes: [
            [
              "Branche Administrative (Marché)",
              LIBELLE_STATUT_ADMIN[parcours.statutAdmin],
              nonRetour ? "Point de non-retour atteint" : `CCTP v${parcours.cctp.version}`,
            ],
            [
              "Branche Essais (Tests)",
              LIBELLE_STATUT_ESSAIS[parcours.statutEssais],
              syntheseEssais.subjectifs.moyenneGlobale !== null
                ? `Note subjective ${syntheseEssais.subjectifs.moyenneGlobale}/5 (${syntheseEssais.subjectifs.nbRepondants} avis)`
                : `${syntheseEssais.objectifs.conformes}/${syntheseEssais.objectifs.total} tests objectifs conformes`,
            ],
          ],
        },
      },
      {
        titre: "4. Synthèse essais & recommandation",
        champs: [
          { label: "Avis rapport d'essai", valeur: LIBELLE_AVIS_RAPPORT[parcours.rapportEssai.recommandation] },
          { label: "Conclusion", valeur: v(parcours.rapportEssai.conclusion, "Essais en cours ou non finalisés") },
        ],
      },
    ],
    piedDePage: `${cfg.identite.nomApplication} · ${projet.code} · Fiche Descriptive (${completion.pourcentage} %)`,
  };
}
