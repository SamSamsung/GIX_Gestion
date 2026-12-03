import "server-only";
import { cookies } from "next/headers";
import { LIBELLE_ROLE, ROLES, type Utilisateur } from "@/domain";
import type { UtilisateurRepository } from "@/server/data/repositories";
import {
  AuthentificationError,
  type AuthProvider,
  type IdentifiantsConnexion,
  type MethodeConnexion,
} from "./auth-provider";
import { DUREE_SESSION_S, NOM_COOKIE_SESSION, decoderSession, encoderSession } from "./session-cookie";

/**
 * Authentification SIMULÉE : l'utilisateur choisit un compte fictif.
 * TODO: brancher SSO interne — remplacer cette classe par une implémentation SSO.
 */
export class AuthFictive implements AuthProvider {
  constructor(private readonly utilisateurs: UtilisateurRepository) {}

  async getCurrentUser(): Promise<Utilisateur | null> {
    const jeton = (await cookies()).get(NOM_COOKIE_SESSION)?.value;
    const id = decoderSession(jeton);
    if (!id) return null;
    const utilisateur = await this.utilisateurs.trouverParId(id);
    return utilisateur?.actif ? utilisateur : null;
  }

  async login(identifiants: IdentifiantsConnexion): Promise<Utilisateur> {
    if (identifiants.type !== "selection") {
      throw new AuthentificationError("Méthode de connexion non prise en charge.");
    }
    const utilisateur = await this.utilisateurs.trouverParId(identifiants.utilisateurId);
    if (!utilisateur || !utilisateur.actif) {
      throw new AuthentificationError("Ce compte n'existe pas ou est désactivé.");
    }
    (await cookies()).set(NOM_COOKIE_SESSION, encoderSession(utilisateur.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: DUREE_SESSION_S,
    });
    return utilisateur;
  }

  async logout(): Promise<void> {
    (await cookies()).delete(NOM_COOKIE_SESSION);
  }

  async getMethodeConnexion(): Promise<MethodeConnexion> {
    const actifs = await this.utilisateurs.lister({ actif: true }, { trierPar: "nom" });
    const rang = (u: Utilisateur) => ROLES.indexOf(u.role);
    return {
      type: "selection",
      comptes: actifs
        .sort((a, b) => rang(a) - rang(b))
        .map((u) => ({
          id: u.id,
          libelle: `${u.prenom} ${u.nom}`,
          role: u.role,
          description: LIBELLE_ROLE[u.role],
        })),
    };
  }
}
