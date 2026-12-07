import "server-only";
import type { Id, Meteo, Phase, Projet, StatutProjet } from "@/domain";
import { getRepositories } from "@/server/data";
import { filtreProjets, ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";

export interface ProjetResume {
  id: Id;
  code: string;
  nom: string;
  phase: Phase;
  statut: StatutProjet;
  meteo: Meteo | null;
  meteoLe: string | null;
  programme: { id: Id; nom: string };
  porteur: { id: Id; nom: string };
  cellule: { id: Id; libelle: string };
  estPorteur: boolean;
}

/** Projets visibles par l'utilisateur, filtrés à la source selon son périmètre. */
export async function listerProjetsVisibles(session: Session): Promise<ProjetResume[]> {
  const repos = getRepositories();
  const projets = await repos.projets.lister(filtreProjets(session.contexte, "projet.lire"), {
    trierPar: "code",
  });
  if (projets.length === 0) return [];

  const [programmes, utilisateurs, cellules] = await Promise.all([
    repos.programmes.lister({ id: unique(projets.map((p) => p.programmeId)) }),
    repos.utilisateurs.lister({ id: unique(projets.map((p) => p.porteurId)) }),
    repos.cellules.lister({ id: unique(projets.map((p) => p.celluleId)) }),
  ]);
  const prg = new Map(programmes.map((p) => [p.id, p]));
  const usr = new Map(utilisateurs.map((u) => [u.id, u]));
  const cel = new Map(cellules.map((c) => [c.id, c]));

  return projets.map((p) => {
    const porteur = usr.get(p.porteurId);
    return {
      id: p.id,
      code: p.code,
      nom: p.nom,
      phase: p.phase,
      statut: p.statut,
      meteo: p.derniereMeteo,
      meteoLe: p.derniereMeteoLe,
      programme: { id: p.programmeId, nom: prg.get(p.programmeId)?.nom ?? "—" },
      porteur: { id: p.porteurId, nom: porteur ? `${porteur.prenom} ${porteur.nom}` : "—" },
      cellule: { id: p.celluleId, libelle: cel.get(p.celluleId)?.libelle ?? "—" },
      estPorteur: p.porteurId === session.utilisateur.id,
    };
  });
}

/** Lecture d'un projet avec contrôle rôle + périmètre. */
export async function obtenirProjet(session: Session, projetId: Id): Promise<Projet> {
  const projet = await getRepositories().projets.trouverParId(projetId);
  // Même message que pour un refus : on ne révèle pas l'existence d'un projet hors périmètre.
  if (!projet || projet.supprimeLe) throw new AccesRefuseError("Cet élément est hors de votre périmètre.");
  verifierAcces(session, "projet.lire", ressourceProjet(projet));
  return projet;
}

const unique = <T>(l: T[]) => [...new Set(l)];
