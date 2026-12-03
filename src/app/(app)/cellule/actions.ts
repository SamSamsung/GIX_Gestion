"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { StatutTache } from "@/domain";
import { estSemaineValide } from "@/lib/dates";
import type { EtatAction } from "@/lib/etat-action";
import { exigerSession } from "@/server/access/session";
import { signalerBlocage } from "@/server/services/blocages";
import { executer } from "@/server/services/executer-action";
import { deposerLivrable } from "@/server/services/livrables";
import { mettreAJourTache } from "@/server/services/taches";
import { enregistrerFeuilleDeTemps, type SaisieDemandee } from "@/server/services/temps";

const STATUTS = new Set<string>(Object.values(StatutTache));
const texte = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : "";
};

function revaliderCellule(tacheId?: string) {
  revalidatePath("/cellule");
  if (tacheId) revalidatePath(`/cellule/taches/${tacheId}`);
}

/** Fiche tâche : statut + avancement. */
export async function actionMettreAJourTache(_: EtatAction, f: FormData): Promise<EtatAction> {
  const session = await exigerSession();
  const tacheId = texte(f, "tacheId");
  const statut = texte(f, "statut");
  const avancement = Number(texte(f, "avancement"));
  return executer(async () => {
    await mettreAJourTache(session, tacheId, {
      statut: STATUTS.has(statut) ? (statut as StatutTache) : undefined,
      avancement: Number.isFinite(avancement) ? Math.round(avancement) : undefined,
    });
    revaliderCellule(tacheId);
    return "Tâche mise à jour.";
  });
}

/** Kanban : changement de statut seul (appel direct, hors formulaire). */
export async function actionChangerStatut(tacheId: string, statut: string): Promise<EtatAction> {
  const session = await exigerSession();
  if (!STATUTS.has(statut)) return { statut: "erreur", message: "Statut inconnu." };
  return executer(async () => {
    await mettreAJourTache(session, tacheId, { statut: statut as StatutTache });
    revaliderCellule(tacheId);
  });
}

export async function actionSignalerBlocage(_: EtatAction, f: FormData): Promise<EtatAction> {
  const session = await exigerSession();
  const tacheId = texte(f, "tacheId");
  const resultat = await executer(() => signalerBlocage(session, tacheId, texte(f, "description")));
  if (resultat.statut === "erreur") return resultat;
  revaliderCellule(tacheId);
  redirect(`/cellule/taches/${tacheId}?blocage=signale`);
}

export async function actionEnregistrerTemps(_: EtatAction, f: FormData): Promise<EtatAction> {
  const session = await exigerSession();
  const semaine = texte(f, "semaine");
  if (!estSemaineValide(semaine)) return { statut: "erreur", message: "Semaine invalide." };
  const demandes: SaisieDemandee[] = [];
  for (const [cle, valeur] of f.entries()) {
    const m = /^h\|([^|]+)\|(\d{4}-\d{2}-\d{2})$/.exec(cle);
    if (!m || typeof valeur !== "string") continue;
    const brut = valeur.trim().replace(",", ".");
    const heures = brut === "" ? 0 : Number(brut);
    if (!Number.isFinite(heures)) return { statut: "erreur", message: `Valeur invalide : « ${valeur} ».` };
    demandes.push({ tacheId: m[1]!, date: m[2]!, heures });
  }
  return executer(async () => {
    const { modifications } = await enregistrerFeuilleDeTemps(session, semaine, demandes);
    revalidatePath("/cellule/temps");
    revalidatePath("/cellule");
    return modifications === 0
      ? "Aucune modification à enregistrer."
      : `Semaine enregistrée (${modifications} saisie${modifications > 1 ? "s" : ""} modifiée${modifications > 1 ? "s" : ""}).`;
  });
}

export async function actionDeposerLivrable(_: EtatAction, f: FormData): Promise<EtatAction> {
  const session = await exigerSession();
  const livrableId = texte(f, "livrableId");
  const fichier = f.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) {
    return { statut: "erreur", message: "Choisissez un fichier non vide à déposer." };
  }
  // TODO: brancher BDD interne / GED — transmettre `await fichier.arrayBuffer()` au stockage documentaire.
  const resultat = await executer(() =>
    deposerLivrable(session, livrableId, { nom: fichier.name, taille: fichier.size }, texte(f, "commentaire")),
  );
  if (resultat.statut === "erreur") return resultat;
  revalidatePath("/cellule/livrables");
  redirect("/cellule/livrables?depot=ok");
}
