import "server-only";
import type { Id, Projet, TypeEntite } from "@/domain";
import { getRepositories } from "@/server/data";
import type { Session } from "@/server/access/session";

/**
 * Écrit un événement dans le journal d'audit immuable.
 * À appeler par les services APRÈS chaque écriture réussie.
 */
export async function journaliser(
  session: Session,
  e: {
    action: string;
    entiteType: TypeEntite;
    entiteId: Id;
    projet?: Pick<Projet, "id" | "programmeId"> | null;
    avant?: object | null;
    apres?: object | null;
  },
): Promise<void> {
  await getRepositories().audit.ajouter({
    acteurId: session.utilisateur.id,
    acteurRole: session.utilisateur.role,
    action: e.action,
    entiteType: e.entiteType,
    entiteId: e.entiteId,
    projetId: e.projet?.id ?? null,
    programmeId: e.projet?.programmeId ?? null,
    avant: (e.avant as Record<string, unknown>) ?? null,
    apres: (e.apres as Record<string, unknown>) ?? null,
  });
}

/** Ne garde que les champs qui ont changé (pour un avant/après lisible). */
export function difference<T extends object>(avant: T, apres: Partial<T>) {
  const a: Partial<T> = {};
  const b: Partial<T> = {};
  for (const k of Object.keys(apres) as (keyof T)[]) {
    if (JSON.stringify(avant[k]) !== JSON.stringify(apres[k])) {
      a[k] = avant[k];
      b[k] = apres[k];
    }
  }
  return { avant: a, apres: b, change: Object.keys(b).length > 0 };
}
