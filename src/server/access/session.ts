import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import {
  aLaPermission,
  autoriser,
  type ContexteRessource,
  type ContexteUtilisateur,
  type Permission,
  type Utilisateur,
} from "@/domain";
import { getAuthProvider } from "@/server/auth";
import { getRepositories } from "@/server/data";
import { construireContexte } from "./contexte";

export interface Session {
  utilisateur: Utilisateur;
  contexte: ContexteUtilisateur;
}

export class AccesRefuseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccesRefuseError";
  }
}

/** Session de la requête courante (mémoïsée pour la durée de la requête). */
export const getSession = cache(async (): Promise<Session | null> => {
  const utilisateur = await getAuthProvider().getCurrentUser();
  if (!utilisateur) return null;
  return { utilisateur, contexte: await construireContexte(utilisateur, getRepositories()) };
});

/** Pages / layouts : redirige vers la connexion si nécessaire. */
export async function exigerSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/connexion");
  return session;
}

/**
 * Pages : exige que le RÔLE possède la permission (accès à un écran).
 * Le périmètre de chaque donnée est ensuite contrôlé par les services.
 */
export async function exigerPermission(permission: Permission): Promise<Session> {
  const session = await exigerSession();
  if (!aLaPermission(session.utilisateur.role, permission)) redirect("/acces-refuse");
  return session;
}

/** Services : contrôle rôle + périmètre sur une ressource précise. */
export function verifierAcces(
  session: Session,
  permission: Permission,
  ressource: ContexteRessource,
): void {
  const decision = autoriser(session.contexte, permission, ressource);
  if (!decision.autorise) throw new AccesRefuseError(decision.raison);
}
