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
  type DossierParcours,
  type Projet,
  type ReponseTestSubjectif,
} from "@/domain";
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
  celluleNom: string;
  programmeNom?: string | null;
  suiveurNom?: string;
  porteurNom?: string | null;
}

export function construireDocumentSTB(
  ctx: ContexteDocument,
  stb: DossierParcours["stb"],
): DocumentModele {
  return {
    type: TypeDocumentGenere.STB,
    titre: "Spécification Technique de Besoin (STB)",
    sousTitre: `${ctx.projetCode} — ${ctx.projetNom}`,
    reference: `STB-${ctx.projetCode}`,
    dateGeneration: aujourdhuiISO(),
    badgeStatut: stb.soumis ? "STB soumise" : "Brouillon",
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Cellule destinataire", valeur: ctx.celluleNom },
      { label: "Porteur de projet", valeur: v(ctx.porteurNom, "Non précisé") },
      { label: "Service demandeur", valeur: v(stb.serviceDemandeur) },
      { label: "Urgence", valeur: stb.urgence },
      { label: "Échéance souhaitée", valeur: stb.dateSouhaitee ? formaterDate(stb.dateSouhaitee) : "Non définie" },
    ],
    sections: [
      {
        titre: "1. Contexte et justification de la demande",
        champs: [
          { label: "Contexte opérationnel", valeur: v(stb.contexte) },
          { label: "Utilisateurs cibles", valeur: v(stb.utilisateursCibles) },
        ],
      },
      {
        titre: "2. Expression du besoin fonctionnel",
        paragraphes: [v(stb.besoinFonctionnel)],
      },
      {
        titre: "3. Contraintes et exigences particulières",
        champs: [
          { label: "Contraintes techniques / terrain", valeur: v(stb.contraintesTechniques, "Aucune contrainte particulière signalée") },
          { label: "Date de soumission", valeur: stb.soumisLe ? formaterDate(stb.soumisLe) : "En attente de soumission" },
        ],
      },
    ],
    piedDePage: `GIX Gestion · ${ctx.projetCode} · Spécification Technique de Besoin`,
  };
}

export function construireDocumentCDC(
  ctx: ContexteDocument,
  cdc: DossierParcours["cdc"],
): DocumentModele {
  return {
    type: TypeDocumentGenere.CDC,
    titre: "Cahier des Charges (CDC)",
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
    metadonnees: [
      { label: "Projet", valeur: `${ctx.projetCode} · ${ctx.projetNom}` },
      { label: "Cellule en charge", valeur: ctx.celluleNom },
      { label: "Suiveur de projet", valeur: v(ctx.suiveurNom, "—") },
      { label: "Statut du document", valeur: LIBELLE_CDC[cdc.statut] },
    ],
    sections: [
      {
        titre: "1. Périmètre fonctionnel détaillé",
        paragraphes: [v(cdc.perimetreFonctionnel)],
      },
      {
        titre: "2. Exigences techniques et d'intégration",
        paragraphes: [v(cdc.exigencesTechniques)],
      },
      {
        titre: "3. Livrables attendus et critères d'acceptation",
        champs: [
          { label: "Livrables attendus", valeur: v(cdc.livrablesAttendus) },
          { label: "Critères de validation", valeur: v(cdc.criteresValidation) },
        ],
      },
    ],
    piedDePage: `GIX Gestion · ${ctx.projetCode} · Cahier des Charges`,
  };
}

export function construireDocumentCCTP(
  ctx: ContexteDocument,
  parcours: DossierParcours,
): DocumentModele {
  const { cctp, statutAdmin } = parcours;
  return {
    type: TypeDocumentGenere.CCTP,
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
    piedDePage: `GIX Gestion · ${ctx.projetCode} · CCTP`,
  };
}

export function construireDocumentCCAP(
  ctx: ContexteDocument,
  parcours: DossierParcours,
): DocumentModele {
  const { ccap, marche, statutAdmin } = parcours;
  const nonRetour = estPointNonRetourFinancement(parcours);
  return {
    type: TypeDocumentGenere.CCAP,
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
    piedDePage: `GIX Gestion · ${ctx.projetCode} · CCAP`,
  };
}

export function construireDocumentProgrammeEssai(
  ctx: ContexteDocument,
  programme: DossierParcours["programmeEssai"],
): DocumentModele {
  return {
    type: TypeDocumentGenere.PROGRAMME_ESSAI,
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
    piedDePage: `GIX Gestion · ${ctx.projetCode} · Programme d'Essai`,
  };
}

export function construireDocumentRapportEssai(
  ctx: ContexteDocument,
  parcours: DossierParcours,
  reponses: readonly ReponseTestSubjectif[],
  nomsParticipants: ReadonlyMap<string, string> = new Map(),
): DocumentModele {
  const synthese = calculerSyntheseEssais(parcours.programmeEssai, reponses);
  return {
    type: TypeDocumentGenere.RAPPORT_ESSAI,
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
    piedDePage: `GIX Gestion · ${ctx.projetCode} · Rapport d'Essai`,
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
  const completion = calculerCompletionFicheDescriptive(projet, parcours);
  const syntheseEssais = calculerSyntheseEssais(parcours.programmeEssai, reponses);
  const nonRetour = estPointNonRetourFinancement(parcours);
  const budgetRef = projet.reference?.budgetTotal ?? projet.budgetTotal;

  return {
    type: TypeDocumentGenere.FICHE_DESCRIPTIVE,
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
          { label: "Service demandeur", valeur: v(parcours.stb.serviceDemandeur) },
          { label: "Besoin fonctionnel (STB)", valeur: v(parcours.stb.besoinFonctionnel, projet.objectifs) },
          { label: "Utilisateurs cibles", valeur: v(parcours.stb.utilisateursCibles, projet.beneficiaires) },
        ],
      },
      {
        titre: "2. Cadrage et Cahier des Charges",
        champs: [
          { label: "Objectifs", valeur: v(projet.objectifs) },
          { label: "Périmètre", valeur: v(projet.perimetre, parcours.cdc.perimetreFonctionnel) },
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
    piedDePage: `GIX Gestion · ${projet.code} · Fiche Descriptive (${completion.pourcentage} %)`,
  };
}
