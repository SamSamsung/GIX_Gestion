/**
 * Traduction d'un périmètre en FILTRE de données : les listes sont filtrées
 * à la source (dans le repository), jamais après coup dans l'interface.
 * Fonctions pures, testables sans serveur.
 */
import type { ContexteRessource, ContexteUtilisateur, Id, Permission, Projet } from "@/domain";
import { Perimetre, perimetresActifs } from "@/domain";
import type { Filtre } from "@/server/data/repositories";

/** Filtre sur les projets visibles pour une permission donnée (projets supprimés exclus). */
export function filtreProjets(ctx: ContexteUtilisateur, permission: Permission): Filtre<Projet> {
  const base: Filtre<Projet> = { supprimeLe: null };
  const perimetres = perimetresActifs(ctx, permission);
  if (perimetres.length === 0) return { ...base, id: [] as Id[] };
  if (perimetres.includes(Perimetre.GLOBAL)) return base;
  if (perimetres.length === 1 && perimetres[0] === Perimetre.CELLULE) {
    return { ...base, celluleId: ctx.celluleId ? [ctx.celluleId] : [] };
  }
  const ids = new Set<Id>();
  for (const p of perimetres) {
    if (p === Perimetre.PROJETS_AFFECTES) {
      for (const id of ctx.projetsAffectes) ids.add(id);
    } else if (p === Perimetre.PROJETS_PORTES) {
      for (const id of ctx.projetsPortes) ids.add(id);
    }
  }
  return { ...base, id: [...ids] };
}

/** Contexte de contrôle d'accès d'un projet (pour `autoriser`). */
export function ressourceProjet(
  projet: Pick<Projet, "id" | "programmeId" | "celluleId">,
  proprietaireIds: readonly Id[] = [],
): ContexteRessource {
  return {
    projetId: projet.id,
    programmeId: projet.programmeId,
    celluleId: projet.celluleId,
    proprietaireIds,
  };
}
