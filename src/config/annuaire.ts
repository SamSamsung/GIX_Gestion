/**
 * Correspondance entre les GROUPES de l'annuaire d'entreprise et les rôles GIX.
 *
 * L'annuaire est la source de vérité : à chaque connexion, le rôle et la cellule
 * sont recalculés à partir des groupes de la personne. Pour donner accès à GIX
 * à un salarié, la DSI l'ajoute au bon groupe ; personne n'a à créer de compte.
 *
 * TODO: brancher SSO interne — remplacer ces noms par les vrais groupes de
 * l'annuaire (claim « groups » OIDC, attribut memberOf LDAP/AD…).
 */
import { Role } from "@/domain";

export interface DroitsAnnuaire {
  role: Role;
  /** Obligatoire pour les rôles rattachés à une cellule (membre, suiveur, chef de cellule). */
  celluleId: string | null;
}

export const CORRESPONDANCE_GROUPES: Record<string, DroitsAnnuaire> = {
  "GIX-CHEFS-DEPARTEMENT": { role: Role.CHEF_DEPARTEMENT, celluleId: null },
  "GIX-SERVICE-ADMIN": { role: Role.SERVICE_ADMINISTRATIF, celluleId: null },
  "GIX-PORTEURS": { role: Role.PORTEUR_PROJET, celluleId: null },
  "GIX-CHEFS-CELLULE-DEV": { role: Role.CHEF_CELLULE, celluleId: "cel_dev" },
  "GIX-CHEFS-CELLULE-INFRA": { role: Role.CHEF_CELLULE, celluleId: "cel_infra" },
  "GIX-CHEFS-CELLULE-DATA": { role: Role.CHEF_CELLULE, celluleId: "cel_data" },
  "GIX-SUIVEURS-DEV": { role: Role.SUIVEUR_PROJET, celluleId: "cel_dev" },
  "GIX-SUIVEURS-INFRA": { role: Role.SUIVEUR_PROJET, celluleId: "cel_infra" },
  "GIX-SUIVEURS-DATA": { role: Role.SUIVEUR_PROJET, celluleId: "cel_data" },
  "GIX-MEMBRES-DEV": { role: Role.MEMBRE_CELLULE, celluleId: "cel_dev" },
  "GIX-MEMBRES-INFRA": { role: Role.MEMBRE_CELLULE, celluleId: "cel_infra" },
  "GIX-MEMBRES-DATA": { role: Role.MEMBRE_CELLULE, celluleId: "cel_data" },
};

/** Si une personne est dans plusieurs groupes GIX, le rôle le plus élevé l'emporte. */
const PRIORITE: Role[] = [
  Role.CHEF_DEPARTEMENT,
  Role.CHEF_CELLULE,
  Role.SUIVEUR_PROJET,
  Role.MEMBRE_CELLULE,
  Role.SERVICE_ADMINISTRATIF,
  Role.PORTEUR_PROJET,
];

export function droitsDepuisGroupes(groupes: readonly string[]): DroitsAnnuaire | null {
  const candidats = groupes.map((g) => CORRESPONDANCE_GROUPES[g]).filter((d): d is DroitsAnnuaire => !!d);
  if (candidats.length === 0) return null;
  return candidats.sort((a, b) => PRIORITE.indexOf(a.role) - PRIORITE.indexOf(b.role))[0]!;
}
