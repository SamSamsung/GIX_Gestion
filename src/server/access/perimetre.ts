/**
 * Traduction d'un périmètre en FILTRE de données : les listes sont filtrées
 * à la source (dans le repository), jamais après coup dans l'interface.
 * Fonctions pures (et helper d'union pour les cumuls CELLULE + PROJETS_PORTES).
 */
import type { ContexteRessource, ContexteUtilisateur, Id, Permission, Projet } from "@/domain";
import { Perimetre, perimetresActifs } from "@/domain";
import type { Filtre, OptionsListe, Repositories } from "@/server/data/repositories";

/** Filtre sur les projets visibles pour une permission donnée (projets supprimés exclus). */
export function filtreProjets(ctx: ContexteUtilisateur, permission: Permission): Filtre<Projet> {
  const base: Filtre<Projet> = { supprimeLe: null };
  const perimetres = perimetresActifs(ctx, permission);
  if (perimetres.length === 0) return { ...base, id: [] as Id[] };
  if (perimetres.includes(Perimetre.GLOBAL)) return base;
  if (
    perimetres.includes(Perimetre.CELLULE) &&
    (!perimetres.includes(Perimetre.PROJETS_PORTES) || ctx.projetsPortes.size === 0)
  ) {
    return { ...base, celluleId: ctx.celluleId ? [ctx.celluleId] : [] };
  }
  const ids = new Set<Id>();
  for (const p of perimetres) {
    if (p === Perimetre.PROJETS_AFFECTES) {
      for (const id of ctx.projetsAffectes) ids.add(id);
    } else if (p === Perimetre.PROJETS_SUIVIS) {
      for (const id of ctx.projetsSuivis) ids.add(id);
    } else if (p === Perimetre.PROJETS_PORTES) {
      for (const id of ctx.projetsPortes) ids.add(id);
    }
  }
  return { ...base, id: [...ids] };
}

/**
 * Liste les projets visibles pour `permission`, en gérant proprement l'union
 * éventuelle entre périmètre `CELLULE` et `PROJETS_PORTES` hors cellule.
 */
export async function projetsVisiblesPour(
  repos: Pick<Repositories, "projets">,
  ctx: ContexteUtilisateur,
  permission: Permission,
  options?: OptionsListe<Projet>,
): Promise<Projet[]> {
  const perimetres = perimetresActifs(ctx, permission);
  if (perimetres.includes(Perimetre.CELLULE) && perimetres.includes(Perimetre.PROJETS_PORTES) && ctx.projetsPortes.size > 0) {
    const [celluleProjets, portesProjets] = await Promise.all([
      repos.projets.lister({ supprimeLe: null, celluleId: ctx.celluleId ? [ctx.celluleId] : [] }, options),
      repos.projets.lister({ supprimeLe: null, id: [...ctx.projetsPortes] }, options),
    ]);
    const map = new Map<Id, Projet>();
    for (const p of [...celluleProjets, ...portesProjets]) map.set(p.id, p);
    const tous = [...map.values()];
    if (options?.trierPar === "code") tous.sort((a, b) => a.code.localeCompare(b.code));
    else if (options?.trierPar === "nom") tous.sort((a, b) => a.nom.localeCompare(b.nom));
    return tous;
  }
  return repos.projets.lister(filtreProjets(ctx, permission), options);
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
