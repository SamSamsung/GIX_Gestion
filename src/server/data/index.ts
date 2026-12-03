import "server-only";
import type { Repositories } from "./repositories";
import { creerRepositoriesMemoire } from "./memory/repositories-memoire";
import { donneesFictives } from "./memory/donnees-fictives";

/**
 * Point d'injection UNIQUE de la couche de données.
 *
 * TODO: brancher BDD interne — remplacer `creerRepositoriesMemoire(...)` par
 * l'implémentation interne (ex. `creerRepositoriesInterne(pool)`).
 *
 * Le singleton est accroché à `globalThis` pour survivre au rechargement
 * à chaud en développement (sinon les données seraient réinitialisées à
 * chaque modification de fichier).
 */
const cle = Symbol.for("gix.repositories");
type GlobalAvecRepos = typeof globalThis & { [cle]?: Repositories };

export function getRepositories(): Repositories {
  const g = globalThis as GlobalAvecRepos;
  g[cle] ??= creerRepositoriesMemoire(donneesFictives());
  return g[cle];
}

export type { Repositories } from "./repositories";
