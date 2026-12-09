/**
 * Rapport d'Évaluation (RE) : résolution automatique et progressive.
 *
 *  - Parties 1 à 5 et pages liminaires : reprises du Programme d'Évaluation (PE).
 *  - Parties 6 et 10 : résumé des résultats des tests (FE : notes de la cellule et des opérateurs).
 *  - Parties 7, 8, 9 et 11 : rédigées par la cellule (avec suggestions tirées du marché et des tests).
 *
 * Règle commune aux fiches : un champ saisi remplace la valeur automatique, un champ vide la reprend.
 */
import { CONFIG_ORGANISATION } from "@/config/organisation";
import {
  calculerSyntheseFE,
  creerContenuRapportVide,
  genererTrigramme,
  type CategorieEvaluation,
  type CleComparatifRE,
  type CleSyntheseRE,
  type ContenuRapportEssai,
  type DossierParcours,
  type NiveauComparatifRE,
  type ReponseTestSubjectif,
} from "@/domain";
import { formaterMontant } from "@/lib/utils";
import type { DonneesDocumentRE } from "./types";

export interface SourcesRapportEssai {
  projetNom: string;
  projetCode: string;
  suiveurNom?: string | null;
  parcours: DossierParcours;
  reponses: readonly ReponseTestSubjectif[];
  nomsParticipants?: ReadonlyMap<string, string>;
  /** Date de référence (AAAA-MM-JJ) du numéro de rapport par défaut ; aujourd'hui si absente. */
  dateReference?: string;
}

const t = (s: string | null | undefined) => (s ?? "").trim();

function lignes(texte: string | null | undefined): string[] {
  return t(texte)
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-•]\s*/, ""))
    .filter(Boolean);
}

/** Remarques vides de sens (« RAS », « néant »…) écartées des suggestions. */
const RIEN_A_SIGNALER = /^(r\.?\s?a\.?\s?s\.?|rien(\s+à\s+signaler)?|n[ée]ant|aucune?|-)\.?$/i;

/** Éléments saisis d'abord, puis éléments automatiques, sans doublon. */
function fusionner(manuel: string, auto: string[], max = 6): string[] {
  const vus = new Set<string>();
  const res: string[] = [];
  const ajouter = (x: string) => {
    const cle = x.toLowerCase();
    if (!x || vus.has(cle)) return;
    vus.add(cle);
    res.push(x);
  };
  const saisis = lignes(manuel);
  saisis.forEach(ajouter);
  // Dès que la cellule a rédigé sa liste, elle fait foi : les suggestions ne s'ajoutent plus.
  if (saisis.length === 0)
    auto
      .map((x) => x.trim())
      .filter((x) => !RIEN_A_SIGNALER.test(x))
      .slice(0, max)
      .forEach(ajouter);
  return res;
}

export function formaterNoteRE(n: number | null, decimales = 1): string {
  if (n === null) return "";
  return n.toLocaleString("fr-FR", { maximumFractionDigits: decimales });
}

/** Niveau suggéré pour le nouveau matériel (partie 9) à partir de la moyenne FE sur 5. */
export function niveauDepuisMoyenne(moyenne: number | null): NiveauComparatifRE | null {
  if (moyenne === null) return null;
  if (moyenne >= 4.5) return 2;
  if (moyenne >= 3.5) return 1;
  if (moyenne >= 2.5) return 0;
  if (moyenne >= 1.5) return -1;
  return -2;
}

/** Numéro de rapport par défaut au format du gabarit : AAAAMMJJ_RE_NOM. */
export function numeroRapportParDefaut(nomProduit: string, dateISO: string): string {
  const date = dateISO.slice(0, 10).replaceAll("-", "");
  const nom =
    nomProduit
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .toUpperCase()
      .slice(0, 24) || "NOM";
  return `${date}_RE_${nom}`;
}

export function resoudreRapportEssai(src: SourcesRapportEssai): DonneesDocumentRE {
  const { parcours, reponses } = src;
  const pe = parcours.programmeEssai;
  const rap = parcours.rapportEssai;
  const r: ContenuRapportEssai = { ...creerContenuRapportVide(), ...(rap.redaction ?? {}) };
  const cfg = CONFIG_ORGANISATION.re;
  const noms = src.nomsParticipants ?? new Map<string, string>();
  const synthese = calculerSyntheseFE(pe, reponses, noms);

  // Pages liminaires & parties 1 à 5 : PE par défaut
  const nomProduit = t(r.nomProduit) || t(pe.nomProduit) || src.projetNom;
  const evolutionsSaisies = (r.evolutions.length > 0 ? r.evolutions : [])
    .filter((e) => t(e.edition) || t(e.date) || t(e.nature))
    .map((e) => ({ edition: t(e.edition), date: t(e.date), nature: t(e.nature) }));
  const testeursAuto = [
    "Cellule",
    ...reponses.map((x) => noms.get(x.participantId) ?? x.participantId),
  ].join(", ");
  const abreviations = (r.abreviations.length > 0 ? r.abreviations : (pe.abreviations ?? []))
    .filter((a) => t(a.sigle) || t(a.signification))
    .map((a) => ({ sigle: t(a.sigle), signification: t(a.signification) }));
  const dateRef = rap.finaliseLe ?? src.dateReference ?? new Date().toISOString();

  // 6. Résultats détaillés : une sous-partie par catégorie évaluée
  const categoriesAvecCriteres = synthese.categories.filter((c) => c.criteres.length > 0);
  const categoriesRetenues = categoriesAvecCriteres.length > 0 ? categoriesAvecCriteres : synthese.categories;
  const categories: DonneesDocumentRE["categories"] = categoriesRetenues.map((cat) => {
    const sources = [
      cat.nbNotesCellule > 0 ? "cellule" : "",
      reponses.length > 0 ? `${reponses.length} opérateur${reponses.length > 1 ? "s" : ""}` : "",
    ].filter(Boolean);
    const descriptionAuto =
      cat.nbCriteres > 0
        ? `${cat.nbCriteresNotes}/${cat.nbCriteres} critère${cat.nbCriteres > 1 ? "s" : ""} noté${
            cat.nbCriteresNotes > 1 ? "s" : ""
          }${cat.moyenne !== null ? ` · moyenne ${formaterNoteRE(cat.moyenne, 2)}/5` : ""}${
            sources.length > 0 ? ` (${sources.join(" + ")})` : ""
          }.`
        : "";
    return {
      categorie: cat.categorie,
      titre: cfg.titresCategories[cat.categorie],
      colonneLibre: cfg.colonneLibreCategories[cat.categorie],
      description: t(r.descriptionsCategories[cat.categorie]) || descriptionAuto,
      moyenne: cat.moyenne,
      criteres: cat.criteres.map((c) => {
        const observations = [
          c.observationCellule ? c.observationCellule : "",
          ...c.notesOperateurs
            .filter((o) => o.observation)
            .map((o) => `${o.trigramme || genererTrigramme(o.nom)} : ${o.observation}`),
        ].filter(Boolean);
        return {
          id: c.id,
          intitule: c.intitule,
          note: c.moyenne,
          nbNotes: c.nbNotes,
          commentaire: t(r.commentairesCriteres[c.id]) || observations.join(" · "),
        };
      }),
    };
  });

  // 7. Fournisseur : titulaire du marché (CCTP) et montant engagé par défaut
  const cctp = parcours.cctp;
  const montant =
    parcours.marche.montantEngageCentimes !== null ? formaterMontant(parcours.marche.montantEngageCentimes) : "";
  const fournisseurAuto: Record<keyof typeof r.fournisseur, string> = {
    nom: t(cctp.titulaireSociete) || t(pe.fabricant),
    adresse: t(cctp.titulaireAdresse).replace(/\s*\n\s*/g, ", "),
    contact: t(cctp.correspondantTitulaire),
    telephone: "",
    email: "",
    prixTTC: montant,
  };
  const fournisseur = cfg.champsFournisseur.map((ch) => ({
    cle: ch.cle,
    libelle: ch.libelle,
    valeur: t(r.fournisseur[ch.cle]) || fournisseurAuto[ch.cle],
  }));

  // 9. Analyse comparative : suggestion pour le nouveau matériel depuis la FE
  const moyenneCat = (id: CategorieEvaluation) => synthese.categories.find((c) => c.categorie === id)?.moyenne ?? null;
  const lignesComparatif = cfg.lignesComparatif.map((l) => {
    const saisi = r.comparatif[l.cle as CleComparatifRE];
    const suggestion = l.cle === "COUT" ? null : niveauDepuisMoyenne(moyenneCat(l.cle as CategorieEvaluation));
    const nouveau = saisi?.nouveau ?? suggestion;
    return {
      cle: l.cle,
      libelle: l.libelle,
      actuel: r.sansMaterielActuel ? null : (saisi?.actuel ?? null),
      nouveau,
      nouveauAuto: (saisi?.nouveau ?? null) === null && suggestion !== null,
    };
  });

  // 10. Synthèse des notes sur 10
  const lignesSynthese = cfg.lignesSynthese.map((l) => {
    const saisie = r.notesSynthese[l.cle as CleSyntheseRE];
    const auto = l.auto ? moyenneCat(l.cle as CategorieEvaluation) : null;
    const noteAuto = auto !== null ? Math.round(auto * 2 * 10) / 10 : null;
    const note = typeof saisie === "number" ? saisie : noteAuto;
    return { cle: l.cle, libelle: l.libelle, note, auto: typeof saisie !== "number" && noteAuto !== null };
  });
  const notesValides = lignesSynthese.map((l) => l.note).filter((n): n is number => n !== null);
  const noteFinale =
    notesValides.length > 0 ? Math.round((notesValides.reduce((s, x) => s + x, 0) / notesValides.length) * 10) / 10 : null;

  // 11. Conclusion : critères les mieux / moins bien notés et retours des opérateurs
  const tousCriteres = synthese.categories.flatMap((c) => c.criteres);
  const pointsFortsAuto = [
    ...tousCriteres
      .filter((c) => c.moyenne !== null && c.moyenne >= cfg.seuilPointFort)
      .sort((a, b) => (b.moyenne ?? 0) - (a.moyenne ?? 0))
      .map((c) => `${c.intitule} (${formaterNoteRE(c.moyenne)}/5)`),
    ...reponses.flatMap((x) => lignes(x.pointsPositifs)),
  ];
  const limitesAuto = [
    ...tousCriteres
      .filter((c) => c.moyenne !== null && c.moyenne <= cfg.seuilLimite)
      .sort((a, b) => (a.moyenne ?? 0) - (b.moyenne ?? 0))
      .map((c) => `${c.intitule} (${formaterNoteRE(c.moyenne)}/5)`),
    ...reponses.flatMap((x) => lignes(x.pointsNegatifs)),
  ];

  return {
    nomProjet: src.projetNom,
    auteur: t(r.auteur) || t(pe.auteur) || t(src.suiveurNom),
    numeroDocument: t(r.numeroDocument) || numeroRapportParDefaut(nomProduit, dateRef),
    titreEvaluation: t(r.titreEvaluation) || t(pe.titreEvaluation) || t(pe.objectifGeneral) || src.projetNom,
    evolutions:
      evolutionsSaisies.length > 0 ? evolutionsSaisies : [{ edition: "01", date: "", nature: "Édition originale" }],
    nomProduit,
    photos: (pe.photos ?? [])
      .filter((p) => t(p.dataUrl))
      .map((p, idx, arr) => ({
        dataUrl: p.dataUrl,
        nom: t(p.nom) || `Photo ${idx + 1}`,
        legende: t(p.legende),
        principale: arr.some((x) => x.principale) ? p.principale : idx === 0,
      })),
    fabricant: t(r.fabricant) || t(pe.fabricant),
    referencesProduit: t(r.referencesProduit) || t(pe.referencesProduit),
    versionTestee: t(r.versionTestee) || t(pe.versionTestee),
    dateEssais: t(r.dateEssais) || t(pe.dateEssais),
    testeurs: t(r.testeurs) || t(pe.testeurs) || (reponses.length > 0 ? testeursAuto : ""),
    destinatairesExternes: lignes(t(r.destinatairesExternes) || pe.destinatairesExternes),
    destinatairesInternes: lignes(t(r.destinatairesInternes) || pe.destinatairesInternes),
    referencesDoc: lignes(t(r.referencesDoc) || pe.referencesDoc),
    abreviations,
    contexteGeneral: t(r.contexteGeneral) || t(pe.contexteGeneral),
    descriptionMateriel: t(r.descriptionMateriel) || t(pe.descriptionMateriel),
    introductionResultats: t(r.introductionResultats) || t(pe.objectifGeneral),
    categories,
    texteFournisseur: t(r.texteFournisseur),
    fournisseur,
    comparatifMarche: t(r.comparatifMarche),
    comparatif: { sansMaterielActuel: r.sansMaterielActuel, materielActuel: t(r.materielActuel), lignes: lignesComparatif },
    synthese: { lignes: lignesSynthese, noteFinale },
    pointsForts: fusionner(r.pointsForts, pointsFortsAuto),
    limites: fusionner(r.limites, limitesAuto),
    preconisations: t(r.preconisations),
    decision: rap.recommandation,
    justification: t(rap.conclusion),
    finalise: rap.finalise,
    annexesTexte: t(r.annexesTexte) || t(pe.annexesTexte),
    nbRepondants: reponses.length,
  };
}

/** Symbole de l'échelle de la partie 9 (ex. « + + »), ou chaîne vide si non renseigné. */
export function symboleComparatif(n: number | null): string {
  if (n === null) return "";
  return CONFIG_ORGANISATION.re.echelleComparatif.find((e) => e.valeur === n)?.symbole ?? "";
}

