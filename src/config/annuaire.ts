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
import { CONFIG_ORGANISATION } from "@/config/organisation";

export interface DroitsAnnuaire {
  role: Role;
  /** Obligatoire pour les rôles rattachés à une cellule (membre, suiveur, chef de cellule). */
  celluleId: string | null;
}

const groupesCellules = Object.fromEntries(
  CONFIG_ORGANISATION.cellules.flatMap((c) => [
    [`GIX-CHEFS-CELLULE-${c.code}`, { role: Role.CHEF_CELLULE, celluleId: c.id }],
    [`GIX-SUIVEURS-${c.code}`, { role: Role.SUIVEUR_PROJET, celluleId: c.id }],
    [`GIX-MEMBRES-${c.code}`, { role: Role.MEMBRE_CELLULE, celluleId: c.id }],
  ]),
) as Record<string, DroitsAnnuaire>;

export const CORRESPONDANCE_GROUPES: Record<string, DroitsAnnuaire> = {
  "GIX-CHEFS-DEPARTEMENT": { role: Role.CHEF_DEPARTEMENT, celluleId: null },
  "GIX-SERVICE-ADMIN": { role: Role.SERVICE_ADMINISTRATIF, celluleId: null },
  "GIX-PORTEURS": { role: Role.PORTEUR_PROJET, celluleId: null },
  ...groupesCellules,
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
