import { construireContexte } from "@/server/access/contexte";
import type { Session } from "@/server/access/session";
import { creerRepositoriesMemoire } from "@/server/data/memory/repositories-memoire";
import { donneesFictives } from "@/server/data/memory/donnees-fictives";
import type { Repositories } from "@/server/data/repositories";

/** Réinitialise le singleton de données (même clé que src/server/data/index.ts). */
export function reinitialiserDonnees(): Repositories {
  const repos = creerRepositoriesMemoire(donneesFictives());
  (globalThis as Record<symbol, unknown>)[Symbol.for("gix.repositories")] = repos;
  return repos;
}

export async function sessionDe(repos: Repositories, utilisateurId: string): Promise<Session> {
  const utilisateur = (await repos.utilisateurs.trouverParId(utilisateurId))!;
  return { utilisateur, contexte: await construireContexte(utilisateur, repos) };
}
