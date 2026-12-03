import "server-only";
import { getRepositories } from "@/server/data";
import type { AuthProvider } from "./auth-provider";
import { AuthFictive } from "./auth-fictive";

/**
 * Point d'injection UNIQUE de l'authentification.
 * TODO: brancher SSO interne — `return new AuthSsoInterne(...)`.
 */
export function getAuthProvider(): AuthProvider {
  return new AuthFictive(getRepositories().utilisateurs);
}

export type { AuthProvider } from "./auth-provider";
