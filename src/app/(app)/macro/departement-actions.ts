"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { StatutTache } from "@/domain";
import type { EtatAction } from "@/lib/etat-action";
import { exigerSession } from "@/server/access/session";
import { executer } from "@/server/services/executer-action";
import {
  creerLotRapide,
  creerProgramme,
  creerProjetRapide,
  creerTacheRapide,
  decalerTacheTimeline,
  deplacerTacheKanban,
  importerSuiviJson,
  modifierLotRapide,
  modifierProgramme,
  modifierProjetRapide,
  modifierTacheComplete,
  reaffecterLot,
  reordonnerProgramme,
  reordonnerProjet,
  saisirTempsRapide,
  supprimerLotRapide,
  supprimerProgramme,
  supprimerProjetRapide,
  supprimerSaisieTemps,
  supprimerTacheRapide,
  type ExportSuiviJson,
} from "@/server/services/departement";

function rafraichir() {
  revalidatePath("/macro", "layout");
  revalidatePath("/projets", "layout");
}

async function lancer(fn: () => Promise<string | void>): Promise<EtatAction> {
  const r = await executer(fn);
  if (r.statut === "succes") rafraichir();
  return r;
}

// --- Programmes -------------------------------------------------------------------

export async function actionDepCreerProgramme(d: { nom: string; couleur?: string | null; url?: string | null }) {
  const s = await exigerSession();
  return lancer(async () => {
    await creerProgramme(s, d);
    return "Programme créé.";
  });
}

export async function actionDepModifierProgramme(
  programmeId: string,
  d: { nom?: string; couleur?: string; url?: string | null },
) {
  const s = await exigerSession();
  return lancer(async () => {
    await modifierProgramme(s, programmeId, d);
    return "Programme mis à jour.";
  });
}

export async function actionDepReordonnerProgramme(programmeId: string, direction: -1 | 1) {
  const s = await exigerSession();
  return lancer(() => reordonnerProgramme(s, programmeId, direction));
}

export async function actionDepSupprimerProgramme(programmeId: string) {
  const s = await exigerSession();
  return lancer(async () => {
    await supprimerProgramme(s, programmeId);
    return "Programme supprimé (les projets restent hors programme).";
  });
}

// --- Projets ----------------------------------------------------------------------

export async function actionDepCreerProjet(d: {
  nom: string;
  budgetEuros?: number | null;
  couleur?: string | null;
  programmeId?: string | null;
  celluleId?: string | null;
  dateDebut?: string | null;
  dateFin?: string | null;
}) {
  const s = await exigerSession();
  return lancer(async () => {
    await creerProjetRapide(s, d);
    return "Projet créé.";
  });
}

export async function actionDepModifierProjet(
  projetId: string,
  d: {
    nom?: string;
    couleur?: string;
    url?: string | null;
    programmeId?: string | null;
    dateDebut?: string | null;
    dateFin?: string | null;
    budgetEuros?: number | null;
  },
) {
  const s = await exigerSession();
  return lancer(async () => {
    await modifierProjetRapide(s, projetId, d);
    return "Projet mis à jour.";
  });
}

export async function actionDepReordonnerProjet(projetId: string, direction: -1 | 1) {
  const s = await exigerSession();
  return lancer(() => reordonnerProjet(s, projetId, direction));
}

export async function actionDepSupprimerProjet(projetId: string) {
  const s = await exigerSession();
  return lancer(async () => {
    await supprimerProjetRapide(s, projetId);
    return "Projet retiré des vues (conservé dans l'audit).";
  });
}

// --- Lots -------------------------------------------------------------------------

export async function actionDepCreerLot(projetId: string, nom: string) {
  const s = await exigerSession();
  return lancer(async () => {
    await creerLotRapide(s, projetId, nom);
    return "Lot créé.";
  });
}

export async function actionDepModifierLot(lotId: string, d: { nom?: string; url?: string | null }) {
  const s = await exigerSession();
  return lancer(async () => {
    await modifierLotRapide(s, lotId, d);
    return "Lot mis à jour.";
  });
}

export async function actionDepReaffecterLot(lotId: string, nouveauProjetId: string) {
  const s = await exigerSession();
  return lancer(async () => {
    await reaffecterLot(s, lotId, nouveauProjetId);
    return "Lot et tâches réaffectés.";
  });
}

export async function actionDepSupprimerLot(lotId: string) {
  const s = await exigerSession();
  return lancer(async () => {
    await supprimerLotRapide(s, lotId);
    return "Lot supprimé (tâches conservées sans lot).";
  });
}

// --- Tâches -----------------------------------------------------------------------

export async function actionDepCreerTache(d: {
  projetId: string;
  lotId?: string | null;
  titre: string;
  dateDebut?: string | null;
  dateEcheance?: string | null;
  chargeEstimeeHeures?: number | null;
  budgetAlloueEuros?: number | null;
  couleur?: string | null;
  estJalon?: boolean;
}) {
  const s = await exigerSession();
  return lancer(async () => {
    await creerTacheRapide(s, d);
    return "Tâche ajoutée.";
  });
}

export async function actionDepModifierTache(
  tacheId: string,
  d: {
    titre: string;
    dateDebut: string | null;
    dateEcheance: string | null;
    chargeEstimeeHeures: number | null;
    budgetAlloueEuros: number | null;
    url: string | null;
    couleur: string | null;
    lotId: string | null;
    estJalon: boolean;
    statut: StatutTache;
  },
) {
  const s = await exigerSession();
  return lancer(async () => {
    await modifierTacheComplete(s, tacheId, d);
    return "Tâche modifiée.";
  });
}

export async function actionDepDeplacerTacheKanban(tacheId: string, statut: StatutTache) {
  const s = await exigerSession();
  return lancer(async () => {
    await deplacerTacheKanban(s, tacheId, statut);
    return "Tâche déplacée.";
  });
}

export async function actionDepDecalerTacheTimeline(tacheId: string, dateDebut: string, dateEcheance: string) {
  const s = await exigerSession();
  return lancer(async () => {
    await decalerTacheTimeline(s, tacheId, dateDebut, dateEcheance);
    return "Calendrier mis à jour.";
  });
}

export async function actionDepSupprimerTache(tacheId: string) {
  const s = await exigerSession();
  return lancer(async () => {
    await supprimerTacheRapide(s, tacheId);
    return "Tâche supprimée.";
  });
}

// --- Temps ------------------------------------------------------------------------

export async function actionDepSaisirTemps(d: { tacheId: string; date: string; heures: number; commentaire?: string }) {
  const s = await exigerSession();
  return lancer(async () => {
    await saisirTempsRapide(s, d);
    return "Temps enregistré.";
  });
}

export async function actionDepSupprimerTemps(saisieId: string) {
  const s = await exigerSession();
  return lancer(async () => {
    await supprimerSaisieTemps(s, saisieId);
    return "Saisie supprimée.";
  });
}

// --- Import JSON ------------------------------------------------------------------

const schemaImport = z.object({
  programs: z.array(z.object({ id: z.string(), name: z.string(), color: z.string().optional().default("#4f6df5"), url: z.string().nullable().optional() })).default([]),
  projects: z.array(z.object({
    id: z.string(),
    name: z.string(),
    color: z.string().optional().default("#4f6df5"),
    budget: z.coerce.number().optional().default(0),
    start: z.string().nullable().optional().default(null),
    end: z.string().nullable().optional().default(null),
    programId: z.string().nullable().optional().default(null),
    url: z.string().nullable().optional(),
  })).min(1, "Le fichier ne contient aucun projet."),
  phases: z.array(z.object({ id: z.string(), projectId: z.string(), name: z.string(), url: z.string().nullable().optional() })).default([]),
  tasks: z.array(z.object({
    id: z.string(),
    projectId: z.string(),
    title: z.string(),
    status: z.string().optional().default("todo"),
    start: z.string().nullable().optional().default(null),
    end: z.string().nullable().optional().default(null),
    estimate: z.coerce.number().optional().default(0),
    budget: z.coerce.number().optional().default(0),
    color: z.string().nullable().optional(),
    phaseId: z.string().nullable().optional().default(null),
    milestone: z.boolean().optional(),
    url: z.string().nullable().optional(),
  })).default([]),
  timeEntries: z.array(z.object({
    id: z.string(),
    taskId: z.string(),
    date: z.string(),
    hours: z.coerce.number(),
    note: z.string().optional().default(""),
  })).default([]),
});

export async function actionDepImporterJson(rawText: string) {
  const s = await exigerSession();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { statut: "erreur" as const, message: "Fichier JSON invalide." };
  }
  const lu = schemaImport.safeParse(parsed);
  if (!lu.success) {
    return { statut: "erreur" as const, message: lu.error.issues[0]?.message ?? "Format d'import incompatible." };
  }
  return lancer(async () => {
    const r = await importerSuiviJson(s, lu.data as ExportSuiviJson);
    return `Import réussi : ${r.projets} projet(s), ${r.lots} lot(s), ${r.taches} tâche(s).`;
  });
}
