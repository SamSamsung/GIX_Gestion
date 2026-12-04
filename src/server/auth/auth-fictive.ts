import "server-only";
import { cookies } from "next/headers";
import type { Utilisateur } from "@/domain";
import { droitsDepuisGroupes } from "@/config/annuaire";
import type { Repositories } from "@/server/data/repositories";
import {
  AuthentificationError,
  type AuthProvider,
  type IdentifiantsConnexion,
  type MethodeConnexion,
} from "./auth-provider";
import { ANNUAIRE_FICTIF, trouverDansAnnuaire } from "./annuaire-fictif";
import { provisionner } from "./provisionnement";
import { DUREE_SESSION_S, NOM_COOKIE_SESSION, decoderSession, encoderSession } from "./session-cookie";

/**
 * Authentification SIMULÉE : on choisit une personne de l'annuaire fictif,
 * comme si le SSO de l'entreprise venait de l'authentifier. La suite est
 * identique à la future version réelle : provisionnement (création du compte
 * à la première connexion, resynchronisation ensuite), puis session.
 * TODO: brancher SSO interne — remplacer cette classe par une implémentation SSO
 * qui appelle `provisionner(identiteRenvoyeeParLeSso, repos)`.
 */
export class AuthFictive implements AuthProvider {
  constructor(private readonly repos: Repositories) {}

  async getCurrentUser(): Promise<Utilisateur | null> {
    const jeton = (await cookies()).get(NOM_COOKIE_SESSION)?.value;
    const id = decoderSession(jeton);
    if (!id) return null;
    const utilisateur = await this.repos.utilisateurs.trouverParId(id);
    return utilisateur?.actif ? utilisateur : null;
  }

  async login(identifiants: IdentifiantsConnexion): Promise<Utilisateur> {
    if (identifiants.type !== "selection") {
      throw new AuthentificationError("Méthode de connexion non prise en charge.");
    }
    const identite = trouverDansAnnuaire(identifiants.idExterne);
    if (!identite) throw new AuthentificationError("Personne inconnue de l'annuaire de l'entreprise.");
    const utilisateur = await provisionner(identite, this.repos);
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
    const comptes = await Promise.all(
      ANNUAIRE_FICTIF.map(async (p) => ({
        id: p.idExterne,
        libelle: `${p.prenom} ${p.nom}`,
        role: droitsDepuisGroupes(p.groupes)?.role ?? null,
        premiereConnexion: !(await this.repos.utilisateurs.trouverParIdExterne(p.idExterne)),
      })),
    );
    return { type: "selection", comptes };
  }
}
