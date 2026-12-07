"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AvisRapportEssai, StatutTestObjectif } from "@/domain";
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

const schemaNouveauSTB = z.object({
  nom: z.string().trim().min(3, "Donnez un titre au projet (au moins 3 caractères).").max(200),
  celluleId: z.string().min(1, "Choisissez une cellule."),
  programmeId: z.string().nullable().optional(),
  modeleId: z.string().nullable().optional(),
  suiveurId: z.string().nullable().optional(),
  serviceDemandeur: z.string().trim().min(2, "Indiquez le service demandeur.").max(200),
  contexte: z.string().trim().max(4000).default(""),
  besoinFonctionnel: z.string().trim().min(10, "Décrivez le besoin fonctionnel (au moins 10 caractères).").max(6000),
  utilisateursCibles: z.string().trim().max(2000).default(""),
  contraintesTechniques: z.string().trim().max(4000).default(""),
  urgence: z.enum(["NORMALE", "PRIORITAIRE", "CRITIQUE"]).default("NORMALE"),
  dateSouhaitee: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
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
      dateSouhaitee: lu.data.dateSouhaitee ?? null,
    });
    rafraichirTout(res.projetId);
    return { statut: "succes", message: "Besoin STB déposé et transmis à la cellule.", projetId: res.projetId };
  } catch (e) {
    if (e instanceof AccesRefuseError || e instanceof RegleMetierError) {
      return { statut: "erreur", message: e.message };
    }
    throw e;
  }
}

const schemaEditSTB = z.object({
  serviceDemandeur: z.string().trim().min(2, "Indiquez le service demandeur.").max(200),
  contexte: z.string().trim().max(4000),
  besoinFonctionnel: z.string().trim().min(10, "Décrivez le besoin fonctionnel (au moins 10 caractères).").max(6000),
  utilisateursCibles: z.string().trim().max(2000),
  contraintesTechniques: z.string().trim().max(4000),
  urgence: z.enum(["NORMALE", "PRIORITAIRE", "CRITIQUE"]),
  dateSouhaitee: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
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

const schemaCDC = z.object({
  statut: z.enum(["EN_COURS", "FINALISE", "NON_REQUIS"]),
  perimetreFonctionnel: z.string().trim().max(6000),
  exigencesTechniques: z.string().trim().max(6000),
  livrablesAttendus: z.string().trim().max(4000),
  criteresValidation: z.string().trim().max(4000),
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

const schemaCCTP = z.object({
  objetMarche: z.string().trim().min(2, "Objet du marché requis.").max(300),
  descriptionTechnique: z.string().trim().max(6000),
  clausesTechniques: z.string().trim().max(6000),
  delaisExecution: z.string().trim().max(1000),
  criteresAttribution: z.string().trim().max(2000),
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

const schemaCCAP = z.object({
  clausesAdministratives: z.string().trim().min(10, "Renseignez les clauses administratives (10 caractères min.).").max(6000),
  penalitesRetard: z.string().trim().max(2000),
  modalitesPaiement: z.string().trim().max(2000),
  garantiesAssurances: z.string().trim().max(2000),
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

const schemaProgrammeEssai = z.object({
  objectifGeneral: z.string().trim().min(5, "Objectif général obligatoire.").max(4000),
  protocole: z.string().trim().max(4000),
  conditionsEssai: z.string().trim().max(4000),
  testsObjectifs: z.array(
    z.object({
      id: z.string().optional(),
      code: z.string().max(40),
      intitule: z.string().max(300),
      methode: z.string().max(500),
      cibleAttendue: z.string().max(300),
    }),
  ),
  questionsSubjectives: z.array(
    z.object({
      id: z.string().min(1),
      categorie: z.string().max(120),
      intitule: z.string().max(300),
      echelleMinLibelle: z.string().max(80),
      echelleMaxLibelle: z.string().max(80),
    }),
  ),
});

export async function actionEnregistrerProgrammeEssai(
  projetId: string,
  input: z.input<typeof schemaProgrammeEssai>,
): Promise<EtatAction> {
  const s = await exigerSession();
  const lu = schemaProgrammeEssai.safeParse(input);
  if (!lu.success) return { statut: "erreur", message: lu.error.issues[0]?.message ?? "Programme d'essai invalide." };
  const res = await executer(async () => {
    await enregistrerProgrammeEssai(s, projetId, lu.data);
    return "Programme d'essai enregistré.";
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
    return "Campagne de tests subjectifs ouverte : tous les opérateurs ont été notifiés.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

export async function actionCloturerCampagneSubjective(projetId: string): Promise<EtatAction> {
  const s = await exigerSession();
  const res = await executer(async () => {
    await cloturerCampagneTestsSubjectifs(s, projetId);
    return "Campagne de tests subjectifs clôturée.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

const schemaReponseSubjective = z.object({
  notes: z.record(z.string(), z.number().int().min(1).max(5)),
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
    await soumettreReponseTestSubjectif(s, projetId, lu.data);
    return "Votre évaluation subjective a bien été enregistrée.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}

export async function actionEnregistrerRapportEssai(
  projetId: string,
  input: { conclusion: string; recommandation: AvisRapportEssai; finaliser: boolean },
): Promise<EtatAction> {
  const s = await exigerSession();
  const res = await executer(async () => {
    await enregistrerRapportEssai(s, projetId, input);
    return input.finaliser ? "Rapport d'essai consolidé et finalisé." : "Synthèse du rapport d'essai enregistrée.";
  });
  if (res.statut === "succes") rafraichirTout(projetId);
  return res;
}
