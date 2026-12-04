/**
 * CONTRAT D'AUTHENTIFICATION — seule interface connue du reste de l'application.
 *
 * TODO: brancher SSO interne — écrire une classe qui implémente
 * `AuthProvider` (OIDC / SAML…) et la sélectionner dans `src/server/auth/index.ts`.
 */
import type { Role, Utilisateur } from "@/domain";

/** Personne de l'annuaire proposée sur l'écran de connexion simulée. */
export interface CompteSelectionnable {
  /** Identifiant dans l'annuaire d'entreprise. */
  id: string;
  libelle: string;
  /** Rôle GIX déduit des groupes de l'annuaire ; null = aucun accès GIX. */
  role: Role | null;
  /** Vrai si la personne n'a pas encore de compte GIX (première connexion). */
  premiereConnexion: boolean;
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
 *  - fictif : l'identifiant d'annuaire de la personne choisie ;
 *  - SSO    : typiquement le code d'autorisation reçu au retour du SSO.
 */
export type IdentifiantsConnexion =
  | { type: "selection"; idExterne: string }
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
