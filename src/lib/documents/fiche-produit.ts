/**
 * Fiche Descriptive Produit (FDP) : résolution automatique et progressive.
 *
 * Chaque cadre de la fiche est alimenté par les informations déjà saisies dans les autres
 * documents du parcours (STB, CDC, CCTP, CCAP / marché, programme et rapport d'essai,
 * tests objectifs et retours des opérateurs). La cellule peut compléter ou corriger :
 *  - un champ texte saisi remplace la valeur automatique ;
 *  - une liste saisie (une ligne = un élément) s'ajoute devant les éléments automatiques.
 */
import { CONFIG_ORGANISATION } from "@/config/organisation";
import {
  AvisRapportEssai,
  LIBELLE_STATUT_ESSAIS,
  StatutBrancheEssais,
  StatutTestObjectif,
  calculerSyntheseEssais,
  calculerSyntheseFE,
  obtenirPhotoPrincipalePE,
  type CategorieEvaluation,
  type DonneesFicheDescriptive,
  type DossierParcours,
  type Projet,
  type ReponseTestSubjectif,
  type StatutFicheProduit,
} from "@/domain";
import { formaterMontant } from "@/lib/utils";
import { resoudreRapportEssai } from "./rapport-evaluation";
import type { DonneesDocumentFDP, EvaluationFdp } from "./types";

export interface SourcesFicheProduit {
  projet: Pick<Projet, "nom" | "code" | "description" | "budgetTotal">;
  parcours: DossierParcours;
  reponses: readonly ReponseTestSubjectif[];
  celluleNom?: string;
  programmeNom?: string | null;
}

const STATUT_DEPUIS_AVIS: Record<AvisRapportEssai, StatutFicheProduit> = {
  FAVORABLE: "VALIDE",
  FAVORABLE_AVEC_RESERVES: "SOUS_CONDITIONS",
  DEFAVORABLE: "NON_RECOMMANDE",
};

const t = (s: string | null | undefined) => (s ?? "").trim();

function lignes(texte: string | null | undefined): string[] {
  return t(texte)
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-•]\s*/, ""))
    .filter(Boolean);
}

/** Éléments saisis d'abord, puis éléments automatiques (sans doublon, limités en nombre). */
function fusionnerListes(manuel: string, auto: string[], max: number = CONFIG_ORGANISATION.fdp.maxElementsAuto): string[] {
  const vus = new Set<string>();
  const res: string[] = [];
  const ajouter = (x: string) => {
    const cle = x.toLowerCase();
    if (!x || vus.has(cle)) return;
    vus.add(cle);
    res.push(x);
  };
  lignes(manuel).forEach(ajouter);
  auto.slice(0, Math.max(0, max)).forEach((x) => ajouter(x.trim()));
  return res;
}

function arrondiDemi(n: number): number {
  return Math.max(0, Math.min(5, Math.round(n * 2) / 2));
}

function formaterNote(n: number): string {
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
}

function formaterDateCourte(iso: string | null | undefined): string {
  const m = (iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export const LIBELLE_STATUT_FDP: Record<StatutFicheProduit, string> = {
  VALIDE: CONFIG_ORGANISATION.fdp.statuts.VALIDE.libelle,
  SOUS_CONDITIONS: CONFIG_ORGANISATION.fdp.statuts.SOUS_CONDITIONS.libelle,
  NON_RECOMMANDE: CONFIG_ORGANISATION.fdp.statuts.NON_RECOMMANDE.libelle,
  EN_EVALUATION: CONFIG_ORGANISATION.fdp.statuts.EN_EVALUATION.libelle,
};

/**
 * Calcule la Fiche Descriptive Produit à partir de toutes les fiches du parcours et des compléments saisis.
 * Appelée avec `creerFicheDescriptiveVide()` comme `manuel`, elle renvoie les seules valeurs automatiques.
 */
export function resoudreFicheProduit(
  src: SourcesFicheProduit,
  manuel: DonneesFicheDescriptive,
): DonneesDocumentFDP {
  const { projet, parcours, reponses } = src;
  const { stb, cdc, cctp, ccap, marche, programmeEssai, rapportEssai } = parcours;
  const cfgFdp = CONFIG_ORGANISATION.fdp;
  const synthese = calculerSyntheseEssais(programmeEssai, reponses);
  const utiliseCriteresFE = (programmeEssai.criteres?.length ?? 0) > 0;
  const syntheseFE = utiliseCriteresFE ? calculerSyntheseFE(programmeEssai, reponses) : null;
  const cdcUtilisable = cdc.statut !== "NON_REQUIS";
  const photoPrincipalePE = obtenirPhotoPrincipalePE(programmeEssai);
  // Rapport d'Évaluation : source prioritaire pour l'identification, le fournisseur, l'évaluation et la conclusion.
  const re = resoudreRapportEssai({ projetNom: projet.nom, projetCode: projet.code, parcours, reponses });
  const reCommence = rapportEssai.finalise || Boolean(rapportEssai.redaction);
  const fournisseurRe = (cle: (typeof re.fournisseur)[number]["cle"]) =>
    re.fournisseur.find((f) => f.cle === cle)?.valeur ?? "";

  // 1. Identification & statut
  // Le statut est la « Décision » choisie dans le RE (partie 11) ; « En évaluation » tant qu'aucune n'est choisie.
  const statut: StatutFicheProduit = manuel.statut || (re.decision ? STATUT_DEPUIS_AVIS[re.decision] : "EN_EVALUATION");
  const identification = {
    nomMateriel: t(manuel.nomMateriel) || re.nomProduit || projet.nom,
    reference:
      t(manuel.reference) ||
      re.referencesProduit ||
      t(marche.referenceMarche) ||
      projet.code,
    version:
      t(manuel.version) ||
      re.versionTestee ||
      (cctp.version > 0 ? `CCTP v${cctp.version}` : ""),
    categorie: t(manuel.categorie) || [t(stb.division), t(stb.specialite)].filter(Boolean).join(" / "),
    numeroRapport: reCommence ? re.numeroDocument : t(programmeEssai.numeroDocument),
  };

  // 2. Fabricant & 3. Point de contact (PE + titulaire du marché décrit dans le CCTP)
  const garantieCctp = t(cctp.garantie) === CONFIG_ORGANISATION.cctp.garantieParDefaut ? "" : t(cctp.garantie);
  const fabricant = {
    nom: t(manuel.fabricantNom) || re.fabricant || t(cctp.titulaireSociete),
    pays: t(manuel.fabricantPays),
    site: t(manuel.fabricantSite),
    garantie: t(manuel.fabricantGarantie) || t(ccap.garantiesAssurances) || garantieCctp,
    support: t(manuel.fabricantSupport),
  };
  const contact = {
    distributeur: t(manuel.contactDistributeur) || fournisseurRe("nom") || t(cctp.titulaireSociete),
    site: t(manuel.contactSite),
    nom: t(manuel.contactNom) || fournisseurRe("contact") || t(cctp.correspondantTitulaire),
    fonction: t(manuel.contactFonction),
    telephone: t(manuel.contactTelephone) || fournisseurRe("telephone"),
    email: t(manuel.contactEmail) || fournisseurRe("email"),
  };

  // 4. Domaines & 5. Présentation
  const domaines = fusionnerListes(
    manuel.domaines,
    [t(stb.division), t(stb.specialite), t(src.programmeNom), t(src.celluleNom)].filter(Boolean),
    10,
  );
  const presentation =
    t(manuel.presentation) ||
    re.descriptionMateriel ||
    (cdcUtilisable ? t(cdc.objet) : "") ||
    t(cctp.objet) ||
    t(projet.description) ||
    t(stb.casUsage);

  // 6. Caractéristiques techniques : exigences primordiales du CCTP (sinon du CDC)
  const exigencesP = (rubriques: DossierParcours["cdc"]["rubriquesExigences"]) =>
    rubriques.flatMap((r) => r.exigences.filter((e) => e.priorite === "P" && t(e.description)).map((e) => t(e.description)));
  const exigencesCctp = exigencesP(cctp.rubriquesExigences);
  const caracteristiques = fusionnerListes(
    manuel.caracteristiques,
    exigencesCctp.length > 0 ? exigencesCctp : cdcUtilisable ? exigencesP(cdc.rubriquesExigences) : [],
  );

  // 7. Résultats de l'évaluation (FE unifiée si critères PE définis, sinon questions historiques + tests objectifs)
  const moyenneQuestions = (ids: readonly string[]) => {
    const notes = synthese.subjectifs.parQuestion
      .filter((q) => ids.includes(q.id) && q.moyenne !== null)
      .map((q) => q.moyenne as number);
    return notes.length > 0 ? notes.reduce((s, x) => s + x, 0) / notes.length : null;
  };
  const tauxConformite = synthese.objectifs.tauxConformite;
  const nbEvalues = synthese.objectifs.conformes + synthese.objectifs.nonConformes;
  const texteTests = nbEvalues > 0 ? `${synthese.objectifs.conformes}/${nbEvalues} tests objectifs conformes` : "";
  const nbAvis = synthese.subjectifs.nbRepondants;

  const evaluerDepuisFE = (
    critereLibelle: string,
    categorie: CategorieEvaluation,
    m: DonneesFicheDescriptive["ergonomie"],
  ): EvaluationFdp => {
    const catFE = syntheseFE?.categories.find((c) => c.categorie === categorie);
    const noteAuto = catFE?.moyenne ?? null;
    const sources: string[] = [];
    if (catFE && catFE.nbNotesCellule > 0) sources.push("cellule");
    if (nbAvis > 0 && catFE && catFE.nbCriteresNotes > 0) {
      sources.push(`${nbAvis} avis opérateur${nbAvis > 1 ? "s" : ""}`);
    }
    const commentaireAuto =
      noteAuto !== null && catFE
        ? `Note FE ${formaterNote(noteAuto)}/5 · ${catFE.nbCriteresNotes}/${catFE.nbCriteres} critère${
            catFE.nbCriteres > 1 ? "s" : ""
          } noté${catFE.nbCriteresNotes > 1 ? "s" : ""}${sources.length > 0 ? ` (${sources.join(" + ")})` : ""}`
        : "";
    return {
      critere: critereLibelle,
      note: m.note !== null ? arrondiDemi(m.note) : noteAuto !== null ? arrondiDemi(noteAuto) : null,
      commentaire:
        t(m.commentaire) ||
        t(parcours.rapportEssai.redaction?.descriptionsCategories?.[categorie]) ||
        commentaireAuto,
    };
  };

  const evaluerLegacy = (
    critere: string,
    m: DonneesFicheDescriptive["ergonomie"],
    moyenne: number | null,
    repliConformite: boolean,
    complement: string,
  ): EvaluationFdp => {
    let noteAuto: number | null = moyenne;
    if (noteAuto === null && repliConformite && tauxConformite !== null) noteAuto = (tauxConformite / 100) * 5;
    const commentaireAuto = [
      moyenne !== null ? `Moyenne opérateurs ${formaterNote(moyenne)}/5 (${nbAvis} avis)` : "",
      complement,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      critere,
      note: m.note !== null ? arrondiDemi(m.note) : noteAuto !== null ? arrondiDemi(noteAuto) : null,
      commentaire: t(m.commentaire) || commentaireAuto,
    };
  };

  const evaluations: EvaluationFdp[] = syntheseFE
    ? [
        evaluerDepuisFE("ERGONOMIE", "ERGONOMIE", manuel.ergonomie),
        evaluerDepuisFE("ROBUSTESSE", "ROBUSTESSE", manuel.robustesse),
        evaluerDepuisFE("PERFORMANCES", "PERFORMANCE", manuel.performances),
      ]
    : [
        evaluerLegacy("ERGONOMIE", manuel.ergonomie, moyenneQuestions(cfgFdp.questionsEvaluation.ergonomie), false, ""),
        evaluerLegacy("ROBUSTESSE", manuel.robustesse, moyenneQuestions(cfgFdp.questionsEvaluation.robustesse), true, texteTests),
        evaluerLegacy(
          "PERFORMANCES",
          manuel.performances,
          moyenneQuestions(cfgFdp.questionsEvaluation.performances),
          true,
          tauxConformite !== null ? `Conformité ${tauxConformite} %` : "",
        ),
      ];

  const montantAuto =
    marche.montantEngageCentimes !== null
      ? formaterMontant(marche.montantEngageCentimes)
      : projet.budgetTotal
        ? formaterMontant(projet.budgetTotal)
        : t(stb.budget);
  const prix = {
    montant: t(manuel.prix) || t(parcours.rapportEssai.redaction?.fournisseur?.prixTTC) || montantAuto,
    commentaire:
      t(manuel.prixCommentaire) ||
      (re.comparatifMarche.split(/(?<=[.!?])\s/)[0] ?? "") ||
      (marche.acteEngagementSigne
        ? "Montant engagé (acte d’engagement signé)"
        : marche.montantEngageCentimes !== null
          ? "Montant prévisionnel du marché"
          : montantAuto
            ? "Budget prévisionnel"
            : ""),
  };

  // 8. Points forts & 9. Limites (retours opérateurs + tests objectifs)
  const tests = programmeEssai.testsObjectifs;
  const pointsForts = fusionnerListes(manuel.pointsForts, [
    ...re.pointsForts,
    ...tests
      .filter((x) => x.statut === StatutTestObjectif.CONFORME)
      .map((x) => `${x.intitule} : conforme${t(x.resultatMesure) ? ` (${t(x.resultatMesure)})` : ""}`),
  ]);
  const limites = fusionnerListes(manuel.limites, [
    ...re.limites,
    ...tests
      .filter((x) => x.statut === StatutTestObjectif.NON_CONFORME)
      .map((x) => `${x.intitule} : non conforme${t(x.resultatMesure) ? ` (${t(x.resultatMesure)})` : ""}`),
  ]);

  // 10. Conditions d'emploi
  const conditionsEmploi = fusionnerListes(manuel.conditionsEmploi, [
    ...lignes(re.preconisations),
    ...lignes(stb.contraintes),
    ...lignes(programmeEssai.conditionsEssai),
    ...lignes(programmeEssai.contraintesChronologiques),
  ]);

  // 11. Retour d'expérience des opérateurs
  const extraits = reponses
    .map((r) => t(r.avisGeneral))
    .filter(Boolean)
    .slice(0, 2)
    .map((a) => `« ${a} »`);
  const moyenneRetour = syntheseFE ? syntheseFE.moyenneGenerale : synthese.subjectifs.moyenneGlobale;
  const retourAuto =
    nbAvis > 0
      ? [
          `${nbAvis} opérateur${nbAvis > 1 ? "s" : ""} · note moyenne ${
            moyenneRetour !== null ? `${formaterNote(moyenneRetour)}/5` : "—"
          } · ${synthese.subjectifs.tauxRecommandation ?? 0} % recommandent le produit.`,
          ...extraits,
        ].join("\n")
      : "";
  const retourOperateurs = t(manuel.retourOperateurs) || retourAuto;

  // 12. Avis cellule
  const avisCellule =
    t(manuel.avisCellule) ||
    (re.justification
      ? re.decision
        ? `${CONFIG_ORGANISATION.re.decisions[re.decision].libelle} : ${re.justification}`
        : re.justification
      : "") ||
    re.preconisations ||
    (parcours.statutEssais !== StatutBrancheEssais.NON_DEMARREE
      ? `Évaluation en cours : ${LIBELLE_STATUT_ESSAIS[parcours.statutEssais].toLowerCase()}.`
      : "");

  // 13. Documents associés
  const feRenseignee = Boolean(syntheseFE && syntheseFE.categories.some((c) => c.nbCriteresNotes > 0));
  const autresAuto = [
    stb.soumis ? "STB" : "",
    cdc.statut === "FINALISE" ? "CDC" : "",
    cctp.version > 0 ? `CCTP v${cctp.version}` : "",
    ccap.redigeLe ? "CCAP" : "",
    marche.acteEngagementSigne ? "Acte d’engagement" : "",
    utiliseCriteresFE || programmeEssai.redigeLe
      ? utiliseCriteresFE
        ? "Programme d’évaluation (PE)"
        : "Programme d’essai"
      : "",
    feRenseignee ? "Fiche d’évaluation (FE)" : "",
  ].filter(Boolean);

  return {
    photoDataUrl: manuel.photoDataUrl || photoPrincipalePE?.dataUrl || null,
    identification,
    statut,
    fabricant,
    contact,
    domaines,
    presentation,
    caracteristiques,
    evaluations,
    prix,
    pointsForts,
    limites,
    conditionsEmploi,
    retourOperateurs,
    avisCellule,
    documents: {
      noticeUtilisateur: t(manuel.noticeUtilisateur),
      rapportEssais: rapportEssai.finalise
        ? `${re.numeroDocument}${rapportEssai.finaliseLe ? ` (${formaterDateCourte(rapportEssai.finaliseLe)})` : ""}`
        : "",
      autres: fusionnerListes(manuel.autresDocuments, autresAuto, 10),
    },
    misAJourLe: formaterDateCourte(
      [parcours.modifieLe, manuel.derniereMajLe].filter(Boolean).sort().at(-1) ?? null,
    ),
  };
}

/** Nombre de cadres de la fiche produit déjà renseignés (pour l'indicateur de complétude). */
export function compterCadresRenseignes(fdp: DonneesDocumentFDP): { remplis: number; total: number } {
  const cadres = [
    Boolean(fdp.identification.nomMateriel && fdp.identification.categorie),
    Boolean(fdp.fabricant.nom),
    Boolean(fdp.contact.distributeur || fdp.contact.nom),
    fdp.domaines.length > 0,
    Boolean(fdp.presentation),
    fdp.caracteristiques.length > 0,
    fdp.evaluations.some((e) => e.note !== null),
    fdp.pointsForts.length > 0,
    fdp.limites.length > 0,
    fdp.conditionsEmploi.length > 0,
    Boolean(fdp.retourOperateurs),
    Boolean(fdp.avisCellule),
    Boolean(fdp.documents.rapportEssais || fdp.documents.noticeUtilisateur || fdp.documents.autres.length > 0),
  ];
  return { remplis: cadres.filter(Boolean).length, total: cadres.length };
}
