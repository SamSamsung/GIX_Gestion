import { CONFIG_ORGANISATION } from "@/config/organisation";
import {
  creerContenuCCAPVide,
  type CleListeCCAP,
  type ContenuCCAP,
  type UniteDelaiCCAP,
  type DossierParcours,
} from "@/domain";
import type { ArticleCCAP, BlocCCAP, DonneesDocumentCCAP, SegmentCCAP, SousArticleCCAP } from "./types";

/**
 * CCAP valant acte d'engagement, fidèle à `CCAP_VALANT_BOULANGIX.odt`.
 *
 * - Le texte juridique standard est écrit ici.
 * - Ce qui est propre à l'organisation (texte vert du modèle) vient de `CONFIG_ORGANISATION.ccap`.
 * - Ce qui est propre au marché (texte jaune) est saisi par la SA ; un champ vide reprend la valeur
 *   automatique (CCTP, marché, projet) ou reste en pointillés, à compléter.
 */

export interface SourcesCCAP {
  projetNom: string;
  projetCode: string;
  parcours: DossierParcours;
  /** Date de référence (AAAA-MM-JJ) pour l'année du numéro de marché ; aujourd'hui si absente. */
  dateReference?: string;
}

/** Valeur manquante : pointillés à compléter (pas de crochets ni de surlignage dans le document). */
export const A_COMPLETER = "……………………";
const POINTS_COURTS = "……";

const t = (s: string | null | undefined) => (s ?? "").trim();
const lignes = (s: string | null | undefined) =>
  t(s)
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-•◦]\s*/, ""))
    .filter(Boolean);
const majuscule = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const minuscule = (s: string) => (s && !/^[A-Z0-9]{2}/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

// ---------------------------------------------------------------------------------------------
// Nombres et montants en toutes lettres (orthographe traditionnelle : « quatre-vingts », « deux cent mille »)
// ---------------------------------------------------------------------------------------------

const UNITES = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
  "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf",
];
const DIZAINES = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

/** 0 à 99. `final` : le nombre termine l'expression (accord de « quatre-vingts »). */
function moinsDeCent(n: number, final: boolean): string {
  if (n < 20) return UNITES[n]!;
  if (n < 70) {
    const d = Math.floor(n / 10);
    const u = n % 10;
    if (u === 0) return DIZAINES[d]!;
    return `${DIZAINES[d]}${u === 1 ? " et un" : `-${UNITES[u]}`}`;
  }
  if (n < 80) return n === 71 ? "soixante et onze" : `soixante-${UNITES[n - 60]}`;
  if (n === 80) return final ? "quatre-vingts" : "quatre-vingt";
  return `quatre-vingt-${UNITES[n - 80]}`;
}

/** 0 à 999. */
function moinsDeMille(n: number, final: boolean): string {
  const c = Math.floor(n / 100);
  const r = n % 100;
  const reste = r > 0 ? moinsDeCent(r, final) : "";
  if (c === 0) return reste;
  const cent = c === 1 ? "cent" : `${UNITES[c]} cent${r === 0 && final ? "s" : ""}`;
  return reste ? `${cent} ${reste}` : cent;
}

/** Entier positif en toutes lettres (jusqu'au milliard exclu). */
export function nombreEnLettres(n: number): string {
  const v = Math.floor(Math.abs(n));
  if (v === 0) return "zéro";
  const millions = Math.floor(v / 1_000_000);
  const milliers = Math.floor((v % 1_000_000) / 1000);
  const reste = v % 1000;
  const parties: string[] = [];
  // « million » est un nom : « quatre-vingts millions », « deux cents millions »
  if (millions > 0) parties.push(`${moinsDeMille(millions, true)} million${millions > 1 ? "s" : ""}`);
  if (milliers > 0) parties.push(milliers === 1 ? "mille" : `${moinsDeMille(milliers, false)} mille`);
  if (reste > 0) parties.push(moinsDeMille(reste, true));
  return parties.join(" ");
}

/** « cent onze mille soixante-quatre euros et quatre-vingts centimes ». */
export function montantEnLettres(centimes: number): string {
  const euros = Math.floor(centimes / 100);
  const cts = Math.round(centimes % 100);
  const deEuros = euros > 0 && euros % 1_000_000 === 0 ? " d’euros" : ` euro${euros > 1 ? "s" : ""}`;
  const base = `${nombreEnLettres(euros)}${deEuros}`;
  return cts > 0 ? `${base} et ${nombreEnLettres(cts)} centime${cts > 1 ? "s" : ""}` : base;
}

/** Lit un montant saisi (« 111 064,80 », « 111064.8 € ») ; renvoie des centimes ou null. */
export function lireMontantEuros(s: string | null | undefined): number | null {
  const brut = t(s).replace(/[\s  €]/g, "").replace(/,/g, ".");
  if (!brut || !/^\d+(\.\d{1,2})?$/.test(brut)) return null;
  return Math.round(Number(brut) * 100);
}

/** « 111 064,80 € » (espaces simples, compatibles avec les exports). */
export function formaterEuros(centimes: number): string {
  const euros = Math.floor(centimes / 100);
  const cts = String(Math.round(centimes % 100)).padStart(2, "0");
  return `${String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${cts} €`;
}

/** « trente (30) jours » ; valeur non numérique conservée telle quelle. */
export function dureeEnLettres(valeur: string, unite: string): string {
  const n = Number(valeur.replace(",", "."));
  if (!Number.isInteger(n) || n <= 0) return `${valeur} ${unite}`;
  return `${nombreEnLettres(n)} (${n}) ${unite}`;
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « 09/09/2026 » ou « 2026-09-09 » → « 9 septembre 2026 » ; autre texte conservé. */
export function dateEnLettres(s: string): string {
  const v = t(s);
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${Number(m[3])} ${MOIS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${Number(m[1])} ${MOIS[Number(m[2]) - 1] ?? m[2]} ${m[3]}`;
  return v;
}

/** « 2026-09-09 » → « 09/09/2026 » ; autre texte conservé. */
export function dateCourte(s: string): string {
  const m = t(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : t(s);
}

const pourcent = (v: string) => `${v.replace(".", ",")} %`;

/** Termine chaque puce par « ; » et la dernière par « . », comme dans le modèle. */
function ponctuer(items: string[]): string[] {
  return items.map((x, i) => {
    const base = x.replace(/\s*[;.,]\s*$/, "");
    return `${base}${i === items.length - 1 ? "." : " ;"}`;
  });
}

// ---------------------------------------------------------------------------------------------
// Construction des segments
// ---------------------------------------------------------------------------------------------

type Morceau = string | SegmentCCAP | null | undefined | false;
const S = (...parts: Morceau[]): SegmentCCAP[] =>
  parts.filter((p): p is string | SegmentCCAP => Boolean(p)).map((p) => (typeof p === "string" ? { t: p } : p));
/** Valeur saisie, ou repère « à compléter » surligné. */
const v = (valeur: string, repere = A_COMPLETER): SegmentCCAP =>
  t(valeur) ? { t: t(valeur) } : { t: repere, manquant: true };
const g = (x: string): SegmentCCAP => ({ t: x, gras: true });
const p = (...parts: Morceau[]): BlocCCAP => ({ type: "p", segments: S(...parts) });
const puces = (items: (string | SegmentCCAP[])[]): BlocCCAP => ({
  type: "puces",
  items: items.map((i) => (typeof i === "string" ? [{ t: i }] : i)),
});
const sous = (numero: string, titre: string, ...blocs: BlocCCAP[]): SousArticleCCAP => ({ numero, titre, blocs });

/** Valeurs résolues utiles à l'éditeur (indications grises) et aux tests. */
export interface ValeursAutoCCAP {
  titreProjet: string;
  numeroMarche: string;
  titulaire: string;
  designationProjet: string;
  beneficiaire: string;
  designationFournitures: string;
  documentsReference: string;
  montantHT: number | null;
  montantTTC: number | null;
  dureeMois: string;
  jalons: JalonResolu[];
  echeancier: { libelle: string; montantHT: number | null }[];
  delaiPaiementJours: string;
  livraisonDestinataire: string;
  livraisonAdresse: string[];
  documentsTechniquesProjet: string;
  garantieMois: string;
  penaliteTauxJour: string;
  penalitePlafond: string;
  definitions: { terme: string; definition: string }[];
  titulaireSignataire: string;
  listes: Record<CleListeCCAP, string[]>;
}

/** Valeurs automatiques (avant saisie de la SA) déduites du CCTP, du marché, du projet et de la configuration. */
export function valeursAutoCCAP(src: SourcesCCAP): ValeursAutoCCAP {
  const cfg = CONFIG_ORGANISATION.ccap;
  const def = cfg.parDefaut;
  const { cctp, marche } = src.parcours;
  const annee = (src.dateReference ?? new Date().toISOString()).slice(0, 4);

  const jalons: JalonResolu[] = cctp.postes.flatMap((poste) =>
    poste.echeances
      .filter((e) => t(e.echeance) || t(e.activite))
      .map((e) => {
        const m = t(e.echeance).match(/(\d+)\s*(jours?|semaines?|mois)/i);
        const unite: UniteDelaiCCAP = !m ? "mois" : m[2]!.toLowerCase().startsWith("sem") ? "semaines" : m[2]!.toLowerCase().startsWith("j") ? "jours" : "mois";
        return {
          delai: m ? m[1]! : "",
          unite,
          intitule: [t(poste.titre), t(e.activite)].filter(Boolean).join(" : "),
        };
      }),
  );
  const fournitures = cctp.fournitures.map((f) => t(f.intitule)).filter(Boolean);
  const montantHT = marche.montantEngageCentimes;

  return {
    titreProjet: src.projetNom.toUpperCase(),
    numeroMarche: t(marche.referenceMarche) || `${annee}-${POINTS_COURTS}-${src.projetCode}`,
    titulaire: t(cctp.titulaireSociete),
    designationProjet: src.projetNom,
    beneficiaire: cfg.administration.representantArticle,
    designationFournitures: fournitures.length > 0 ? fournitures.map(minuscule).join(", ") : def.designationFournitures,
    documentsReference: lignes(cctp.documentsReference).join(", "),
    montantHT,
    montantTTC: montantHT !== null ? Math.round(montantHT * (1 + def.tvaPourcent / 100)) : null,
    dureeMois: dureeDepuisJalons(jalons),
    jalons,
    echeancier: def.echeancier.map((libelle) => ({ libelle, montantHT: null })),
    delaiPaiementJours: String(def.delaiPaiementJours),
    livraisonDestinataire: t(cctp.livraisonReceveur) || cfg.administration.destinataireLivraison,
    livraisonAdresse: [...lignes(cctp.livraisonAdresse), ...lignes(cctp.livraisonVille)],
    documentsTechniquesProjet: def.documentsTechniquesProjet,
    garantieMois: t(cctp.garantie).match(/(\d+)\s*mois/i)?.[1] ?? String(def.garantieMois),
    penaliteTauxJour: String(def.penaliteTauxJourPourcent),
    penalitePlafond: String(def.penalitePlafondPourcent),
    definitions: [
      ...cctp.sigles.filter((x) => t(x.sigle)).map((x) => ({ terme: t(x.sigle), definition: t(x.signification) })),
      ...cctp.termes.filter((x) => t(x.terme)).map((x) => ({ terme: t(x.terme), definition: t(x.definition) })),
    ],
    titulaireSignataire: t(cctp.correspondantTitulaire),
    listes: {
      prestations: fournitures.length > 0 ? fournitures.map(minuscule) : [...cfg.listesParDefaut.prestations],
      resultats: [...cfg.listesParDefaut.resultats],
      cessionDroits: [...cfg.listesParDefaut.cessionDroits],
      documentsTechniques: [...cfg.listesParDefaut.documentsTechniques],
      defautsCouverts: [...cfg.listesParDefaut.defautsCouverts],
    },
  };
}

export interface JalonResolu {
  delai: string;
  unite: UniteDelaiCCAP;
  intitule: string;
}

/** « T0 + 6 semaines » ; « T0 » seul si le délai n'est pas renseigné. */
export function echeanceJalon(j: Pick<JalonResolu, "delai" | "unite">): string {
  const n = Number(t(j.delai).replace(",", "."));
  if (!t(j.delai) || !Number.isFinite(n)) return "T0";
  const unite = j.unite === "mois" ? "mois" : n > 1 ? j.unite : j.unite.replace(/s$/, "");
  return `T0 + ${t(j.delai)} ${unite}`;
}

/** Durée prévisionnelle en mois = échéance la plus lointaine des jalons. */
export function dureeDepuisJalons(jalons: Pick<JalonResolu, "delai" | "unite">[]): string {
  let max = 0;
  for (const j of jalons) {
    const n = Number(t(j.delai).replace(",", "."));
    if (!Number.isFinite(n) || n <= 0) continue;
    const mois = j.unite === "mois" ? n : j.unite === "semaines" ? (n * 7) / 30.44 : n / 30.44;
    max = Math.max(max, Math.ceil(mois - 1e-9));
  }
  return max > 0 ? String(max) : "";
}

/** CCAP complet : couverture, annexes et 24 articles. */
export function resoudreCCAP(src: SourcesCCAP): DonneesDocumentCCAP {
  const cfg = CONFIG_ORGANISATION.ccap;
  const adm = cfg.administration;
  const r: ContenuCCAP = { ...creerContenuCCAPVide(), ...(src.parcours.ccap.redaction ?? {}) };
  const auto = valeursAutoCCAP(src);

  const representant = adm.representantArticle; // « la BOULANGIX »
  const Representant = majuscule(representant);
  const deRepresentant = `de ${representant}`;
  const titulaire = t(r.titulaireSociete) || auto.titulaire;
  const segTitulaire = v(titulaire);
  const liste = (cle: CleListeCCAP) => ponctuer(lignes(r.listes[cle]).length > 0 ? lignes(r.listes[cle]) : auto.listes[cle]);
  const nb = (valeur: string, unite: string, repere = POINTS_COURTS) =>
    t(valeur) ? { t: dureeEnLettres(t(valeur), unite) } : { t: `${repere} ${unite}`, manquant: true };

  // Montants
  const montantHT = lireMontantEuros(r.montantHT) ?? auto.montantHT;
  const montantTTC =
    lireMontantEuros(r.montantTTC) ??
    (montantHT !== null ? Math.round(montantHT * (1 + cfg.parDefaut.tvaPourcent / 100)) : null);
  const echeancier =
    r.echeancier.filter((e) => t(e.libelle) || t(e.montantHT)).length > 0
      ? r.echeancier
          .filter((e) => t(e.libelle) || t(e.montantHT))
          .map((e) => ({ libelle: t(e.libelle), montantHT: lireMontantEuros(e.montantHT) }))
      : auto.echeancier;
  const sommeEcheances = echeancier.reduce((s, e) => s + (e.montantHT ?? 0), 0);
  const totalEcheancier = echeancier.some((e) => e.montantHT !== null) ? sommeEcheances : montantHT;

  // Dates & références
  const devisDate = t(r.devisDate);
  const ndaNumero = t(r.ndaNumero);
  const ndaDate = t(r.ndaDate);
  const documentsReference = t(r.documentsReference) || auto.documentsReference;
  const definitions =
    r.definitions.filter((d) => t(d.a) || t(d.b)).length > 0
      ? r.definitions.filter((d) => t(d.a) || t(d.b)).map((d) => ({ terme: t(d.a), definition: t(d.b) }))
      : auto.definitions;
  const jalonsSaisis = (Array.isArray(r.jalons) ? r.jalons : []).filter((j) => t(j.delai) || t(j.intitule));
  const jalons: JalonResolu[] = jalonsSaisis.length > 0 ? jalonsSaisis : auto.jalons;
  const dureeMois = t(r.dureeMois) || dureeDepuisJalons(jalons);
  const adresse = lignes(r.livraisonAdresse).length > 0 ? lignes(r.livraisonAdresse) : auto.livraisonAdresse;
  const designationFournitures = t(r.designationFournitures) || auto.designationFournitures;
  const designationProjet = t(r.designationProjet) || auto.designationProjet;
  const garantieMois = t(r.garantieMois) || auto.garantieMois;
  const taux = t(r.penaliteTauxJour) || auto.penaliteTauxJour;
  const plafond = t(r.penalitePlafond) || auto.penalitePlafond;
  const tableauLibre = [...r.tableauLibre.map((l) => [t(l.a), t(l.b)])];
  while (tableauLibre.length < cfg.parDefaut.tableauLibreLignes) tableauLibre.push(["", ""]);
  const signataire = t(r.titulaireSignataire) || auto.titulaireSignataire;
  const ndaMention: SegmentCCAP[] = ndaNumero
    ? S(`l’accord de confidentialité (NDA n°${ndaNumero}${ndaDate ? ` du ${dateEnLettres(ndaDate)}` : ""})`)
    : S("l’accord de confidentialité (NDA ", { t: A_COMPLETER, manquant: true }, ")");

  const articles: Omit<ArticleCCAP, "numero" | "id">[] = [
    {
      titre: "IDENTIFICATION DES PARTIES CONTRACTANTES",
      blocs: [
        p(`Le présent marché est conclu au nom de ${adm.nom}, représentée par ${adm.representant}, ci-après désigné « l'Administration » ou « le Pouvoir adjudicateur ».`),
        p(`La personne habilitée à signer le présent contrat, ses éventuels avenants, les décisions de mise en demeure ou de résiliation est le ${cfg.rpa.identite}, ${cfg.rpa.fonction}, agissant en qualité de Représentant du Pouvoir Adjudicateur (RPA).`),
        p(`La gestion technique et administrative du marché est intégralement et exclusivement confiée à ${representant}.`),
        p(`Toutefois, le marché est financé sur les crédits budgétaires de ${cfg.serviceGestionnaire}, désigné ci-après « Service gestionnaire ».`),
        p(`Pour toute la durée d'exécution du contrat, ${representant} est l'interlocuteur unique du titulaire. Il dispose de la compétence exclusive pour :`),
        puces([
          "Émettre, signer et notifier les bons de commande.",
          "Valider les livrables, prestations et matériels.",
          "Liquider, mandater et payer les factures sur ses crédits budgétaires propres.",
          "Appliquer les pénalités et instruire les éventuels litiges d'exécution.",
        ]),
        p(`Le suivi technique et opérationnel des prestations relève ${deRepresentant}. Les décisions d'admission et les décisions contractuelles sont prises par le RPA.`),
      ],
      sousArticles: [],
    },
    {
      titre: "MODALITÉS D’EXÉCUTION ET INTERLOCUTEURS",
      blocs: [],
      sousArticles: [
        sous(
          "2.1",
          "Suivi administratif et financier",
          p("L'Administration assure le suivi administratif et financier du marché, dans les limites des compétences qui lui sont attribuées."),
          p("Aucune prestation supplémentaire ne peut être engagée sans accord préalable écrit de l'autorité compétente."),
        ),
        sous(
          "2.2",
          "Suivi technique et opérationnel",
          p(`${Representant} assure le suivi technique et opérationnel des prestations.`),
          p(`Le titulaire travaille en coordination avec les correspondants désignés par ${representant}, conformément au CCTP. L'Administration assure la coordination administrative avec le titulaire et relaie, le cas échéant, les demandes et validations nécessaires à l'exécution du marché.`),
        ),
      ],
    },
    {
      titre: "FACTURATION ET ROUTAGE COMPTABLE",
      blocs: [
        p("Les prestations sont financées sur les crédits budgétaires propres du Service Gestionnaire. Les factures électroniques doivent être déposées sur la plateforme Chorus Pro en renseignant obligatoirement les identifiants exclusifs suivants :"),
        puces([
          S("Siret de l'établissement : ", v(r.siret), " ;"),
          S("Code Service Chorus Pro du Service Gestionnaire : ", v(r.codeServiceChorus), " ;"),
          S("Numéro d'engagement : ", v(r.numeroEngagement), "."),
        ]),
        p("En sus du dépôt via Chorus Pro, les factures sont transmises par voie électronique à l’adresse suivante : ", v(r.emailFactures)),
      ],
      sousArticles: [],
    },
    {
      titre: "DOCUMENTS CONTRACTUELS",
      blocs: [],
      sousArticles: [
        sous(
          "4.1",
          "Forme du marché",
          p(cfg.formeMarche),
          p("En raison de son objet et des informations sensibles auxquelles il se rapporte, le présent marché est soumis aux dispositions applicables aux marchés prévus par l’article L1113-1 du Code de la commande publique."),
          p("Il est conclu dans les conditions prévues par les documents contractuels du marché."),
          p("L'exécution du marché nécessite la mise en œuvre de mesures particulières destinées à assurer la protection des intérêts essentiels de l'État ainsi que, le cas échéant, l'accès à des informations ou supports protégés."),
        ),
        sous(
          "4.2",
          "Ordre de priorité des pièces contractuelles",
          p("Les pièces constitutives du marché sont, par ordre de priorité décroissante :"),
          {
            type: "numeros",
            items: [
              S("le présent Cahier des Clauses Administratives Particulières (CCAP) valant Acte d’engagement et ses annexes ;"),
              S("le Cahier des Clauses Techniques Particulières (CCTP) ;"),
              S("le devis de ", segTitulaire, " en date du ", devisDate ? dateEnLettres(devisDate) : { t: A_COMPLETER, manquant: true }, " ;"),
              S("le cas échéant, les documents techniques et engagements complémentaires acceptés par les parties."),
            ],
          },
          p("En cas de contradiction entre les stipulations des pièces contractuelles, la pièce de rang supérieur prévaut."),
          p(
            "Les documents de référence mentionnés dans le CCTP, notamment ",
            ...(documentsReference ? [documentsReference, " et "] : []),
            ...ndaMention,
            ", s’appliquent dans leur champ respectif. Ils ne constituent des pièces contractuelles du marché que dans la mesure où leur incorporation est expressément prévue.",
          ),
          p("Toute modification des pièces contractuelles est effectuée dans les conditions prévues au présent CCAP et par voie d’avenant lorsque celui-ci est requis."),
        ),
      ],
    },
    {
      titre: "DÉFINITIONS",
      blocs: [
        p("Pour l’application du présent marché, les termes suivants sont entendus comme suit :"),
        puces([
          S(g("Acheteur"), ` : ${adm.nom}, représentée par ${representant}.`),
          S(g("Titulaire"), " : la société ", segTitulaire, ", cocontractante de l’acheteur."),
          ...definitions.map((d) => S(g(d.terme), " : ", v(d.definition), d.definition && !/[.!?]$/.test(d.definition) ? "." : "")),
          S(g("Prestations"), " : ensemble des travaux de conception, de développement, de prototypage, d’essais, d’adaptation, de fourniture et de documentation prévus au CCTP."),
          S(g("Fournitures"), ` : équipements et accessoires attendus au titre du marché, notamment ${designationFournitures}.`),
          S(g("Jalon"), " : étape contractuelle identifiée dans le calendrier d’exécution du CCTP."),
          S(g("Admission"), " : décision prise par l’autorité compétente de l’acheteur constatant la conformité des prestations et fournitures aux exigences contractuelles."),
        ]),
      ],
      sousArticles: [],
    },
    {
      titre: "OBJET ET MONTANT DU MARCHÉ",
      blocs: [],
      sousArticles: [
        sous(
          "6.1",
          "Objet du marché",
          p(
            "Le présent marché a pour objet la conception, le développement, le prototypage, les essais, l’adaptation et la fourniture d’équipements destinés à ",
            t(r.beneficiaire) || auto.beneficiaire,
            ", dans le cadre du projet ",
            designationProjet,
            ".",
          ),
          p("Les prestations portent notamment sur :"),
          puces(liste("prestations")),
          p("Les caractéristiques fonctionnelles et techniques attendues sont définies dans le CCTP."),
          p("Le titulaire est tenu de réaliser les prestations conformément aux exigences contractuelles et aux objectifs fonctionnels et opérationnels définis par l’acheteur."),
        ),
        sous(
          "6.2",
          "Montant du marché",
          p("Le présent marché est conclu à prix global et forfaitaire."),
          montantHT !== null
            ? p(
                `Le présent marché est conclu pour un montant de ${montantEnLettres(montantHT)} hors taxes (${formaterEuros(montantHT)} HT)`,
                montantTTC !== null
                  ? `, soit ${montantEnLettres(montantTTC)} toutes taxes comprises (${formaterEuros(montantTTC)} TTC).`
                  : ".",
              )
            : p("Le présent marché est conclu pour un montant de ", { t: A_COMPLETER, manquant: true }, " hors taxes, soit ", { t: A_COMPLETER, manquant: true }, " toutes taxes comprises."),
          p("Ce montant comprend l'ensemble des prestations, fournitures, frais de déplacement, frais de livraison, réunions, essais, documentation et dépenses nécessaires à la bonne exécution du marché."),
          p("Les prix sont fermes et définitifs pendant toute la durée du marché."),
        ),
      ],
    },
    {
      titre: "DURÉE DU MARCHÉ ET DÉLAIS D’EXÉCUTION",
      blocs: [],
      sousArticles: [
        sous(
          "7.1",
          "Durée",
          p("Le marché prend effet à compter de sa date de notification au titulaire, désignée par T0."),
          p(
            "Sa durée prévisionnelle d’exécution est de ",
            dureeMois ? dureeEnLettres(dureeMois, "mois") : { t: `${POINTS_COURTS} mois`, manquant: true },
            " à compter de T0, conformément au calendrier des jalons défini au CCTP.",
          ),
        ),
        sous(
          "7.2",
          "Jalons contractuels",
          p("Les prestations sont exécutées selon les échéances suivantes :"),
          jalons.length > 0
            ? puces(jalons.map((j) => S(g(echeanceJalon(j)), " – ", t(j.intitule) ? t(j.intitule) : { t: A_COMPLETER, manquant: true })))
            : puces([S(g(`T0 + ${POINTS_COURTS} mois`), " – ", { t: A_COMPLETER, manquant: true })]),
        ),
        sous(
          "7.3",
          "Respect des délais",
          p("Le titulaire s’engage à respecter les échéances contractuelles."),
          p("Tout risque de retard susceptible d’affecter le calendrier d’exécution est signalé sans délai à l’acheteur, accompagné des éléments d’explication et des mesures correctives envisagées."),
          p("Toute modification d’un délai contractuel doit faire l’objet d’un accord formalisé par l’autorité compétente de l’acheteur."),
        ),
      ],
    },
    {
      titre: "CONDITIONS DE PAIEMENT",
      blocs: [
        p("Le règlement du marché intervient selon le calendrier de paiement défini ci-après."),
        p("Les échéances prévues sont les suivantes :"),
        {
          type: "tableau",
          entetes: ["Échéance", "Montant HT"],
          largeurs: [0.7, 0.3],
          lignes: [
            ...echeancier.map((e) => [e.libelle, e.montantHT !== null ? formaterEuros(e.montantHT) : ""]),
            ["Total", totalEcheancier !== null ? formaterEuros(totalEcheancier) : ""],
          ],
          alignDroite: [1],
          derniereLigneGras: true,
        },
        p("Le versement initial sera qualifié et encadré conformément aux dispositions applicables aux avances et acomptes. Sa qualification devra être précisée avant la signature du marché."),
        p("Les demandes de paiement sont adressées au Service gestionnaire selon les modalités prévues à l'article 3."),
        p("Le paiement du solde intervient après admission des prestations et fournitures correspondantes."),
        p(
          "Le délai global de paiement est fixé à ",
          dureeEnLettres(t(r.delaiPaiementJours) || auto.delaiPaiementJours, "jours"),
          ", sous réserve des dispositions réglementaires applicables.",
        ),
      ],
      sousArticles: [],
    },
    {
      titre: "MODALITÉS DE LIVRAISON",
      blocs: [
        p("Les fournitures et documents sont livrés à l'adresse suivante :"),
        { type: "p", retrait: true, segments: S(t(r.livraisonDestinataire) || auto.livraisonDestinataire) },
        ...(adresse.length > 0
          ? adresse.map((l): BlocCCAP => ({ type: "p", retrait: true, segments: S(l) }))
          : [{ type: "p", retrait: true, segments: [{ t: A_COMPLETER, manquant: true }] } as BlocCCAP]),
        p("Chaque livraison est accompagnée d'un bordereau précisant le numéro du marché, l'identification du titulaire ainsi que la nature et les quantités des fournitures livrées."),
        p("Le titulaire demeure responsable de la conservation et de l’acheminement des fournitures jusqu’à leur remise au lieu de livraison contractuel, sous réserve des dispositions particulières convenues entre les parties."),
        p("La remise matérielle des fournitures ne vaut pas admission de celles-ci."),
      ],
      sousArticles: [],
    },
    {
      titre: "VÉRIFICATION ET ADMISSION DES PRESTATIONS",
      blocs: [
        p("Les prestations et fournitures font l'objet de vérifications conformément aux dispositions du CCTP, sous réserve de son applicabilité."),
        p(`${Representant} assure les vérifications techniques et opérationnelles, notamment :`),
        puces([
          "la conformité qualitative et quantitative des fournitures ;",
          "le respect des exigences techniques du CCTP ;",
          "la conformité des équipements livrés ;",
          "la réalisation des essais et vérifications d'emploi prévus.",
        ]),
        p("Les résultats des vérifications sont communiqués au Service gestionnaire afin de permettre le traitement administratif de l'admission et des demandes de paiement."),
        p("La décision d'admission, d'ajournement, de réfaction ou de rejet est prise par l'Administration, conformément aux stipulations contractuelles et aux délégations applicables."),
        p("En cas de non-conformité imputable au titulaire, celui-ci procède, à ses frais, aux corrections ou remplacements nécessaires dans les délais fixés par l'Administration."),
      ],
      sousArticles: [],
    },
    {
      titre: "OBLIGATIONS DU TITULAIRE",
      blocs: [],
      sousArticles: [
        sous(
          "11.1",
          "Obligation d’exécution conforme",
          p("Le titulaire s’engage à exécuter l’ensemble des prestations conformément :"),
          puces([
            "aux stipulations du présent CCAP ;",
            "aux exigences techniques et fonctionnelles du CCTP ;",
            "aux jalons et délais contractuels ;",
            "aux règles de l’art applicables à la conception et à la fabrication des équipements concernés.",
          ]),
          p("Il mobilise les moyens humains, techniques et matériels nécessaires à la réalisation des prestations."),
          p("Le titulaire s'engage à limiter l'impact environnemental des prestations réalisées dans le cadre du marché, notamment en privilégiant, lorsque cela est compatible avec les exigences de sécurité et les contraintes opérationnelles du marché, la dématérialisation des échanges et des livrables, l'optimisation des ressources informatiques et la limitation des impressions et supports physiques."),
        ),
        sous(
          "11.2",
          "Organisation et suivi du projet",
          p("Conformément au CCTP, le titulaire organise la réunion de lancement dans le délai prévu et présente notamment l’organisation du projet, les moyens mobilisés, les coordonnées des membres de l’équipe et les modalités de gestion des risques et du planning."),
          p("Il participe aux réunions d’avancement et réunions techniques organisées à la demande de l’acheteur."),
          p("À chaque réunion d’avancement, il présente notamment :"),
          puces([
            "l’état d’avancement des travaux ;",
            "les jalons réalisés et à venir ;",
            "les éventuels écarts par rapport au calendrier contractuel ;",
            "les activités techniques réalisées ;",
            "les travaux prévus sur la période suivante ;",
            "l’état des risques et les mesures de maîtrise associées ;",
            "l’état de la production documentaire.",
          ]),
        ),
        sous(
          "11.3",
          "Comptes rendus et documentation",
          p("Le titulaire assure le secrétariat des réunions et établit les comptes rendus correspondants."),
          p("Il tient à jour un état de la production documentaire et le communique à l’acheteur dans le cadre du suivi du projet."),
          p(
            "Il remet les documents techniques attendus au titre du marché, notamment ",
            t(r.documentsTechniquesProjet) || auto.documentsTechniquesProjet,
            " et toute documentation prévue au CCTP.",
          ),
        ),
        sous(
          "11.4",
          "Alerte et devoir de conseil",
          p("Le titulaire informe sans délai l’acheteur de toute difficulté technique, organisationnelle ou matérielle susceptible de compromettre la conformité des fournitures, la tenue des délais ou la bonne exécution du marché."),
          p("Il propose les mesures correctives adaptées et ne peut se prévaloir d’une difficulté dont il avait connaissance ou qu’il aurait dû signaler pour se soustraire à ses obligations contractuelles."),
        ),
      ],
    },
    {
      titre: "SÉCURITÉ, CONFIDENTIALITÉ ET PROTECTION DES INFORMATIONS",
      blocs: [],
      sousArticles: [
        sous(
          "12.1",
          "Respect des engagements de confidentialité",
          p(
            "Le titulaire est tenu de respecter les obligations de confidentialité résultant ",
            ...(ndaNumero
              ? [`du NDA n°${ndaNumero}${ndaDate ? ` signé le ${dateEnLettres(ndaDate)}` : ""}`]
              : ["du NDA ", { t: A_COMPLETER, manquant: true } as SegmentCCAP]),
            ` entre ${representant} et `,
            segTitulaire,
            ", ainsi que les stipulations du présent marché.",
          ),
          p("Il s’interdit toute divulgation à des tiers non autorisés des informations, documents, données, éléments techniques ou opérationnels dont il aurait connaissance dans le cadre de l’exécution du marché."),
          p("Ces informations ne peuvent être utilisées qu'aux seules fins de réalisation des prestations contractuelles."),
        ),
        sous(
          "12.2",
          "Protection des informations",
          p("Le titulaire prend toutes les mesures nécessaires pour garantir la protection des informations qui lui sont communiquées ou auxquelles il accède."),
          p("Il limite leur accès aux seules personnes intervenant effectivement dans l’exécution du marché et ayant besoin d’en connaître."),
          p("Il veille à ce que ses personnels et, le cas échéant, ses sous-traitants autorisés respectent les mêmes obligations."),
          p("Lorsque des informations ou supports relèvent d’un régime réglementaire particulier de protection, le titulaire applique les règles et mesures de sécurité correspondantes, telles qu’elles lui auront été notifiées."),
        ),
        sous(
          "12.3",
          "Communication extérieure",
          p(`Toute communication relative au marché, notamment sous la forme d’articles, de publications sur internet ou les réseaux sociaux, de présentations commerciales, de participation à des salons ou événements, est soumise à l’accord préalable ${deRepresentant}.`),
          p(`Le titulaire s’interdit notamment de faire état de la référence ${deRepresentant}, du projet ${designationProjet} ou des équipements développés à des fins commerciales ou promotionnelles sans autorisation écrite préalable.`),
        ),
        sous(
          "12.4",
          "Durée des obligations",
          p("Les obligations de confidentialité demeurent applicables pendant toute la durée du marché et après son expiration ou sa résiliation, aussi longtemps que les informations concernées ne sont pas devenues publiques de manière licite ou que leur protection demeure requise."),
        ),
      ],
    },
    {
      titre: "SOUS-TRAITANCE",
      blocs: [
        p("Le titulaire ne peut confier à un sous-traitant l’exécution de tout ou partie des prestations qu’après acceptation du sous-traitant par l’acheteur et agrément de ses conditions de paiement, dans les conditions prévues par le Code de la commande publique."),
        p("Toute demande d’acceptation comporte les informations et pièces justificatives nécessaires à l’examen de la candidature du sous-traitant et des conditions de paiement proposées."),
        p("Compte tenu de la nature du marché, toute intervention d’un sous-traitant est également soumise au respect des exigences de sécurité et de confidentialité applicables."),
        p("Le titulaire demeure personnellement responsable de la bonne exécution de l’ensemble des obligations contractuelles."),
        p("Il s’assure que les obligations de confidentialité, de sécurité et de protection des informations sont répercutées dans les contrats conclus avec ses sous-traitants."),
        p("La sous-traitance totale du marché est interdite."),
      ],
      sousArticles: [],
    },
    {
      titre: "PROPRIÉTÉ INTELLECTUELLE ET DROITS D’UTILISATION",
      blocs: [],
      sousArticles: [
        sous(
          "14.1",
          "Éléments préexistants",
          p("Les droits de propriété intellectuelle attachés aux éléments, méthodes, procédés, dessins, modèles, savoir-faire et documents détenus par le titulaire ou par des tiers avant la notification du marché demeurent la propriété de leurs titulaires respectifs."),
          p("Le titulaire identifie, avant leur incorporation aux résultats du marché, les éléments préexistants susceptibles d'être utilisés pour la conception ou la fabrication des équipements."),
          p("Il précise notamment leur origine, leur titulaire, les droits nécessaires à leur utilisation ainsi que les éventuelles restrictions applicables."),
          p("Le titulaire garantit à l'acheteur qu'il dispose des autorisations nécessaires pour utiliser ces éléments dans le cadre de l'exécution du marché."),
          p("Aucun élément préexistant ne peut être incorporé aux résultats du marché si cette incorporation est susceptible de limiter les droits d'utilisation, de reproduction ou d'exploitation accordés à l'acheteur, sans information et accord préalables de celui-ci."),
        ),
        sous(
          "14.2",
          "Résultats réalisés dans le cadre du marché",
          p("Les résultats spécifiquement réalisés dans le cadre du présent marché comprennent notamment :"),
          puces(liste("resultats")),
          p("Les droits patrimoniaux attachés aux résultats réalisés spécifiquement pour le marché font l'objet d'une cession au bénéfice de l'acheteur, dans les conditions définies par les dispositions du présent article et sous réserve des droits de tiers et des éléments préexistants identifiés à l'article 14.1."),
          p("Cette cession comprend notamment les droits de :"),
          puces(liste("cessionDroits")),
          p("Ces droits sont accordés pour les besoins de l'acheteur, sur le territoire nécessaire à l'exercice de ses missions, pour la durée légale de protection des droits concernés."),
          p("La rémunération de cette cession est réputée comprise dans le prix du marché, sous réserve de sa prise en compte dans l'offre financière du titulaire."),
          p("Les modalités précises de cette cession, notamment les résultats concernés et les éventuelles exclusions, sont détaillées dans une annexe de propriété intellectuelle jointe au marché."),
          p("Les droits moraux des auteurs demeurent soumis aux dispositions légales applicables."),
        ),
        sous(
          "14.3",
          "Garantie des droits",
          p("Le titulaire garantit qu'il dispose de l'ensemble des droits, autorisations et licences nécessaires à la réalisation des prestations et à la remise des résultats prévus au marché."),
          p("Il garantit l'acheteur contre toute réclamation ou action de tiers fondée sur une atteinte aux droits de propriété intellectuelle résultant de l'utilisation des résultats conformément aux stipulations contractuelles."),
          p("Le titulaire informe immédiatement l'acheteur de toute difficulté ou restriction susceptible de limiter l'utilisation des résultats ou des éléments incorporés aux équipements."),
          p("Il ne peut introduire dans les résultats aucun élément soumis à des droits de tiers incompatibles avec les droits accordés à l'acheteur."),
        ),
        sous(
          "14.4",
          "Remise des documents techniques",
          p("Le titulaire remet à l'acheteur, au plus tard lors de l'admission définitive des prestations, l'ensemble des documents techniques prévus au CCTP."),
          p("Ces documents comprennent notamment, selon les exigences du CCTP :"),
          puces(liste("documentsTechniques")),
          p("Les documents sont remis dans des formats exploitables et modifiables, lorsque leur nature le permet, ainsi que dans les formats de consultation usuels."),
          p("La remise matérielle des documents ne vaut pas, à elle seule, cession des droits de propriété intellectuelle. Les droits correspondants sont définis conformément à l'article 14.2."),
        ),
        sous(
          "14.5",
          "Continuité de fabrication et transfert des éléments techniques",
          p("À l'issue du marché ou en cas de cessation anticipée de celui-ci, l'acheteur doit pouvoir assurer la continuité de l'approvisionnement, de l'entretien, de la réparation et de l'évolution des équipements."),
          p("À cette fin, le titulaire remet à l'acheteur, sur demande de celui-ci, les éléments techniques nécessaires à la reprise de la fabrication ou à son transfert vers un autre opérateur économique, dans la limite des droits détenus par l'acheteur conformément au présent article."),
          p("Le titulaire apporte son concours à l'acheteur ou au nouvel opérateur économique désigné par celui-ci pour faciliter la compréhension et l'exploitation des documents techniques transmis."),
          p("Cette obligation comprend notamment la transmission des versions actualisées des patrons, gabarits, gradations, dessins, nomenclatures et fiches techniques nécessaires à la fabrication des équipements."),
          p("Les modalités pratiques, délais et éventuelles prestations complémentaires de transfert sont définis par l'acheteur en fonction des besoins identifiés."),
          p("Aucune disposition du présent article ne peut avoir pour effet de limiter les droits d'utilisation, de reproduction et de fabrication accordés à l'acheteur au titre de l'article 14.2."),
        ),
        sous(
          "14.6",
          "Fin des prestations",
          p("À l'issue du marché, le titulaire restitue à l'acheteur l'ensemble des documents, informations, supports et éléments techniques qui lui ont été confiés pour l'exécution des prestations."),
          p("Il procède, sur instruction de l'acheteur, à la suppression ou à la destruction des copies qu'il détient, sous réserve des obligations légales de conservation qui lui sont applicables."),
          p("Le titulaire certifie, à la demande de l'acheteur, avoir procédé à cette restitution ou destruction."),
          p("Cette obligation ne fait pas obstacle à la conservation des documents dont la détention est légalement obligatoire, sous réserve du respect des obligations de confidentialité."),
        ),
      ],
    },
    {
      titre: "GARANTIE DES ÉQUIPEMENTS",
      blocs: [],
      sousArticles: [
        sous(
          "15.1",
          "Durée de garantie",
          p(`Le titulaire garantit l'ensemble des équipements fournis au titre du présent marché pendant une période de ${dureeEnLettres(garantieMois, "mois")} à compter de leur admission par l'acheteur.`),
          p("Cette garantie couvre les défauts de fabrication, les vices, les malfaçons et les non-conformités imputables au titulaire ou à ses sous-traitants."),
          p(`Elle s'applique notamment aux ${designationFournitures.replace(/^(les|des)\s+/i, "")}, matières, composants, accessoires et éléments constitutifs des équipements.`),
        ),
        sous(
          "15.2",
          "Étendue de la garantie",
          p("Pendant toute la période de garantie, le titulaire assure, sans frais supplémentaires pour l'acheteur, la réparation ou le remplacement des équipements présentant un défaut relevant de la garantie."),
          p("Sont notamment couverts :"),
          puces(liste("defautsCouverts")),
          p("La garantie ne couvre pas les détériorations résultant d'une utilisation manifestement anormale, d'un accident ou d'une modification non autorisée des équipements, lorsque ces circonstances sont établies par le titulaire."),
        ),
        sous(
          "15.3",
          "Modalités de mise en œuvre",
          p("L'acheteur signale au titulaire tout défaut ou dysfonctionnement constaté pendant la période de garantie."),
          p("Le titulaire accuse réception de la demande et propose les modalités de prise en charge dans un délai de ", nb(r.delaiPriseEnChargeJours, "jours ouvrés"), " à compter de sa notification."),
          p("La réparation ou le remplacement intervient dans un délai maximal de ", nb(r.delaiReparationJours, "jours ouvrés"), ", sauf délai différent accepté par écrit par l'acheteur en raison de la nature du défaut ou des contraintes techniques."),
          p("Les opérations de réparation, de remplacement, de transport et de réexpédition sont intégralement prises en charge par le titulaire."),
        ),
        sous(
          "15.4",
          "Prolongation de la garantie",
          p(`Les équipements réparés ou remplacés bénéficient d'une garantie de ${dureeEnLettres(garantieMois, "mois")} à compter de leur nouvelle admission.`),
          p("Les interventions réalisées au titre de la garantie ne peuvent donner lieu à aucune facturation supplémentaire à l'acheteur."),
          p("La mise en œuvre de la garantie ne fait pas obstacle à l'application des autres dispositions contractuelles relatives à la responsabilité du titulaire."),
        ),
      ],
    },
    {
      titre: "PÉNALITÉS",
      blocs: [{ type: "tableau", entetes: null, largeurs: [0.65, 0.35], lignes: tableauLibre }],
      sousArticles: [
        sous(
          "16.1",
          "Pénalités pour retard",
          p("En cas de dépassement imputable au titulaire des délais contractuels définis à l'article 7 du présent CCAP et au calendrier d'exécution figurant au CCTP, le titulaire est passible de pénalités de retard."),
          p(`Le montant de la pénalité est fixé à ${pourcent(taux)} du montant HT de la prestation ou du livrable concerné par jour calendaire de retard.`),
          p("Lorsque la prestation ou le livrable concerné fait l'objet d'une valorisation distincte dans l'annexe financière, cette valorisation constitue l'assiette de calcul de la pénalité."),
          p("Les pénalités sont calculées à compter du lendemain de la date contractuellement prévue pour la remise du livrable ou l'exécution du jalon concerné, jusqu'à la date de remise effective et conforme."),
          p(`Le montant cumulé des pénalités de retard est plafonné à ${pourcent(plafond)} du montant HT total du marché.`),
        ),
        sous(
          "16.2",
          "Mise en demeure et imputabilité",
          p("Avant l'application des pénalités, le titulaire est informé par notification écrite du retard constaté et des obligations contractuelles concernées."),
          p("Il dispose d'un délai de ", nb(r.delaiObservationsJours, "jours ouvrés"), " pour présenter ses observations et justifier les circonstances du retard."),
          p("Les pénalités ne sont pas applicables lorsque le titulaire établit que le retard résulte :"),
          puces([
            "D'un fait imputable à l'Administration ;",
            "D'un cas de force majeure ;",
            "D'une circonstance extérieure présentant les caractères permettant de dégager sa responsabilité conformément aux règles applicables.",
          ]),
          p(`Le titulaire informe sans délai le Service gestionnaire et ${representant} de tout événement susceptible d'affecter le calendrier contractuel et communique les éléments justificatifs correspondants.`),
        ),
        sous(
          "16.3",
          "Plafonnement et recouvrement",
          p(`Le montant cumulé des pénalités de retard ne peut excéder ${pourcent(plafond)} du montant HT total du marché.`),
          p("Les pénalités sont liquidées par le Service gestionnaire dans le cadre de ses compétences et mises en recouvrement selon les règles de la comptabilité publique."),
          p("Leur application ne libère pas le titulaire de son obligation d'exécuter les prestations contractuelles et ne fait pas obstacle à la mise en œuvre d'une procédure de résiliation dans les conditions prévues à l'article 17."),
        ),
      ],
    },
    {
      titre: "RÉSILIATION DU MARCHÉ",
      blocs: [],
      sousArticles: [
        sous(
          "17.1",
          "Résiliation pour faute du titulaire",
          p("En cas de manquement du titulaire à l'une de ses obligations contractuelles, le pouvoir adjudicateur peut prononcer la résiliation du marché aux torts du titulaire, après mise en demeure restée sans effet dans le délai fixé par celle-ci."),
          p("La mise en demeure précise les manquements constatés, les obligations contractuelles concernées et le délai imparti pour procéder à leur régularisation."),
          p("La résiliation peut notamment être prononcée dans les cas suivants :"),
          puces([
            "Inexécution totale ou partielle des prestations contractuelles ;",
            "Retards répétés ou retard compromettant la réalisation du projet ;",
            "Remise de prototypes ou de fournitures substantiellement non conformes aux exigences du CCTP ;",
            "Défauts répétés de fabrication ou de qualité ;",
            "Manquement aux obligations de confidentialité, de protection des informations ou de sécurité ;",
            "Sous-traitance réalisée en méconnaissance des dispositions contractuelles ou réglementaires ;",
            "Atteinte aux droits de propriété intellectuelle de l'acheteur ou de tiers ;",
            "Déclaration inexacte ou manœuvre ayant affecté la conclusion ou l'exécution du marché.",
          ]),
          p("En cas de manquement particulièrement grave, notamment en matière de sécurité ou de confidentialité, le pouvoir adjudicateur peut engager une procédure de résiliation sans attendre l'expiration d'un délai de régularisation lorsque les circonstances le justifient et que la réglementation le permet."),
        ),
        sous(
          "17.2",
          "Résiliation pour motif d'intérêt général",
          p("Le pouvoir adjudicateur peut résilier le marché, à tout moment, pour un motif d'intérêt général, par notification écrite au titulaire."),
          p("Dans ce cas, le titulaire a droit au règlement des prestations effectivement réalisées et admises à la date d'effet de la résiliation."),
          p("Il peut également prétendre, le cas échéant, à l'indemnisation du préjudice direct, certain et justifié résultant de cette résiliation, dans les conditions prévues par les dispositions légales et réglementaires applicables."),
          p("Les modalités de liquidation des sommes dues sont instruites par le Service gestionnaire."),
        ),
        sous(
          "17.3",
          "Conséquences de la résiliation",
          p("À la date d'effet de la résiliation, le titulaire cesse l'exécution des prestations concernées, sauf instruction écrite contraire du pouvoir adjudicateur."),
          p("Il remet à l'Administration, dans les délais fixés par celle-ci :"),
          puces([
            "Les équipements fabriqués ou en cours de fabrication ;",
            "Les prototypes réalisés ;",
            "Les dessins, patrons, gabarits et gradations ;",
            "Les documents techniques et dossiers de fabrication ;",
            "Les éléments réalisés ou payés dans le cadre du marché ;",
            "Les autres documents nécessaires à la poursuite ou à la reprise des prestations.",
          ]),
          p("Cette remise intervient dans le respect des droits de propriété intellectuelle définis à l'article 14."),
          p("Un décompte de résiliation est établi afin de déterminer les sommes dues au titulaire ou, le cas échéant, les sommes restant dues à l'Administration."),
          p("La résiliation ne porte pas atteinte aux obligations de confidentialité, de protection des informations et aux droits de propriété intellectuelle acquis par l'Administration en application des stipulations contractuelles."),
        ),
      ],
    },
    {
      titre: "RÈGLEMENT DES DIFFÉRENDS ET CONTENTIEUX",
      blocs: [
        p("Le présent marché est soumis au droit français."),
        p("Tout différend relatif à l'interprétation, à l'exécution ou à la résiliation du présent marché fait, préalablement à toute action contentieuse, l'objet d'une tentative de règlement amiable."),
        p("Le titulaire adresse à l’Administration une réclamation écrite, motivée et accompagnée de l'ensemble des éléments justificatifs nécessaires. Cette réclamation précise les faits à son origine, les stipulations contractuelles concernées et les prétentions du titulaire, notamment financières le cas échéant."),
        p(`${Representant} instruit la réclamation en coordination avec le Service Gestionnaire.`),
        p(`Une réponse est apportée au titulaire dans un délai de ${dureeEnLettres(String(cfg.parDefaut.reponseReclamationJours), "jours")} à compter de la réception d'une réclamation complète. L'absence de réponse dans ce délai ne vaut pas acceptation de la réclamation.`),
        p(`À défaut de règlement amiable, le litige est porté devant le tribunal administratif territorialement compétent au regard du lieu d’exécution du marché, soit le ${cfg.tribunal}.`),
      ],
      sousArticles: [],
    },
    {
      titre: "PROTECTION DES DONNÉES À CARACTÈRE PERSONNEL",
      blocs: [
        p("Lorsque l'exécution du marché implique un traitement de données à caractère personnel, le titulaire respecte les dispositions légales et réglementaires applicables à la protection des données à caractère personnel."),
        p("Le titulaire met en œuvre les mesures techniques et organisationnelles nécessaires pour garantir la sécurité, la confidentialité et l'intégrité des données auxquelles il peut avoir accès dans le cadre de l'exécution du marché."),
        p("Le titulaire ne traite les données à caractère personnel que pour les besoins de l'exécution des prestations prévues au marché et conformément aux instructions de l'Administration."),
        p("Le titulaire limite l'accès aux données aux seules personnes autorisées et ayant besoin d'en connaître."),
        p("Toute violation de données à caractère personnel ou tout incident susceptible d'affecter la confidentialité, l'intégrité ou la disponibilité des données est signalé sans délai à l'Administration."),
        p("À l'issue du marché, les données et éléments mis à disposition du titulaire sont restitués ou supprimés selon les instructions de l'Administration et conformément aux dispositions applicables."),
        p("Le titulaire s'interdit tout transfert de données à caractère personnel hors de l'Union européenne sans autorisation écrite préalable de l'Administration."),
      ],
      sousArticles: [],
    },
    {
      titre: "HABILITATION ET ACCÈS AUX LOCAUX",
      blocs: [
        p(`L'accès aux locaux et emprises de ${adm.locaux} par les personnels du titulaire et de ses éventuels sous-traitants est soumis aux règles de sécurité et de sûreté applicables au site concerné.`),
        p("L'Administration peut subordonner l'accès aux locaux à la réalisation des contrôles et formalités prévus par la réglementation et les règles internes applicables."),
        p("Le titulaire veille au respect, par ses personnels et ses sous-traitants autorisés, des règles de sécurité, de confidentialité et de sûreté qui leur sont communiquées."),
        p("Les accès aux environnements informatiques de l'Administration sont soumis aux modalités d'autorisation et de sécurité définies par celle-ci."),
        p("Toute connexion distante aux environnements de l'Administration doit être préalablement autorisée et réalisée selon les modalités de sécurité imposées par l'Administration."),
        p("L'Administration peut retirer à tout moment l'autorisation d'accès d'un intervenant lorsque les nécessités de sécurité le justifient, sans que le titulaire puisse prétendre à indemnisation."),
      ],
      sousArticles: [],
    },
    {
      titre: "NANTISSEMENT ET CESSION DE CRÉANCES",
      blocs: [
        p("Le présent marché peut être nanti ou faire l’objet d’une cession de créances dans les conditions prévues par le code de la commande publique."),
        p("Il est délivré au titulaire, sur sa demande et sans frais, soit un exemplaire unique, soit un certificat de cessibilité du marché."),
        p("La personne chargée de fournir au bénéficiaire d’un nantissement ou d’une cession de créances les renseignements prévus par la réglementation est le représentant du pouvoir adjudicateur désigné à l’article 1 du présent CCAP."),
        p("Les coordonnées de contact sont les suivantes :"),
        ...(lignes(r.nantissementContact).length > 0
          ? lignes(r.nantissementContact).map((l): BlocCCAP => ({ type: "p", retrait: true, segments: S(l) }))
          : [{ type: "p", retrait: true, segments: [{ t: A_COMPLETER, manquant: true }] } as BlocCCAP]),
        { type: "p", retrait: true, segments: S("Courriel : ", v(r.nantissementCourriel)) },
      ],
      sousArticles: [],
    },
    {
      titre: "DISPOSITIONS COMPLÉMENTAIRES",
      blocs: [
        p("Il est convenu de se référer à l’application du Code de la commande publique pour toutes dispositions légales obligatoires omises dans le présent CCAP."),
        p("Le cas échéant, toutes modifications non substantielles et ne bouleversant pas l’économie du marché pourront faire l’objet d’un avenant."),
      ],
      sousArticles: [],
    },
    {
      titre: "NON-APPLICATION DU CCAG-FCS ET DISPOSITIONS CONTRACTUELLES",
      blocs: [],
      sousArticles: [
        sous(
          "23.1",
          "Non-application du CCAG-FCS",
          p("Le présent marché est régi par les stipulations du présent Cahier des clauses administratives particulières (CCAP), du Cahier des clauses techniques particulières (CCTP), ainsi que de leurs éventuelles annexes et pièces contractuelles expressément désignées."),
          p("Le Cahier des clauses administratives générales applicables aux marchés publics de fournitures courantes et de services (CCAG-FCS), approuvé par l'arrêté du 30 mars 2021, n'est pas applicable au présent marché et n'est pas incorporé aux pièces contractuelles."),
          p("Les droits et obligations des parties sont donc définis par les pièces contractuelles du marché et par les dispositions légales et réglementaires applicables."),
        ),
        sous(
          "23.2",
          "Ordre de priorité des pièces contractuelles",
          p("En cas de contradiction ou de divergence entre les stipulations des différentes pièces constitutives du marché, leur ordre de priorité est celui défini à l'article 4.2 du présent CCAP."),
          p("Les stipulations du CCAP prévalent sur celles du CCTP pour les dispositions administratives et financières."),
          p("Les exigences techniques du CCTP définissent les caractéristiques, performances et conditions de conformité des équipements attendus."),
        ),
        sous(
          "23.3",
          "Régime contractuel",
          p("Les droits et obligations des parties, notamment en matière de délais d'exécution, de pénalités, de vérification et d'admission des fournitures, de garantie, de responsabilité, de résiliation et de règlement des différends, sont définis par les stipulations du présent CCAP et du CCTP."),
          p("Aucune disposition du CCAG-FCS ne peut être invoquée au titre du présent marché, sauf incorporation expresse par voie d'avenant signé par les parties."),
        ),
      ],
    },
    {
      titre: "ENGAGEMENT DU CANDIDAT ET SIGNATURES",
      blocs: [],
      sousArticles: [
        sous(
          "24.1",
          "Engagement du Titulaire",
          p("Le titulaire reconnaît avoir pris connaissance de l'ensemble des pièces constitutives du marché, notamment du présent CCAP, du CCTP et de leurs annexes."),
          p("Il déclare disposer des compétences, moyens humains, techniques et matériels nécessaires à la réalisation des prestations."),
          p("Il s'engage à exécuter l'ensemble des prestations conformément aux exigences contractuelles, aux délais prévus et aux obligations qui lui incombent."),
          p("Le titulaire accepte sans réserve les stipulations du présent marché."),
          p("Le paiement sera effectué par virement au compte bancaire ouvert au nom du titulaire dont les coordonnées (RIB) sont jointes en annexe."),
          { type: "p", italique: true, segments: S("Avance :") },
          p("Le titulaire renonce au bénéfice de l’avance (cocher la case correspondante)"),
          { type: "cases", valeur: r.avance },
          { type: "p", italique: true, segments: S("Reconduction du marché :") },
          p("Le marché est reconductible (cocher la case correspondante)"),
          { type: "cases", valeur: r.reconduction },
          p("Lieu et date de la signature : ", t(r.lieuDateTitulaire)),
          p(v(signataire)),
          p(v(r.titulaireFonction), ", ", segTitulaire, " :"),
          p("Signature électronique ou manuscrite avec cachet :"),
        ),
        sous(
          "24.2",
          "Décision du Pouvoir Adjudicateur",
          p("Le présent document est accepté et déclaré valide par le Pouvoir Adjudicateur. Il constitue le marché public liant les parties."),
          p("Lieu et date de la signature : ", v(r.lieuDateRPA)),
          p("Signature électronique ou manuscrite avec cachet :"),
        ),
      ],
    },
  ];

  const annexes = [
    {
      intitule: "Annexe 1",
      libelle: S("Devis de ", segTitulaire, " n° ", v(r.devisNumero, POINTS_COURTS), " du ", devisDate ? dateCourte(devisDate) : { t: POINTS_COURTS, manquant: true }),
    },
    { intitule: "Annexe 2", libelle: S("Coordonnées bancaires du titulaire") },
    ...r.annexesSupplementaires
      .filter((a) => t(a.a) || t(a.b))
      .map((a, i) => ({ intitule: t(a.a) || `Annexe ${i + 3}`, libelle: S(t(a.b)) })),
  ];

  return {
    numeroMarche: t(r.numeroMarche) || auto.numeroMarche,
    titreProjet: t(r.titreProjet) || auto.titreProjet,
    procedurePassation: t(r.procedurePassation) || cfg.procedurePassation,
    annexes,
    articles: articles.map((a, i) => ({ ...a, numero: i + 1, id: `art-${i + 1}` })),
  };
}

/** Texte brut d'une suite de segments (repli texte, recherche, tests). */
export function texteSegments(segments: SegmentCCAP[]): string {
  return segments.map((s) => s.t).join("");
}
