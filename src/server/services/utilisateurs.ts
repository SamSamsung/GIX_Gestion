import "server-only";
import type { Id, Role } from "@/domain";
import { getRepositories } from "@/server/data";
import { verifierAcces, type Session } from "@/server/access/session";

export interface UtilisateurLigne {
  id: Id;
  nomComplet: string;
  email: string;
  role: Role;
  cellule: string | null;
  actif: boolean;
  idExterne: string | null;
  creeLe: string;
}

export async function listerUtilisateurs(session: Session): Promise<UtilisateurLigne[]> {
  verifierAcces(session, "utilisateur.lire", {});
  const repos = getRepositories();
  const [utilisateurs, cellules] = await Promise.all([
    repos.utilisateurs.lister(undefined, { trierPar: "nom" }),
    repos.cellules.lister(),
  ]);
  const cel = new Map(cellules.map((c) => [c.id, c.libelle]));
  return utilisateurs.map((u) => ({
    id: u.id,
    nomComplet: `${u.prenom} ${u.nom}`,
    email: u.email,
    role: u.role,
    cellule: u.celluleId ? (cel.get(u.celluleId) ?? null) : null,
    actif: u.actif,
    idExterne: u.idExterne,
    creeLe: u.creeLe,
  }));
}
