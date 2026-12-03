import "server-only";
import { AccesRefuseError } from "@/server/access/session";
import { RegleMetierError } from "./erreurs";

/** État renvoyé par une Server Action à son formulaire. */
export type { EtatAction } from "@/lib/etat-action";
import type { EtatAction } from "@/lib/etat-action";


/**
 * Exécute un cas d'usage et traduit les erreurs attendues (accès refusé,
 * règle métier) en message utilisateur. Les autres erreurs remontent.
 */
export async function executer(fn: () => Promise<string | void>): Promise<EtatAction> {
  try {
    const message = await fn();
    return { statut: "succes", message: message ?? null };
  } catch (e) {
    if (e instanceof AccesRefuseError || e instanceof RegleMetierError) {
      return { statut: "erreur", message: e.message };
    }
    throw e;
  }
}
