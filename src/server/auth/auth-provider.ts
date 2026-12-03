/**
 * CONTRAT D'AUTHENTIFICATION — seule interface connue du reste de l'application.
 *
 * TODO: brancher SSO interne — écrire une classe qui implémente
 * `AuthProvider` (OIDC / SAML…) et la sélectionner dans `src/server/auth/index.ts`.
 */
import type { Id, Role, Utilisateur } from "@/domain";

/** Compte proposé sur l'écran de connexion simulée. */
export interface CompteSelectionnable {
  id: Id;
  libelle: string;
  role: Role;
  description: string;
}

/**
 * Comment l'écran de connexion doit se présenter :
 *  - `selection`   : liste de comptes (implémentation fictive) ;
 *  - `redirection` : bouton unique vers le fournisseur d'identité (SSO).
 */
export type MethodeConnexion =
  | { type: "selection"; comptes: CompteSelectionnable[] }
  | { type: "redirection"; libelle: string; url: string };

/**
 * Identifiants transmis à `login`.
 *  - fictif : l'id du compte choisi ;
 *  - SSO    : typiquement le code d'autorisation reçu au retour du SSO.
 */
export type IdentifiantsConnexion =
  | { type: "selection"; utilisateurId: Id }
  | { type: "sso"; code: string; etat?: string };

export class AuthentificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthentificationError";
  }
}

export interface AuthProvider {
  /** Utilisateur de la requête courante, ou `null` s'il n'est pas connecté (ou désactivé). */
  getCurrentUser(): Promise<Utilisateur | null>;
  /** Ouvre la session. Lève `AuthentificationError` en cas d'échec. */
  login(identifiants: IdentifiantsConnexion): Promise<Utilisateur>;
  /** Ferme la session courante. */
  logout(): Promise<void>;
  /** Décrit l'écran de connexion à afficher. */
  getMethodeConnexion(): Promise<MethodeConnexion>;
}
