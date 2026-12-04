/**
 * Navigation par rôle. Chaque entrée déclare la permission qu'elle exige :
 * le menu n'affiche que ce que le rôle peut ouvrir (confort), et chaque
 * page revérifie la permission côté serveur (sécurité).
 */
import { Role, aLaPermission, type Permission } from "@/domain";

export type IconeNavigation =
  | "taches"
  | "temps"
  | "livrables"
  | "projets"
  | "nouveau"
  | "valider"
  | "tableauBord"
  | "roadmap"
  | "decisions"
  | "audit"
  | "utilisateurs"
  | "referentiels"
  | "modeles";

export interface EntreeNavigation {
  href: string;
  libelle: string;
  icone: IconeNavigation;
  permission: Permission;
}

export interface SectionNavigation {
  titre: string;
  entrees: EntreeNavigation[];
}

const NAVIGATION: Record<Role, SectionNavigation[]> = {
  [Role.MEMBRE_CELLULE]: [
    {
      titre: "Vue Cellule",
      entrees: [
        { href: "/cellule", libelle: "Mes tâches", icone: "taches", permission: "tache.lire" },
        { href: "/cellule/temps", libelle: "Temps passé", icone: "temps", permission: "temps.saisir" },
        { href: "/cellule/livrables", libelle: "Mes livrables", icone: "livrables", permission: "livrable.deposer" },
      ],
    },
  ],
  [Role.PORTEUR_PROJET]: [
    {
      titre: "Vue Projet",
      entrees: [
        { href: "/projets", libelle: "Mes projets", icone: "projets", permission: "projet.lire" },
        { href: "/projets/nouveau", libelle: "Nouveau projet", icone: "nouveau", permission: "projet.creer" },
        { href: "/projets/validations", libelle: "À valider", icone: "valider", permission: "livrable.valider" },
        { href: "/audit", libelle: "Journal d'audit", icone: "audit", permission: "audit.lire" },
      ],
    },
  ],
  [Role.DIRECTEUR_PROGRAMME]: [
    {
      titre: "Vue Macro",
      entrees: [
        { href: "/macro", libelle: "Tableau de bord", icone: "tableauBord", permission: "tableauBord.lire" },
        { href: "/projets", libelle: "Projets", icone: "projets", permission: "projet.lire" },
        { href: "/macro/roadmap", libelle: "Roadmap", icone: "roadmap", permission: "roadmap.lire" },
        { href: "/macro/decisions", libelle: "Décisions", icone: "decisions", permission: "gate.valider" },
        { href: "/audit", libelle: "Journal d'audit", icone: "audit", permission: "audit.lire" },
      ],
    },
  ],
  [Role.ADMIN]: [
    {
      // L'administrateur travaille dans la Vue Macro (lecture de tout le périmètre)…
      titre: "Vue Macro",
      entrees: [
        { href: "/macro", libelle: "Tableau de bord", icone: "tableauBord", permission: "tableauBord.lire" },
        { href: "/projets", libelle: "Tous les projets", icone: "projets", permission: "projet.lire" },
        { href: "/macro/roadmap", libelle: "Roadmap", icone: "roadmap", permission: "roadmap.lire" },
        { href: "/macro/decisions", libelle: "Décisions", icone: "decisions", permission: "arbitrage.lire" },
        { href: "/audit", libelle: "Journal d'audit", icone: "audit", permission: "audit.lire" },
      ],
    },
    {
      // … avec, en complément, le paramétrage de l'outil.
      titre: "Administration",
      entrees: [
        { href: "/admin/utilisateurs", libelle: "Nouveaux comptes", icone: "utilisateurs", permission: "utilisateur.creer" },
        { href: "/admin/referentiels", libelle: "Référentiels", icone: "referentiels", permission: "referentiel.gerer" },
        { href: "/admin/modeles", libelle: "Modèles de projet", icone: "modeles", permission: "modele.gerer" },
      ],
    },
  ],
};

/** Menu du rôle, limité aux entrées autorisées par la matrice des droits. */
export function navigationPour(role: Role): SectionNavigation[] {
  return NAVIGATION[role]
    .map((s) => ({ ...s, entrees: s.entrees.filter((e) => aLaPermission(role, e.permission)) }))
    .filter((s) => s.entrees.length > 0);
}

/** Écran d'accueil de chaque rôle (après connexion). */
export const ACCUEIL_PAR_ROLE: Record<Role, string> = {
  [Role.MEMBRE_CELLULE]: "/cellule",
  [Role.PORTEUR_PROJET]: "/projets",
  [Role.DIRECTEUR_PROGRAMME]: "/macro",
  [Role.ADMIN]: "/macro",
};
