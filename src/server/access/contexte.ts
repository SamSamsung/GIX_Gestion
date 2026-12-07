import type { ContexteUtilisateur, Utilisateur } from "@/domain";
import type { Repositories } from "@/server/data/repositories";

/**
 * Calcule, à partir des données, tout ce que l'utilisateur « possède » :
 * projets affectés, projets suivis (`suiveurId`), projets demandés (`porteurId`), cellule.
 * Calculé une fois par requête (voir `session.ts`).
 */
export async function construireContexte(
  utilisateur: Utilisateur,
  repos: Pick<Repositories, "affectations" | "projets">,
): Promise<ContexteUtilisateur> {
  const [affectations, suivis, portes] = await Promise.all([
    repos.affectations.lister({ utilisateurId: utilisateur.id }),
    repos.projets.lister({ suiveurId: utilisateur.id, supprimeLe: null }),
    repos.projets.lister({ porteurId: utilisateur.id, supprimeLe: null }),
  ]);
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const actives = affectations.filter(
    (a) => a.dateDebut <= aujourdhui && (a.dateFin === null || a.dateFin >= aujourdhui),
  );
  return {
    id: utilisateur.id,
    role: utilisateur.role,
    celluleId: utilisateur.celluleId,
    projetsAffectes: new Set(actives.map((a) => a.projetId)),
    projetsSuivis: new Set(suivis.map((p) => p.id)),
    projetsPortes: new Set(portes.map((p) => p.id)),
  };
}
