"use server";

/** Server Actions de la Vue Macro (arbitrages ; décisions de gate et de changement : étape 6). */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EtatAction } from "@/lib/etat-action";
import { analyser, champ } from "@/lib/formulaire";
import { exigerSession } from "@/server/access/session";
import { executer } from "@/server/services/executer-action";
import { deciderArbitrage } from "@/server/services/macro";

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
