/**
 * Navigation par rôle. Chaque entrée déclare la permission qu'elle exige :
 * le menu n'affiche que ce que le rôle peut ouvrir (confort), et chaque
 * page revérifie la permission côté serveur (sécurité).
 */
import { Role, peutExercer, type ContexteUtilisateur, type Permission } from "@/domain";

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
    {
      // Visible uniquement si le membre est désigné porteur d'au moins un projet
      // (porte sur `projet.modifier`, qui n'est actif que si `projetsPortes.size > 0`).
      titre: "Vue Projet",
      entrees: [
        { href: "/projets", libelle: "Projets portés", icone: "projets", permission: "projet.modifier" },
        { href: "/projets/validations", libelle: "À valider", icone: "valider", permission: "livrable.valider" },
        { href: "/audit", libelle: "Journal d'audit", icone: "audit", permission: "audit.lire" },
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
    {
      titre: "Vue Cellule",
      entrees: [
        { href: "/cellule", libelle: "Mes tâches", icone: "taches", permission: "tache.lire" },
        { href: "/cellule/temps", libelle: "Temps passé", icone: "temps", permission: "temps.saisir" },
        { href: "/cellule/livrables", libelle: "Mes livrables", icone: "livrables", permission: "livrable.deposer" },
      ],
    },
  ],
  [Role.DIRECTEUR_PROGRAMME]: [
    {
      titre: "Vue Macro",
      entrees: [
        { href: "/macro", libelle: "Tableau de bord", icone: "tableauBord", permission: "tableauBord.lire" },
        { href: "/projets", libelle: "Tous les projets", icone: "projets", permission: "projet.lire" },
        { href: "/projets/nouveau", libelle: "Nouveau projet", icone: "nouveau", permission: "projet.creer" },
        { href: "/macro/roadmap", libelle: "Roadmap", icone: "roadmap", permission: "roadmap.lire" },
        { href: "/macro/decisions", libelle: "Décisions", icone: "decisions", permission: "gate.valider" },
        { href: "/audit", libelle: "Journal d'audit", icone: "audit", permission: "audit.lire" },
      ],
    },
    {
      titre: "Administration",
      entrees: [
        { href: "/admin/utilisateurs", libelle: "Utilisateurs", icone: "utilisateurs", permission: "utilisateur.lire" },
        { href: "/admin/referentiels", libelle: "Référentiels", icone: "referentiels", permission: "referentiel.gerer" },
        { href: "/admin/modeles", libelle: "Modèles de projet", icone: "modeles", permission: "modele.gerer" },
      ],
    },
  ],
};

/** Menu du rôle ou du contexte utilisateur, limité aux entrées autorisées par la matrice des droits. */
export function navigationPour(roleOuCtx: Role | Pick<ContexteUtilisateur, "role" | "projetsPortes">): SectionNavigation[] {
  const ctx = typeof roleOuCtx === "string" ? { role: roleOuCtx, projetsPortes: new Set<string>() } : roleOuCtx;
  return NAVIGATION[ctx.role]
    .map((s) => ({ ...s, entrees: s.entrees.filter((e) => peutExercer(ctx, e.permission)) }))
    .filter((s) => s.entrees.length > 0);
}

/** Écran d'accueil de chaque rôle (après connexion). */
export const ACCUEIL_PAR_ROLE: Record<Role, string> = {
  [Role.MEMBRE_CELLULE]: "/cellule",
  [Role.PORTEUR_PROJET]: "/projets",
  [Role.DIRECTEUR_PROGRAMME]: "/macro",
};
