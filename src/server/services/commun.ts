import "server-only";
import { verifierProjetModifiable, type Id, type Projet } from "@/domain";
import { getRepositories } from "@/server/data";
import { AccesRefuseError } from "@/server/access/session";
import { RegleMetierError } from "./erreurs";

export const HORS_PERIMETRE = "Cet élément est hors de votre périmètre.";

/** Charge un projet non supprimé ; message neutre s'il n'existe pas (pas de fuite d'information). */
export async function chargerProjet(projetId: Id): Promise<Projet> {
  const projet = await getRepositories().projets.trouverParId(projetId);
  if (!projet || projet.supprimeLe) throw new AccesRefuseError(HORS_PERIMETRE);
  return projet;
}

export async function chargerProjets(ids: Id[]): Promise<Map<Id, Projet>> {
  if (ids.length === 0) return new Map();
  const projets = await getRepositories().projets.lister({ id: [...new Set(ids)], supprimeLe: null });
  return new Map(projets.map((p) => [p.id, p]));
}

export function exigerProjetModifiable(projet: Projet): void {
  const r = verifierProjetModifiable(projet);
  if (!r.ok) throw new RegleMetierError(r.erreur);
}

export const nomComplet = (u: { prenom: string; nom: string } | null | undefined) =>
  u ? `${u.prenom} ${u.nom}` : "—";
