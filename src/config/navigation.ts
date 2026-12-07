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
  | "besoin"
  | "essais"
  | "valider"
  | "tableauBord"
  | "portefeuille"
  | "kanban"
  | "roadmap"
  | "tempsBudget"
  | "decisions"
  | "suiveurs"
  | "administratif"
  | "porteur"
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
  [Role.PORTEUR_PROJET]: [
    {
      titre: "Vue Porteur",
      entrees: [
        { href: "/porteur", libelle: "Mes projets demandés", icone: "porteur", permission: "projet.lire" },
        { href: "/porteur/nouveau", libelle: "Déposer un besoin (STB)", icone: "besoin", permission: "stb.creer" },
        { href: "/essais", libelle: "Tests subjectifs", icone: "essais", permission: "essai.repondreSubjectif" },
      ],
    },
  ],

  [Role.MEMBRE_CELLULE]: [
    {
      titre: "Vue Cellule",
      entrees: [
        { href: "/projets", libelle: "Projets de la cellule", icone: "projets", permission: "projet.lire" },
        { href: "/projets/nouveau", libelle: "Nouveau projet", icone: "nouveau", permission: "projet.creer" },
        { href: "/cellule", libelle: "Mes tâches", icone: "taches", permission: "tache.lire" },
        { href: "/cellule/temps", libelle: "Temps passé", icone: "temps", permission: "temps.saisir" },
        { href: "/cellule/livrables", libelle: "Livrables", icone: "livrables", permission: "livrable.deposer" },
        { href: "/essais", libelle: "Tests subjectifs", icone: "essais", permission: "essai.repondreSubjectif" },
      ],
    },
    {
      // Visible uniquement si le membre est désigné suiveur d'au moins un projet.
      titre: "Suivi de projet",
      entrees: [
        { href: "/projets/decisions", libelle: "Étapes à valider", icone: "decisions", permission: "gate.valider" },
        { href: "/projets/validations", libelle: "Livrables à valider", icone: "valider", permission: "livrable.valider" },
        { href: "/audit", libelle: "Journal d'audit", icone: "audit", permission: "audit.lire" },
      ],
    },
  ],

  [Role.SUIVEUR_PROJET]: [
    {
      titre: "Vue Suiveur de projet",
      entrees: [
        { href: "/projets", libelle: "Projets de la cellule", icone: "projets", permission: "projet.lire" },
        { href: "/projets/decisions", libelle: "Étapes à valider", icone: "decisions", permission: "gate.valider" },
        { href: "/projets/validations", libelle: "Livrables à valider", icone: "valider", permission: "livrable.valider" },
        { href: "/projets/nouveau", libelle: "Nouveau projet", icone: "nouveau", permission: "projet.creer" },
        { href: "/audit", libelle: "Journal d'audit", icone: "audit", permission: "audit.lire" },
      ],
    },
    {
      titre: "Vue Cellule",
      entrees: [
        { href: "/cellule", libelle: "Mes tâches", icone: "taches", permission: "tache.lire" },
        { href: "/cellule/temps", libelle: "Temps passé", icone: "temps", permission: "temps.saisir" },
        { href: "/cellule/livrables", libelle: "Livrables", icone: "livrables", permission: "livrable.deposer" },
        { href: "/essais", libelle: "Tests subjectifs", icone: "essais", permission: "essai.repondreSubjectif" },
      ],
    },
  ],

  [Role.CHEF_CELLULE]: [
    {
      titre: "Vue Chef de cellule",
      entrees: [
        { href: "/projets", libelle: "Projets de la cellule", icone: "projets", permission: "projet.lire" },
        { href: "/cellule/suiveurs", libelle: "Assigner les suiveurs", icone: "suiveurs", permission: "projet.changerSuiveur" },
        { href: "/projets/nouveau", libelle: "Nouveau projet", icone: "nouveau", permission: "projet.creer" },
        { href: "/audit", libelle: "Journal d'audit", icone: "audit", permission: "audit.lire" },
      ],
    },
    {
      titre: "Vue Cellule",
      entrees: [
        { href: "/cellule", libelle: "Mes tâches", icone: "taches", permission: "tache.lire" },
        { href: "/cellule/temps", libelle: "Temps passé", icone: "temps", permission: "temps.saisir" },
        { href: "/cellule/livrables", libelle: "Livrables", icone: "livrables", permission: "livrable.deposer" },
        { href: "/essais", libelle: "Tests subjectifs", icone: "essais", permission: "essai.repondreSubjectif" },
      ],
    },
    {
      // Visible uniquement si le chef de cellule est aussi désigné suiveur d'un projet.
      titre: "Suivi de projet",
      entrees: [
        { href: "/projets/decisions", libelle: "Étapes à valider", icone: "decisions", permission: "gate.valider" },
        { href: "/projets/validations", libelle: "Livrables à valider", icone: "valider", permission: "livrable.valider" },
      ],
    },
  ],

  [Role.SERVICE_ADMINISTRATIF]: [
    {
      titre: "Service administratif",
      entrees: [
        { href: "/administratif", libelle: "Documents à valider", icone: "administratif", permission: "livrable.validerAdmin" },
        { href: "/projets", libelle: "Projets", icone: "projets", permission: "projet.lire" },
      ],
    },
  ],

  [Role.CHEF_DEPARTEMENT]: [
    {
      titre: "Vue Chef de département",
      entrees: [
        { href: "/macro", libelle: "Tableau de bord", icone: "tableauBord", permission: "tableauBord.lire" },
        { href: "/macro/portefeuille", libelle: "Programmes & Projets", icone: "portefeuille", permission: "programme.gerer" },
        { href: "/macro/kanban", libelle: "Kanban", icone: "kanban", permission: "tache.mettreAJour" },
        { href: "/macro/roadmap", libelle: "Timeline", icone: "roadmap", permission: "roadmap.lire" },
        { href: "/macro/temps-budget", libelle: "Temps & Budget", icone: "tempsBudget", permission: "programme.gerer" },
        { href: "/macro/decisions", libelle: "Arbitrages", icone: "decisions", permission: "arbitrage.decider" },
        { href: "/projets", libelle: "Fiches projets", icone: "projets", permission: "projet.lire" },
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
export function navigationPour(
  roleOuCtx: Role | Pick<ContexteUtilisateur, "role" | "projetsSuivis" | "projetsPortes">,
): SectionNavigation[] {
  const ctx =
    typeof roleOuCtx === "string"
      ? { role: roleOuCtx, projetsSuivis: new Set<string>(), projetsPortes: new Set<string>() }
      : roleOuCtx;
  return NAVIGATION[ctx.role]
    .map((s) => ({ ...s, entrees: s.entrees.filter((e) => peutExercer(ctx, e.permission)) }))
    .filter((s) => s.entrees.length > 0);
}

/** Écran d'accueil de chaque rôle (après connexion). */
export const ACCUEIL_PAR_ROLE: Record<Role, string> = {
  [Role.PORTEUR_PROJET]: "/porteur",
  [Role.MEMBRE_CELLULE]: "/projets",
  [Role.SUIVEUR_PROJET]: "/projets",
  [Role.CHEF_CELLULE]: "/projets",
  [Role.SERVICE_ADMINISTRATIF]: "/administratif",
  [Role.CHEF_DEPARTEMENT]: "/macro",
};
