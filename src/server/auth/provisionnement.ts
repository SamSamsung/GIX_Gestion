import "server-only";
import { TypeEntite, type Utilisateur } from "@/domain";
import { droitsDepuisGroupes } from "@/config/annuaire";
import type { Repositories } from "@/server/data/repositories";
import { AuthentificationError } from "./auth-provider";

/** Identité transmise par le système d'authentification de l'entreprise. */
export interface IdentiteEntreprise {
  /** Identifiant stable dans l'annuaire (sub OIDC, objectGUID…). */
  idExterne: string;
  email: string;
  prenom: string;
  nom: string;
  groupes: string[];
}

/**
 * Provisionnement automatique à la connexion (« just-in-time ») :
 *  - première connexion : le compte GIX est créé ;
 *  - connexions suivantes : le compte existant est retrouvé et resynchronisé
 *    (nom, adresse, rôle, cellule) avec l'annuaire, qui fait foi.
 * Sans groupe GIX dans l'annuaire, l'accès est refusé et aucun compte n'est créé.
 * Chaque création ou changement est tracé dans le journal d'audit.
 */
export async function provisionner(identite: IdentiteEntreprise, repos: Repositories): Promise<Utilisateur> {
  const droits = droitsDepuisGroupes(identite.groupes);
  if (!droits) {
    throw new AuthentificationError(
      "Votre compte d'entreprise n'a pas encore accès à GIX Gestion. Demandez à la DSI de vous ajouter au groupe GIX correspondant à votre fonction.",
    );
  }
  const attendu = {
    idExterne: identite.idExterne,
    email: identite.email.trim().toLowerCase(),
    prenom: identite.prenom,
    nom: identite.nom,
    role: droits.role,
    celluleId: droits.celluleId,
    actif: true,
  };

  // Recherche par identifiant d'annuaire, puis par adresse (rattachement d'un compte existant).
  const existant = (await repos.utilisateurs.trouverParIdExterne(identite.idExterne)) ?? (await repos.utilisateurs.trouverParEmail(attendu.email));

  if (!existant) {
    const u = await repos.utilisateurs.creer(attendu);
    await tracer(repos, u, "utilisateur.provisionner", null, attendu);
    return u;
  }
  const avant: Record<string, unknown> = {};
  const apres: Record<string, unknown> = {};
  for (const k of Object.keys(attendu) as (keyof typeof attendu)[]) {
    if (existant[k] !== attendu[k]) {
      avant[k] = existant[k];
      apres[k] = attendu[k];
    }
  }
  if (Object.keys(apres).length === 0) return existant;
  const u = (await repos.utilisateurs.modifier(existant.id, attendu)) ?? { ...existant, ...attendu };
  await tracer(repos, u, "utilisateur.synchroniser", avant, apres);
  return u;
}

async function tracer(repos: Repositories, u: Utilisateur, action: string, avant: Record<string, unknown> | null, apres: Record<string, unknown>) {
  await repos.audit.ajouter({
    acteurId: u.id,
    acteurRole: u.role,
    action,
    entiteType: TypeEntite.UTILISATEUR,
    entiteId: u.id,
    projetId: null,
    programmeId: null,
    avant,
    apres: { ...apres, source: "annuaire d'entreprise" },
  });
}
