import "server-only";
import type { IdentiteEntreprise } from "./provisionnement";

/**
 * Annuaire d'entreprise SIMULÉ (ce que renverrait le SSO interne).
 * Il contient les 10 personnes du jeu de démonstration, plus deux cas utiles :
 *  - Camille Dubois : nouvelle arrivée, dans un groupe GIX, sans compte GIX →
 *    son compte est créé à sa première connexion ;
 *  - Marc Petit : salarié sans groupe GIX → accès refusé, aucun compte créé.
 * TODO: brancher SSO interne — ce fichier disparaît : l'identité vient du SSO.
 */
const id = (prenom: string, nom: string) =>
  `${prenom}.${nom}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "-");

const p = (idExterne: string, prenom: string, nom: string, groupes: string[]): IdentiteEntreprise => ({
  idExterne,
  prenom,
  nom,
  email: `${id(prenom, nom)}@gix.example`,
  groupes: ["TOUS-SALARIES", ...groupes],
});

export const ANNUAIRE_FICTIF: IdentiteEntreprise[] = [
  p("E1001", "Claire", "Martin", ["GIX-ADMIN"]),
  p("E1002", "Philippe", "Durand", ["GIX-DIRECTEURS"]),
  p("E1003", "Nadia", "Benali", ["GIX-DIRECTEURS"]),
  p("E1004", "Julien", "Moreau", ["GIX-PORTEURS-DEV"]),
  p("E1005", "Sophie", "Lefèvre", ["GIX-PORTEURS-INFRA"]),
  p("E1006", "Karim", "Haddad", ["GIX-PORTEURS-DATA"]),
  p("E1007", "Léa", "Garnier", ["GIX-MEMBRES-DEV"]),
  p("E1008", "Thomas", "Roux", ["GIX-MEMBRES-DEV"]),
  p("E1009", "Inès", "Fontaine", ["GIX-MEMBRES-INFRA"]),
  p("E1010", "Hugo", "Lambert", ["GIX-MEMBRES-DATA"]),
  p("E1011", "Camille", "Dubois", ["GIX-MEMBRES-DEV"]),
  p("E1012", "Marc", "Petit", []),
];

export const trouverDansAnnuaire = (idExterne: string) => ANNUAIRE_FICTIF.find((x) => x.idExterne === idExterne) ?? null;
