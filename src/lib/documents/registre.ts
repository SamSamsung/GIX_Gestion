import {
  StatutBrancheAdmin,
  StatutBrancheEssais,
  LIBELLE_STATUT_ADMIN,
  TypeDocumentGenere,
  type DossierParcours,
} from "@/domain";
import { formaterDate } from "@/lib/utils";

export type StatutEntreeRegistre = "A_FAIRE" | "EN_COURS" | "TERMINE" | "NON_REQUIS";
export type FormatRegistre = "pdf" | "odt" | "ods";
export type OngletRegistre = "/parcours" | "/marche" | "/essais";

export interface EntreeRegistre {
  cle: TypeDocumentGenere | "ACTE_ENGAGEMENT";
  /** Branche du parcours (tronc commun, administratif, essais, synthèse). */
  branche: "Besoin" | "Administratif" | "Essais" | "Synthèse";
  titre: string;
  sigle: string;
  statut: StatutEntreeRegistre;
  detail: string;
  /** Formats téléchargeables (vide : rien à télécharger pour l'instant). */
  formats: FormatRegistre[];
  onglet: OngletRegistre;
}

const ORDRE_ADMIN: StatutBrancheAdmin[] = [
  StatutBrancheAdmin.NON_DEMARREE,
  StatutBrancheAdmin.CCTP_BROUILLON,
  StatutBrancheAdmin.CCTP_SOUMIS_SA,
  StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES,
  StatutBrancheAdmin.CCTP_VALIDE,
  StatutBrancheAdmin.CCAP_REDIGE,
  StatutBrancheAdmin.MARCHE_DEPOSE,
  StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE,
];
const rangAdmin = (s: StatutBrancheAdmin) => ORDRE_ADMIN.indexOf(s);
const date = (d: string | null | undefined) => (d ? formaterDate(d) : "");

/**
 * Registre chronologique des documents officiels d'un projet, dans l'ordre du parcours :
 * STB → CDC → CCTP → CCAP → Acte d'engagement → PE → FE → Rapport d'essai → FDP.
 */
export function construireRegistreDocuments(
  parcours: DossierParcours,
  options: { completionFiche: number; peutTelechargerFiche: boolean },
): EntreeRegistre[] {
  const { stb, cdc, cctp, ccap, marche, programmeEssai: pe, rapportEssai } = parcours;
  const admin = rangAdmin(parcours.statutAdmin);
  const essais = parcours.statutEssais;
  const peRempli = pe.criteres.length > 0 || !!pe.redigeLe;

  const entrees: EntreeRegistre[] = [];

  entrees.push({
    cle: TypeDocumentGenere.STB,
    branche: "Besoin",
    sigle: "STB",
    titre: "Spécification technique du besoin",
    ...(stb.soumis
      ? { statut: "TERMINE" as const, detail: stb.soumisLe ? `Déposée le ${date(stb.soumisLe)}` : "Déposée" }
      : stb.casUsage.trim()
        ? { statut: "EN_COURS" as const, detail: "Brouillon en cours de rédaction" }
        : { statut: "A_FAIRE" as const, detail: "Besoin à décrire par le porteur" }),
    formats: stb.soumis || stb.casUsage.trim() ? ["pdf", "ods"] : [],
    onglet: "/parcours",
  });

  entrees.push({
    cle: TypeDocumentGenere.CDC,
    branche: "Besoin",
    sigle: "CDC",
    titre: "Cahier des charges",
    ...(cdc.statut === "NON_REQUIS"
      ? { statut: "NON_REQUIS" as const, detail: "Non nécessaire pour ce projet" }
      : cdc.statut === "FINALISE"
        ? { statut: "TERMINE" as const, detail: "Finalisé par la cellule" }
        : cdc.statut === "EN_COURS"
          ? { statut: "EN_COURS" as const, detail: "En cours de rédaction" }
          : { statut: "A_FAIRE" as const, detail: "Facultatif — à décider par la cellule" }),
    formats: cdc.statut === "EN_COURS" || cdc.statut === "FINALISE" ? ["pdf", "odt"] : [],
    onglet: "/parcours",
  });

  entrees.push({
    cle: TypeDocumentGenere.CCTP,
    branche: "Administratif",
    sigle: "CCTP",
    titre: "Cahier des clauses techniques particulières",
    ...(admin >= rangAdmin(StatutBrancheAdmin.CCTP_VALIDE)
      ? { statut: "TERMINE" as const, detail: `Validé par la SA (version ${Math.max(1, cctp.version)})` }
      : admin > 0
        ? { statut: "EN_COURS" as const, detail: LIBELLE_STATUT_ADMIN[parcours.statutAdmin] }
        : { statut: "A_FAIRE" as const, detail: "À rédiger par la cellule" }),
    formats: admin > 0 || cctp.objet.trim() ? ["pdf", "odt"] : [],
    onglet: "/marche",
  });

  const ccapRempli = ccap.clausesAdministratives.trim() !== "" || Boolean(ccap.redaction);
  entrees.push({
    cle: TypeDocumentGenere.CCAP,
    branche: "Administratif",
    sigle: "CCAP",
    titre: "Cahier des clauses administratives particulières",
    ...(admin >= rangAdmin(StatutBrancheAdmin.CCAP_REDIGE)
      ? { statut: "TERMINE" as const, detail: ccap.redigeLe ? `Rédigé le ${date(ccap.redigeLe)}` : "Rédigé par la SA" }
      : ccapRempli
        ? { statut: "EN_COURS" as const, detail: "En cours de rédaction par la SA" }
        : { statut: "A_FAIRE" as const, detail: "Rédigé par la SA après validation du CCTP" }),
    formats: ccapRempli ? ["pdf", "odt"] : [],
    onglet: "/marche",
  });

  entrees.push({
    cle: "ACTE_ENGAGEMENT",
    branche: "Administratif",
    sigle: "AE",
    titre: "Acte d'engagement (CCAP signé)",
    ...(marche.acteEngagementSigne
      ? {
          statut: "TERMINE" as const,
          detail: [
            marche.dateSignatureActe ? `Signé le ${date(marche.dateSignatureActe)}` : "Signé",
            marche.ccapSigneNomFichier,
          ]
            .filter(Boolean)
            .join(" · "),
        }
      : marche.depotValide
        ? {
            statut: "EN_COURS" as const,
            detail: `Marché déposé${marche.referenceMarche ? ` (${marche.referenceMarche})` : ""}, signature attendue`,
          }
        : { statut: "A_FAIRE" as const, detail: "Point de non-retour : déposé par la SA une fois signé" }),
    formats: [],
    onglet: "/marche",
  });

  entrees.push({
    cle: TypeDocumentGenere.PROGRAMME_ESSAI,
    branche: "Essais",
    sigle: "PE",
    titre: "Programme d'évaluation",
    ...(essais !== StatutBrancheEssais.NON_DEMARREE
      ? { statut: "TERMINE" as const, detail: `${pe.criteres.length} critère(s) d'évaluation` }
      : peRempli
        ? { statut: "EN_COURS" as const, detail: "En cours de rédaction" }
        : { statut: "A_FAIRE" as const, detail: "À rédiger par la cellule" }),
    formats: peRempli ? ["pdf", "odt"] : [],
    onglet: "/essais",
  });

  entrees.push({
    cle: TypeDocumentGenere.FICHE_EVALUATION,
    branche: "Essais",
    sigle: "FE",
    titre: "Fiche d'évaluation",
    ...(essais === StatutBrancheEssais.RAPPORT_FINALISE
      ? { statut: "TERMINE" as const, detail: "Évaluations clôturées" }
      : essais === StatutBrancheEssais.ESSAIS_EN_COURS
        ? { statut: "EN_COURS" as const, detail: "Notes cellule et opérateurs en cours" }
        : { statut: "A_FAIRE" as const, detail: "Remplie à partir des critères du PE" }),
    formats: pe.criteres.length > 0 ? ["pdf", "ods"] : [],
    onglet: "/essais",
  });

  entrees.push({
    cle: TypeDocumentGenere.RAPPORT_ESSAI,
    branche: "Essais",
    sigle: "RE",
    titre: "Rapport d'essai",
    ...(rapportEssai.finalise
      ? {
          statut: "TERMINE" as const,
          detail: rapportEssai.finaliseLe ? `Finalisé le ${date(rapportEssai.finaliseLe)}` : "Finalisé",
        }
      : essais === StatutBrancheEssais.ESSAIS_EN_COURS
        ? { statut: "EN_COURS" as const, detail: "Rédigé à l'issue des essais" }
        : { statut: "A_FAIRE" as const, detail: "Rédigé à l'issue des essais" }),
    formats: rapportEssai.finalise ? ["pdf", "odt"] : [],
    onglet: "/essais",
  });

  const c = options.completionFiche;
  entrees.push({
    cle: TypeDocumentGenere.FICHE_DESCRIPTIVE,
    branche: "Synthèse",
    sigle: "FDP",
    titre: "Fiche descriptive produit",
    statut: c >= 100 ? "TERMINE" : c > 0 ? "EN_COURS" : "A_FAIRE",
    detail: `Complétée automatiquement au fil du projet (${c} %)`,
    formats: options.peutTelechargerFiche ? ["pdf", "odt"] : [],
    onglet: "/parcours",
  });

  return entrees;
}
