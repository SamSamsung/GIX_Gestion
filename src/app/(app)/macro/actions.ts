"use server";

/** Server Actions de la Vue Macro : arbitrages, décisions de passage de phase et de changement. */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EtatAction } from "@/lib/etat-action";
import { analyser, champ } from "@/lib/formulaire";
import { exigerSession } from "@/server/access/session";
import { executer } from "@/server/services/executer-action";
import { deciderArbitrage } from "@/server/services/macro";
import { deciderChangement, deciderPassage } from "@/server/services/projet/gouvernance";

export async function actionDeciderArbitrage(_: EtatAction, f: FormData): Promise<EtatAction> {
  const session = await exigerSession();
  const lu = analyser(
    z.object({
      programmeId: champ.id(),
      projetIds: champ.liste(),
      sujet: champ.texte(5, 200, "Décrivez le sujet de l'arbitrage (5 caractères minimum)."),
      options: champ.texteOptionnel(2000),
      decision: champ.texte(10, 2000, "Rédigez la décision et sa justification (10 caractères minimum)."),
      effet: z.enum(["AUCUN", "SUSPENDRE", "REACTIVER"]).default("AUCUN"),
    }),
    f,
    ["projetIds"],
  );
  if (!lu.ok) return lu.etat;
  const r = await executer(async () => {
    await deciderArbitrage(session, lu.donnees);
    return lu.donnees.effet === "SUSPENDRE" ? "Arbitrage enregistré : le projet est suspendu." : lu.donnees.effet === "REACTIVER" ? "Arbitrage enregistré : le projet est réactivé." : "Arbitrage enregistré.";
  });
  if (r.statut === "succes") {
    revalidatePath("/macro", "layout");
    revalidatePath("/projets", "layout");
  }
  return r;
}

async function decider(f: FormData, fn: typeof deciderPassage, libelle: string): Promise<EtatAction> {
  const session = await exigerSession();
  const lu = analyser(z.object({ demandeId: champ.id(), decision: z.enum(["APPROUVER", "REFUSER"]), commentaire: champ.texteOptionnel(2000) }), f);
  if (!lu.ok) return lu.etat;
  const approuver = lu.donnees.decision === "APPROUVER";
  const r = await executer(async () => {
    await fn(session, lu.donnees.demandeId, approuver, lu.donnees.commentaire);
    return approuver ? `${libelle} approuvé(e).` : `${libelle} refusé(e) ; l'équipe est notifiée.`;
  });
  if (r.statut === "succes") {
    revalidatePath("/macro", "layout");
    revalidatePath("/projets", "layout");
    revalidatePath("/projets/decisions");
  }
  return r;
}

export async function actionDeciderPassage(_: EtatAction, f: FormData) {
  return decider(f, deciderPassage, "Passage de phase");
}

export async function actionDeciderChangement(_: EtatAction, f: FormData) {
  return decider(f, deciderChangement, "Changement");
}
