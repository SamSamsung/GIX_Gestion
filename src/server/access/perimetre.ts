/**
 * Traduction d'un périmètre en FILTRE de données : les listes sont filtrées
 * à la source (dans le repository), jamais après coup dans l'interface.
 * Fonctions pures, testables sans serveur.
 */
import type { ContexteRessource, ContexteUtilisateur, Id, Permission, Projet } from "@/domain";
import { Perimetre, perimetreDe } from "@/domain";
import type { Filtre } from "@/server/data/repositories";

/** Filtre sur les projets visibles pour une permission donnée (projets supprimés exclus). */
export function filtreProjets(ctx: ContexteUtilisateur, permission: Permission): Filtre<Projet> {
  const base: Filtre<Projet> = { supprimeLe: null };
  const perimetre = perimetreDe(ctx.role, permission);
  switch (perimetre) {
    case Perimetre.GLOBAL:
      return base;
    case Perimetre.PROJETS_AFFECTES:
      return { ...base, id: [...ctx.projetsAffectes] };
    case Perimetre.PROJETS_PORTES:
      return { ...base, id: [...ctx.projetsPortes] };
    case Perimetre.PROGRAMMES_DIRIGES:
      return { ...base, programmeId: [...ctx.programmesDiriges] };
    case Perimetre.CELLULE:
      return { ...base, celluleId: ctx.celluleId ? [ctx.celluleId] : [] };
    case Perimetre.SOI:
    case null:
      return { ...base, id: [] as Id[] }; // aucun projet
  }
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
