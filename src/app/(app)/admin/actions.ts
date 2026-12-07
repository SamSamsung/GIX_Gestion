"use server";

/** Server Actions d'administration (référentiels, modèles, suppression). */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { EtatAction } from "@/lib/etat-action";
import { analyser, champ } from "@/lib/formulaire";
import { exigerSession } from "@/server/access/session";
import { changerActivationModele, enregistrerReferentiel, supprimerProjet } from "@/server/services/admin";
import { executer } from "@/server/services/executer-action";

async function traiter<S extends z.ZodType>(f: FormData, schema: S, fn: (d: z.infer<S>, s: Awaited<ReturnType<typeof exigerSession>>) => Promise<string | void>, chemin: string): Promise<EtatAction> {
  const session = await exigerSession();
  const lu = analyser(schema, f);
  if (!lu.ok) return lu.etat;
  const r = await executer(() => fn(lu.donnees, session));
  if (r.statut === "succes") revalidatePath(chemin);
  return r;
}

export async function actionEnregistrerReferentiel(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({
      type: z.enum(["cellules", "typesLivrable", "categoriesBudget"]),
      id: champ.idOptionnel(),
      code: champ.texte(2, 12, "Code de 2 à 12 caractères."),
      libelle: champ.texte(2, 120, "Le libellé est obligatoire."),
      description: champ.texteOptionnel(500),
      validationAdministrative: champ.case(),
      actif: champ.case(),
    }),
    (d, s) => enregistrerReferentiel(s, d.type, d),
    "/admin/referentiels",
  );
}

export async function actionActivationModele(_: EtatAction, f: FormData) {
  return traiter(f, z.object({ id: champ.id(), actif: z.enum(["oui", "non"]) }), async (d, s) => {
    await changerActivationModele(s, d.id, d.actif === "oui");
  }, "/admin/modeles");
}

export async function actionSupprimerProjet(_: EtatAction, f: FormData): Promise<EtatAction> {
  const session = await exigerSession();
  const lu = analyser(z.object({ projetId: champ.id(), motif: champ.texte(10, 1000, "Indiquez le motif (10 caractères minimum).") }), f);
  if (!lu.ok) return lu.etat;
  const r = await executer(() => supprimerProjet(session, lu.donnees.projetId, lu.donnees.motif));
  if (r.statut === "erreur") return r;
  revalidatePath("/projets", "layout");
  redirect("/projets");
}
