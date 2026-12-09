"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AvisRapportEssai, StatutTestObjectif, type CategorieEvaluation } from "@/domain";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { exigerSession } from "@/server/access/session";
import { AccesRefuseError } from "@/server/access/session";
import { RegleMetierError } from "@/server/services/erreurs";
import { executer, type EtatAction } from "@/server/services/executer-action";
import {
  cloturerCampagneTestsSubjectifs,
  deposerCCAPSigneParSA,
  enregistrerCCAPParSA,
  enregistrerCCTP,
  enregistrerCDC,
  enregistrerEvaluationCellule,
  enregistrerFicheDescriptive,
  enregistrerProgrammeEssai,
  enregistrerRapportEssai,
  enregistrerSTB,
  mettreAJourTestObjectif,
  ouvrirCampagneTestsSubjectifs,
  relireCCTPParSA,
  soumettreNouveauBesoinSTB,
  soumettreReponseTestSubjectif,
  validerDepotMarcheParSA,
} from "@/server/services/parcours";

const rafraichirTout = (projetId?: string) => {
  revalidatePath("/projets");
  revalidatePath("/porteur");
  revalidatePath("/administratif");
  revalidatePath("/essais");
  revalidatePath("/macro");
  revalidatePath("/notifications");
  if (projetId) {
    revalidatePath(`/projets/${projetId}`, "layout");
    revalidatePath(`/projets/${projetId}/parcours`);
    revalidatePath(`/projets/${projetId}/marche`);
    revalidatePath(`/projets/${projetId}/essais`);
    revalidatePath(`/essais/${projetId}`);
  }
};

const schemaChampsSTB = {
  dateEmission: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  delai: z.string().trim().min(1).max(80).default(CONFIG_ORGANISATION.stb.delaiParDefaut),
  priorite: z.string().trim().min(1).max(40).default(CONFIG_ORGANISATION.stb.prioriteParDefaut),
  budget: z.string().trim().max(120).default(""),
  division: z.string().trim().min(2, "Indiquez la division concernée.").max(120),
  specialite: z.string().trim().max(120).default(""),
  poc: z.string().trim().max(120).default(""),
  casUsage: z.string().trim().min(5, "Décrivez le cas d'usage (au moins 5 caractères).").max(6000),
  contraintes: z.string().trim().max(4000).default(""),
  developpementP1: z.string().trim().max(4000).default(""),
  developpementP2: z.string().trim().max(4000).default(""),
  developpementP3: z.string().trim().max(4000).default(""),
  divers: z.string().trim().max(4000).default(""),
};

const schemaNouveauSTB = z.object({
  nom: z.string().trim().min(3, "Donnez un nom au projet (au moins 3 caractères).").max(200),
  celluleId: z.string().min(1, "Choisissez une cellule."),
  programmeId: z.string().nullable().optional(),
  modeleId: z.string().nullable().optional(),
  suiveurId: z.string().nullable().optional(),
  ...schemaChampsSTB,
});

export async function actionSoumettreBesoinSTB(input: z.input<typeof schemaNouveauSTB>): Promise<
  { statut: "succes"; message: string; projetId: string } | { statut: "erreur"; message: string }
> {
  const s = await exigerSession();
  const lu = schemaNouveauSTB.safeParse(input);
  if (!lu.success) {
    return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Formulaire STB invalide." };
  }
  try {
    const res = await soumettreNouveauBesoinSTB(s, {
      ...lu.data,
      dateEmission: lu.data.dateEmission ?? null,
    });
    rafraichirTout(res.projetId);
    return { statut: "succes", message: "Projet créé et STB transmise à la cellule.", projetId: res.projetId };
  } catch (e) {
    if (e instanceof AccesRefuseError || e instanceof RegleMetierError) {
      return { statut: "erreur", message: e.message };
    }
    throw e;
  }
}

const schemaEditSTB = z.object({
  ...schemaChampsSTB,
  dateEmission: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

export async function actionEnregistrerSTB(projetId: string, input: z.input<typeof schemaEditSTB>): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaEditSTB.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Données STB invalides." };
  const res = await executer(async () => {
    await enregistrerSTB(s, projetId, lu.data);
    return "STB enregistrée et mise à jour.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaModification = z.object({
  id: z.string().trim().max(80),
  indiceDate: z.string().trim().max(120),
  descriptif: z.string().trim().max(500),
  partiesConcernees: z.string().trim().max(240),
});

const schemaSigle = z.object({
  id: z.string().trim().max(80),
  sigle: z.string().trim().max(120),
  signification: z.string().trim().max(500),
});

const schemaRubrique = z.object({
  id: z.string().trim().max(80),
  titre: z.string().trim().max(240),
  exigences: z
    .array(
      z.object({
        id: z.string().trim().max(80),
        priorite: z.enum(["P", "S"]),
        description: z.string().trim().max(4000),
      }),
    )
    .max(100),
});

const schemaPhase = z.object({
  id: z.string().trim().max(80),
  titre: z.string().trim().max(120),
  description: z.string().trim().max(2000),
});

const schemaSignataire = z.object({
  id: z.string().trim().max(80),
  lieuDate: z.string().trim().max(160),
  titre: z.string().trim().max(160),
  nom: z.string().trim().max(160),
  fonction: z.string().trim().max(400),
});

const schemaImageDataUrl = z
  .string()
  .max(2_500_000)
  .nullable()
  .optional()
  .transform((v) => v || null);

const schemaNomImage = z
  .string()
  .trim()
  .max(200)
  .nullable()
  .optional()
  .transform((v) => v || null);

const schemaCDC = z.object({
  statut: z.enum(["EN_COURS", "FINALISE", "NON_REQUIS"]),
  objet: z.string().trim().max(6000),
  justificationBesoin: z.string().trim().max(6000),
  anneeNotificationMarche: z.string().trim().max(40),
  modifications: z.array(schemaModification).max(30),
  documentsReference: z.string().trim().max(6000),
  sigles: z.array(schemaSigle).max(50),
  contexteBesoin: z.string().trim().max(6000),
  correspondants: z.string().trim().max(4000),
  rubriquesExigences: z.array(schemaRubrique).max(40),
  annexeSchemaDescription: z.string().trim().max(4000),
  annexeSchemaImageDataUrl: schemaImageDataUrl,
  annexeSchemaImageNom: schemaNomImage,
  annexePlanningPhases: z.array(schemaPhase).max(30),
  signataires: z.array(schemaSignataire).max(6).default([]),
});

export async function actionEnregistrerCDC(projetId: string, input: z.input<typeof schemaCDC>): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaCDC.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Données CDC invalides." };
  const res = await executer(async () => {
    await enregistrerCDC(s, projetId, lu.data);
    return lu.data.statut === "NON_REQUIS"
      ? "Cahier des charges marqué comme non requis."
      : "Cahier des charges enregistré.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaClause = z.object({
  id: z.string().trim().max(80),
  texte: z.string().trim().max(4000),
  points: z.string().trim().max(6000),
});

const schemaCCTP = z.object({
  objet: z.string().trim().max(6000),
  justificationBesoin: z.string().trim().max(6000),
  anneeNotificationMarche: z.string().trim().max(40),
  modifications: z.array(schemaModification).max(30),
  documentsReference: z.string().trim().max(6000),
  termes: z
    .array(
      z.object({
        id: z.string().trim().max(80),
        terme: z.string().trim().max(200),
        definition: z.string().trim().max(1000),
      }),
    )
    .max(80),
  sigles: z.array(schemaSigle).max(80),
  contexteBesoin: z.string().trim().max(10000),
  pouvoirAdjudicateurNom: z.string().trim().max(240),
  pouvoirAdjudicateurAdresse: z.string().trim().max(600),
  titulaireSociete: z.string().trim().max(240),
  titulaireAdresse: z.string().trim().max(600),
  correspondantAcheteur: z.string().trim().max(400),
  correspondantTitulaire: z.string().trim().max(400),
  rubriquesExigences: z.array(schemaRubrique).max(40),
  postes: z
    .array(
      z.object({
        id: z.string().trim().max(80),
        titre: z.string().trim().max(160),
        echeances: z
          .array(
            z.object({
              id: z.string().trim().max(80),
              echeance: z.string().trim().max(120),
              activite: z.string().trim().max(2000),
            }),
          )
          .max(40),
      }),
    )
    .max(20),
  clauseFournitureBase: z.string().trim().max(2000),
  fournitures: z
    .array(
      z.object({
        id: z.string().trim().max(80),
        intitule: z.string().trim().max(240),
        description: z.string().trim().max(2000),
      }),
    )
    .max(60)
    .default([]),
  sdmaq: z.array(schemaClause).max(40),
  livraisonReceveur: z.string().trim().max(240),
  livraisonAdresse: z.string().trim().max(400),
  livraisonVille: z.string().trim().max(160),
  bordereauLivraison: schemaClause,
  criteresAcceptation: schemaClause,
  operationsVerification: schemaClause,
  decisionsVerification: z.string().trim().max(2000),
  garantie: z.string().trim().max(2000),
  annexeSchemaDescription: z.string().trim().max(4000),
  annexeSchemaImageDataUrl: schemaImageDataUrl,
  annexeSchemaImageNom: schemaNomImage,
  annexePlanningPhases: z.array(schemaPhase).max(30),
  signataires: z.array(schemaSignataire).max(6).default([]),
  commentaireSoumission: z.string().trim().max(1000).optional(),
});

export async function actionEnregistrerCCTP(
  projetId: string,
  input: z.input<typeof schemaCCTP>,
  soumettreASa: boolean,
): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaCCTP.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Données CCTP invalides." };
  const res = await executer(async () => {
    await enregistrerCCTP(s, projetId, lu.data, soumettreASa);
    return soumettreASa
      ? "CCTP soumis à la Section Administration pour relecture."
      : "Brouillon du CCTP enregistré.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaNoteFdp = z.object({
  note: z.number().min(0).max(5).nullable(),
  commentaire: z.string().trim().max(300),
});

const texteFdp = (max: number) => z.string().trim().max(max).default("");

const schemaFicheDescriptive = z.object({
  photoDataUrl: schemaImageDataUrl,
  photoNom: schemaNomImage,
  nomMateriel: texteFdp(200),
  reference: texteFdp(120),
  version: texteFdp(80),
  categorie: texteFdp(200),
  statut: z.enum(["", "VALIDE", "SOUS_CONDITIONS", "NON_RECOMMANDE", "EN_EVALUATION"]).default(""),
  fabricantNom: texteFdp(200),
  fabricantPays: texteFdp(120),
  fabricantSite: texteFdp(240),
  fabricantGarantie: texteFdp(300),
  fabricantSupport: texteFdp(240),
  contactDistributeur: texteFdp(200),
  contactSite: texteFdp(240),
  contactNom: texteFdp(160),
  contactFonction: texteFdp(160),
  contactTelephone: texteFdp(60),
  contactEmail: texteFdp(160),
  domaines: texteFdp(1000),
  presentation: texteFdp(2000),
  caracteristiques: texteFdp(4000),
  ergonomie: schemaNoteFdp,
  robustesse: schemaNoteFdp,
  performances: schemaNoteFdp,
  prix: texteFdp(80),
  prixCommentaire: texteFdp(300),
  pointsForts: texteFdp(3000),
  limites: texteFdp(3000),
  conditionsEmploi: texteFdp(3000),
  retourOperateurs: texteFdp(2000),
  avisCellule: texteFdp(2000),
  noticeUtilisateur: texteFdp(200),
  autresDocuments: texteFdp(1000),
});

export async function actionEnregistrerFicheDescriptive(
  projetId: string,
  input: z.input<typeof schemaFicheDescriptive>,
): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaFicheDescriptive.safeParse(input);
  if (!lu.success) {
    return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Données de la fiche produit invalides." };
  }
  const res = await executer(async () => {
    await enregistrerFicheDescriptive(s, projetId, lu.data);
    return "Fiche descriptive produit mise à jour.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

export async function actionRelireCCTP(
  projetId: string,
  decision: "MODIFICATIONS_DEMANDEES" | "VALIDE",
  commentaire: string,
): Promise<EtatAction> {
  const s = await exigerSession();
  const res = await executer(async () => {
    await relireCCTPParSA(s, projetId, decision, commentaire);
    return decision === "VALIDE"
      ? "CCTP validé. Vous pouvez maintenant rédiger le CCAP."
      : "Demande de modifications envoyée à la cellule.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const texteCcap = (max = 400) => z.string().max(max).default("");
const ligneLibreCcap = z.object({ id: z.string().max(60), a: z.string().max(600), b: z.string().max(600) });
const choixCcap = z.enum(["oui", "non"]).nullable().default(null);
const schemaRedactionCcap = z.object({
  titreProjet: texteCcap(),
  procedurePassation: texteCcap(1000),
  numeroMarche: texteCcap(120),
  titulaireSociete: texteCcap(),
  devisNumero: texteCcap(120),
  devisDate: texteCcap(60),
  annexesSupplementaires: z.array(ligneLibreCcap).max(20).default([]),
  siret: texteCcap(60),
  codeServiceChorus: texteCcap(60),
  numeroEngagement: texteCcap(60),
  emailFactures: texteCcap(200),
  documentsReference: texteCcap(2000),
  ndaNumero: texteCcap(60),
  ndaDate: texteCcap(60),
  definitions: z.array(ligneLibreCcap).max(60).default([]),
  designationFournitures: texteCcap(),
  designationProjet: texteCcap(),
  beneficiaire: texteCcap(),
  montantHT: texteCcap(40),
  montantTTC: texteCcap(40),
  dureeMois: texteCcap(10),
  jalons: z
    .array(
      z.object({
        id: z.string().max(64),
        delai: texteCcap(20),
        unite: z.enum(["jours", "semaines", "mois"]),
        intitule: texteCcap(1000),
      }),
    )
    .max(60),
  echeancier: z
    .array(z.object({ id: z.string().max(60), libelle: z.string().max(300), montantHT: z.string().max(40) }))
    .max(30)
    .default([]),
  delaiPaiementJours: texteCcap(10),
  livraisonDestinataire: texteCcap(),
  livraisonAdresse: texteCcap(1000),
  documentsTechniquesProjet: texteCcap(600),
  garantieMois: texteCcap(10),
  delaiPriseEnChargeJours: texteCcap(10),
  delaiReparationJours: texteCcap(10),
  penaliteTauxJour: texteCcap(10),
  penalitePlafond: texteCcap(10),
  delaiObservationsJours: texteCcap(10),
  tableauLibre: z.array(ligneLibreCcap).max(60).default([]),
  nantissementContact: texteCcap(1000),
  nantissementCourriel: texteCcap(200),
  avance: choixCcap,
  reconduction: choixCcap,
  titulaireSignataire: texteCcap(),
  titulaireFonction: texteCcap(),
  lieuDateTitulaire: texteCcap(),
  lieuDateRPA: texteCcap(),
  listes: z
    .partialRecord(z.enum(["prestations", "resultats", "cessionDroits", "documentsTechniques", "defautsCouverts"]), z.string().max(6000))
    .default({}),
});

const schemaCCAP = z.object({
  clausesAdministratives: z.string().trim().max(6000).default(""),
  penalitesRetard: z.string().trim().max(2000).default(""),
  modalitesPaiement: z.string().trim().max(2000).default(""),
  garantiesAssurances: z.string().trim().max(2000).default(""),
  redaction: schemaRedactionCcap.optional(),
});

export async function actionEnregistrerCCAP(projetId: string, input: z.input<typeof schemaCCAP>): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaCCAP.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Données CCAP invalides." };
  const res = await executer(async () => {
    await enregistrerCCAPParSA(s, projetId, lu.data);
    return "CCAP enregistré. Passez à l'étape Dépôt du marché.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaDepotMarche = z.object({
  referenceMarche: z.string().trim().min(2, "Indiquez la référence du marché.").max(120),
  dateDepot: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date de dépôt invalide."),
});

export async function actionValiderDepotMarche(projetId: string, input: z.input<typeof schemaDepotMarche>): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaDepotMarche.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Données marché invalides." };
  const res = await executer(async () => {
    await validerDepotMarcheParSA(s, projetId, lu.data);
    return "Dépôt du marché validé. Déposez le CCAP signé dès qu'il est retourné.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaActeSigne = z.object({
  ccapSigneNomFichier: z.string().trim().min(3, "Indiquez le nom du fichier du CCAP signé.").max(250),
  dateSignatureActe: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date de signature invalide."),
  montantEngageEuros: z.number().nonnegative().nullable(),
  commentaireActe: z.string().trim().max(2000).default(""),
});

export async function actionDeposerCCAPSigne(projetId: string, input: z.input<typeof schemaActeSigne>): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaActeSigne.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Données acte d'engagement invalides." };
  const res = await executer(async () => {
    await deposerCCAPSigneParSA(s, projetId, {
      ccapSigneNomFichier: lu.data.ccapSigneNomFichier,
      dateSignatureActe: lu.data.dateSignatureActe,
      montantEngageCentimes:
        lu.data.montantEngageEuros !== null ? Math.round(lu.data.montantEngageEuros * 100) : null,
      commentaireActe: lu.data.commentaireActe,
    });
    return "Acte d'engagement enregistré : la cellule a été notifiée (point de non-retour financier atteint).";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaCategorieEval = z.enum(["INSTALLATION", "ERGONOMIE", "PERFORMANCE", "ROBUSTESSE"]);

const schemaProgrammeEssai = z
  .object({
    auteur: z.string().trim().max(160).optional(),
    numeroDocument: z.string().trim().max(120).optional(),
    titreEvaluation: z.string().trim().max(300).optional(),
    nomProduit: z.string().trim().max(200).optional(),
    fabricant: z.string().trim().max(200).optional(),
    referencesProduit: z.string().trim().max(300).optional(),
    versionTestee: z.string().trim().max(120).optional(),
    dateEssais: z.string().trim().max(80).optional(),
    testeurs: z.string().trim().max(400).optional(),
    evolutions: z
      .array(
        z.object({
          id: z.string().optional().default(""),
          edition: z.string().max(40),
          date: z.string().max(60),
          nature: z.string().max(400),
        }),
      )
      .optional(),
    photos: z
      .array(
        z.object({
          id: z.string().min(1),
          nom: z.string().max(160),
          dataUrl: z.string().max(2_500_000),
          legende: z.string().max(240),
          principale: z.boolean(),
        }),
      )
      .max(6, "Maximum 6 photos produit autorisées.")
      .optional(),
    destinatairesExternes: z.string().trim().max(4000).optional(),
    destinatairesInternes: z.string().trim().max(4000).optional(),
    referencesDoc: z.string().trim().max(4000).optional(),
    abreviations: z
      .array(
        z.object({
          id: z.string().min(1),
          sigle: z.string().max(40),
          signification: z.string().max(300),
        }),
      )
      .optional(),
    contexteGeneral: z.string().trim().max(6000).optional(),
    descriptionMateriel: z.string().trim().max(6000).optional(),
    configurations: z
      .array(
        z.object({
          id: z.string().min(1),
          numero: z.string().max(80),
          produit: z.string().max(160),
          nom: z.string().max(160),
        }),
      )
      .optional(),
    objectifGeneral: z.string().trim().max(4000).default(""),
    protocole: z.string().trim().max(4000).default(""),
    conditionsEssai: z.string().trim().max(4000).default(""),
    criteres: z
      .array(
        z.object({
          id: z.string().optional(),
          categorie: schemaCategorieEval,
          intitule: z.string().max(300),
          methodologie: z.string().max(600).optional(),
          configuration: z.string().max(300).optional(),
          mesures: z.string().max(400).optional(),
          materielNecessaire: z.string().max(300).optional(),
        }),
      )
      .optional(),
    objectifsCalendaires: z.string().trim().max(4000).optional(),
    contraintesChronologiques: z.string().trim().max(4000).optional(),
    conventionPreuve: z.string().trim().max(4000).optional(),
    annexesTexte: z.string().trim().max(4000).optional(),
    testsObjectifs: z
      .array(
        z.object({
          id: z.string().optional(),
          code: z.string().max(40),
          intitule: z.string().max(300),
          methode: z.string().max(500),
          cibleAttendue: z.string().max(300),
        }),
      )
      .optional(),
    questionsSubjectives: z
      .array(
        z.object({
          id: z.string().min(1),
          categorie: z.string().max(120),
          intitule: z.string().max(300),
          echelleMinLibelle: z.string().max(80),
          echelleMaxLibelle: z.string().max(80),
        }),
      )
      .optional(),
  })
  .refine(
    (d) =>
      d.objectifGeneral.trim().length >= 5 ||
      Boolean(d.criteres?.some((c) => c.intitule.trim().length > 0)) ||
      Boolean(d.titreEvaluation && d.titreEvaluation.trim().length >= 3),
    {
      message: "Renseignez l'intitulé, l'objectif général ou au moins un critère d'évaluation.",
    },
  );

export async function actionEnregistrerProgrammeEssai(
  projetId: string,
  input: z.input<typeof schemaProgrammeEssai>,
): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaProgrammeEssai.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Programme d'essai invalide." };
  const res = await executer(async () => {
    await enregistrerProgrammeEssai(s, projetId, lu.data);
    return "Programme d'évaluation enregistré.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaEvaluationCellule = z.object({
  trigramme: z.string().trim().max(6).optional(),
  notes: z.record(z.string(), z.number().int().min(1).max(5).nullable()),
  observations: z.record(z.string(), z.string().max(1000)).optional(),
  remarquesParCategorie: z.record(z.string(), z.string().max(2000)).optional(),
});

export async function actionEnregistrerEvaluationCellule(
  projetId: string,
  input: z.input<typeof schemaEvaluationCellule>,
): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaEvaluationCellule.safeParse(input);
  if (!lu.success) {
    return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Notes de la cellule invalides." };
  }
  const res = await executer(async () => {
    await enregistrerEvaluationCellule(s, projetId, {
      trigramme: lu.data.trigramme,
      notes: lu.data.notes,
      observations: lu.data.observations,
      remarquesParCategorie: lu.data.remarquesParCategorie as
        | Partial<Record<CategorieEvaluation, string>>
        | undefined,
    });
    return "Évaluation de la cellule enregistrée (les critères notés sont désormais exclus pour les opérateurs).";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

export async function actionMettreAJourTestObjectif(
  projetId: string,
  testId: string,
  input: { statut: StatutTestObjectif; resultatMesure: string; commentaire: string },
): Promise<EtatAction> {
  const s = await exigerSession();
  const res = await executer(async () => {
    await mettreAJourTestObjectif(s, projetId, testId, input);
    return "Résultat du test objectif enregistré.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

export async function actionOuvrirCampagneSubjective(projetId: string): Promise<EtatAction> {
  const s = await exigerSession();
  const res = await executer(async () => {
    await ouvrirCampagneTestsSubjectifs(s, projetId);
    return "Campagne d'évaluation ouverte : tous les opérateurs ont été notifiés.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

export async function actionCloturerCampagneSubjective(projetId: string): Promise<EtatAction> {
  const s = await exigerSession();
  const res = await executer(async () => {
    await cloturerCampagneTestsSubjectifs(s, projetId);
    return "Campagne d'évaluation clôturée.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaReponseSubjective = z.object({
  notes: z.record(z.string(), z.number().int().min(1).max(5)),
  observations: z.record(z.string(), z.string().max(1000)).optional(),
  remarquesParCategorie: z.record(z.string(), z.string().max(2000)).optional(),
  trigramme: z.string().trim().max(6).optional(),
  avisGeneral: z.string().trim().max(3000),
  pointsPositifs: z.string().trim().max(2000),
  pointsNegatifs: z.string().trim().max(2000),
  recommande: z.boolean(),
});

export async function actionSoumettreReponseSubjective(
  projetId: string,
  input: z.input<typeof schemaReponseSubjective>,
): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaReponseSubjective.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Réponse invalide." };
  const res = await executer(async () => {
    await soumettreReponseTestSubjectif(s, projetId, {
      notes: lu.data.notes,
      observations: lu.data.observations,
      remarquesParCategorie: lu.data.remarquesParCategorie as
        | Partial<Record<CategorieEvaluation, string>>
        | undefined,
      trigramme: lu.data.trigramme,
      avisGeneral: lu.data.avisGeneral,
      pointsPositifs: lu.data.pointsPositifs,
      pointsNegatifs: lu.data.pointsNegatifs,
      recommande: lu.data.recommande,
    });
    return "Votre évaluation a bien été enregistrée.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const texteRe = (max: number) => z.string().max(max).default("");
const niveauRe = z.union([z.literal(-2), z.literal(-1), z.literal(0), z.literal(1), z.literal(2)]).nullable();
const schemaRedactionRe = z.object({
  auteur: texteRe(160),
  numeroDocument: texteRe(120),
  titreEvaluation: texteRe(300),
  evolutions: z
    .array(z.object({ id: z.string().max(80), edition: texteRe(40), date: texteRe(40), nature: texteRe(400) }))
    .max(30)
    .default([]),
  nomProduit: texteRe(200),
  fabricant: texteRe(200),
  referencesProduit: texteRe(300),
  versionTestee: texteRe(120),
  dateEssais: texteRe(80),
  testeurs: texteRe(400),
  destinatairesExternes: texteRe(2000),
  destinatairesInternes: texteRe(2000),
  referencesDoc: texteRe(4000),
  abreviations: z
    .array(z.object({ id: z.string().max(80), sigle: texteRe(60), signification: texteRe(300) }))
    .max(60)
    .default([]),
  contexteGeneral: texteRe(8000),
  descriptionMateriel: texteRe(8000),
  introductionResultats: texteRe(8000),
  descriptionsCategories: z.partialRecord(z.enum(["INSTALLATION", "ERGONOMIE", "PERFORMANCE", "ROBUSTESSE"]), z.string().max(4000)).default({}),
  commentairesCriteres: z.record(z.string(), z.string().max(1000)).default({}),
  texteFournisseur: texteRe(4000),
  fournisseur: z
    .object({
      nom: texteRe(200),
      adresse: texteRe(400),
      contact: texteRe(200),
      telephone: texteRe(60),
      email: texteRe(200),
      prixTTC: texteRe(80),
    })
    .default({ nom: "", adresse: "", contact: "", telephone: "", email: "", prixTTC: "" }),
  comparatifMarche: texteRe(8000),
  sansMaterielActuel: z.boolean().default(false),
  decisionChoisie: z.boolean().optional(),
  materielActuel: texteRe(200),
  comparatif: z
    .partialRecord(
      z.enum(["INSTALLATION", "ERGONOMIE", "PERFORMANCE", "ROBUSTESSE", "COUT"]),
      z.object({ actuel: niveauRe, nouveau: niveauRe }),
    )
    .default({}),
  notesSynthese: z
    .partialRecord(
      z.enum(["INSTALLATION", "ERGONOMIE", "PERFORMANCE", "ROBUSTESSE", "GARANTIE_MCO", "QUALITE_PRIX"]),
      z.number().min(0).max(10).nullable(),
    )
    .default({}),
  pointsForts: texteRe(4000),
  limites: texteRe(4000),
  preconisations: texteRe(4000),
  annexesTexte: texteRe(8000),
});

const schemaRapportEssai = z.object({
  conclusion: z.string().max(4000),
  recommandation: z.enum(Object.values(AvisRapportEssai) as [AvisRapportEssai, ...AvisRapportEssai[]]),
  finaliser: z.boolean(),
  redaction: schemaRedactionRe.optional(),
});

export async function actionEnregistrerRapportEssai(
  projetId: string,
  input: z.input<typeof schemaRapportEssai>,
): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaRapportEssai.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Rapport d'évaluation invalide." };
  const res = await executer(async () => {
    await enregistrerRapportEssai(s, projetId, lu.data);
    return lu.data.finaliser ? "Rapport d'évaluation finalisé." : "Rapport d'évaluation enregistré.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}
