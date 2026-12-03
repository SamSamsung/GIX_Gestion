import "server-only";
import {
  ORDRE_PHASES,
  Role,
  StatutProjet,
  StatutTache,
  TypeEntite,
  type ExigencesGate,
  type Id,
  type Phase,
  type Utilisateur,
} from "@/domain";
import { verifierAcces, type Session } from "@/server/access/session";
import { getRepositories } from "@/server/data";
import { difference, journaliser } from "./audit";
import { chargerProjet, nomComplet } from "./commun";
import { RegleMetierError } from "./erreurs";

/**
 * Administration : utilisateurs, référentiels, modèles, suppression logique.
 * TODO: brancher SSO interne — avec un annuaire d'entreprise, la création
 * d'utilisateur deviendra un provisionnement (idExterne) ; les rôles et
 * cellules restent gérés ici.
 */

const ROLES_AVEC_CELLULE: Role[] = [Role.MEMBRE_CELLULE, Role.PORTEUR_PROJET];

// --- Utilisateurs --------------------------------------------------------------------

export type DonneesUtilisateur = Pick<Utilisateur, "prenom" | "nom" | "email" | "role" | "celluleId">;

async function verifierDonneesUtilisateur(d: DonneesUtilisateur, id: Id | null) {
  const repos = getRepositories();
  const email = d.email.trim().toLowerCase();
  const memeEmail = (await repos.utilisateurs.lister({ email })).filter((u) => u.id !== id);
  if (memeEmail.length) throw new RegleMetierError("Un utilisateur utilise déjà cette adresse.");
  if (ROLES_AVEC_CELLULE.includes(d.role)) {
    if (!d.celluleId) throw new RegleMetierError("Les membres de cellule et les porteurs de projet doivent être rattachés à une cellule.");
    const c = await repos.cellules.trouverParId(d.celluleId);
    if (!c || !c.actif) throw new RegleMetierError("Choisissez une cellule active.");
  }
  return { ...d, email, celluleId: ROLES_AVEC_CELLULE.includes(d.role) ? d.celluleId : null };
}

export async function creerUtilisateur(session: Session, d: DonneesUtilisateur): Promise<Id> {
  verifierAcces(session, "utilisateur.gerer", {});
  const donnees = await verifierDonneesUtilisateur(d, null);
  const u = await getRepositories().utilisateurs.creer({ ...donnees, idExterne: null, actif: true });
  await journaliser(session, { action: "utilisateur.creer", entiteType: TypeEntite.UTILISATEUR, entiteId: u.id, apres: donnees });
  return u.id;
}

/** Ce qui empêche de retirer à quelqu'un son rôle, sa cellule ou son accès. */
async function engagements(u: Utilisateur): Promise<string[]> {
  const repos = getRepositories();
  const raisons: string[] = [];
  const projets = await repos.projets.lister({ porteurId: u.id, statut: [StatutProjet.ACTIF, StatutProjet.SUSPENDU], supprimeLe: null });
  if (projets.length) raisons.push(`porteur de ${projets.length} projet(s) en cours (${projets.map((p) => p.code).join(", ")})`);
  const programmes = await repos.programmes.lister({ directeurId: u.id });
  if (programmes.length) raisons.push(`directeur de ${programmes.length} programme(s)`);
  const taches = (await repos.taches.lister({ assigneIds: u.id })).filter((t) => t.statut !== StatutTache.TERMINEE);
  if (taches.length) raisons.push(`assigné(e) à ${taches.length} tâche(s) ouverte(s)`);
  return raisons;
}

export async function modifierUtilisateur(session: Session, id: Id, d: DonneesUtilisateur & { actif: boolean }) {
  verifierAcces(session, "utilisateur.gerer", {});
  const repos = getRepositories();
  const u = await repos.utilisateurs.trouverParId(id);
  if (!u) throw new RegleMetierError("Utilisateur introuvable.");
  if (id === session.utilisateur.id && (d.role !== u.role || !d.actif)) {
    throw new RegleMetierError("Vous ne pouvez pas modifier votre propre rôle ni désactiver votre compte.");
  }
  const donnees = { ...(await verifierDonneesUtilisateur(d, id)), actif: d.actif };
  const sensible = donnees.role !== u.role || donnees.celluleId !== u.celluleId || (!donnees.actif && u.actif);
  if (sensible) {
    const raisons = await engagements(u);
    if (raisons.length) {
      throw new RegleMetierError(`Impossible de changer le rôle, la cellule ou l'accès de ${nomComplet(u)} : ${raisons.join(" ; ")}. Réaffectez d'abord ces éléments.`);
    }
  }
  const diff = difference(u, donnees);
  if (!diff.change) return "Aucune modification.";
  await repos.utilisateurs.modifier(id, donnees);
  await journaliser(session, { action: "utilisateur.modifier", entiteType: TypeEntite.UTILISATEUR, entiteId: id, avant: diff.avant, apres: diff.apres });
  return `${nomComplet({ ...u, ...donnees })} : modifications enregistrées.`;
}

// --- Référentiels ----------------------------------------------------------------------

export type TypeReferentiel = "cellules" | "typesLivrable" | "categoriesBudget";
export const LIBELLE_REFERENTIEL: Record<TypeReferentiel, string> = {
  cellules: "Cellules",
  typesLivrable: "Types de livrable",
  categoriesBudget: "Catégories budgétaires",
};

export async function listerReferentiels(session: Session) {
  verifierAcces(session, "referentiel.gerer", {});
  const repos = getRepositories();
  const [cellules, typesLivrable, categoriesBudget] = await Promise.all([
    repos.cellules.lister(undefined, { trierPar: "code" }),
    repos.typesLivrable.lister(undefined, { trierPar: "code" }),
    repos.categoriesBudget.lister(undefined, { trierPar: "code" }),
  ]);
  return { cellules, typesLivrable, categoriesBudget };
}

export async function enregistrerReferentiel(
  session: Session,
  type: TypeReferentiel,
  d: { id: Id | null; code: string; libelle: string; description: string; actif: boolean },
) {
  verifierAcces(session, "referentiel.gerer", {});
  const repos = getRepositories();
  const repo = repos[type] as unknown as {
    lister(f?: object): Promise<{ id: Id; code: string; actif: boolean }[]>;
    trouverParId(id: Id): Promise<({ id: Id; actif: boolean } & Record<string, unknown>) | null>;
    creer(x: object): Promise<{ id: Id }>;
    modifier(id: Id, x: object): Promise<unknown>;
  };
  const code = d.code.trim().toUpperCase();
  if ((await repo.lister({ code })).some((x) => x.id !== d.id)) throw new RegleMetierError(`Le code ${code} existe déjà.`);
  const valeurs = { code, libelle: d.libelle, actif: d.actif, ...(type === "typesLivrable" ? { description: d.description } : {}) };

  if (!d.id) {
    const x = await repo.creer(valeurs);
    await journaliser(session, { action: `referentiel.${type}.creer`, entiteType: TypeEntite.REFERENTIEL, entiteId: x.id, apres: valeurs });
    return "Élément ajouté.";
  }
  const avant = await repo.trouverParId(d.id);
  if (!avant) throw new RegleMetierError("Élément introuvable.");
  if (type === "cellules" && avant.actif && !d.actif) {
    const n = await repos.utilisateurs.compter({ celluleId: d.id, actif: true });
    if (n) throw new RegleMetierError(`Cette cellule compte encore ${n} utilisateur(s) actif(s) : rattachez-les d'abord à une autre cellule.`);
  }
  const diff = difference(avant, valeurs);
  if (!diff.change) return "Aucune modification.";
  await repo.modifier(d.id, valeurs);
  await journaliser(session, { action: `referentiel.${type}.modifier`, entiteType: TypeEntite.REFERENTIEL, entiteId: d.id, avant: diff.avant, apres: diff.apres });
  return d.actif ? "Élément enregistré." : "Élément désactivé : il n'est plus proposé, l'historique est conservé.";
}

// --- Modèles de projet -----------------------------------------------------------------

export interface ModeleVue {
  id: Id;
  code: string;
  nom: string;
  description: string;
  actif: boolean;
  projets: number;
  lots: string[];
  jalons: string[];
  gates: { phase: Phase; exigences: string[] }[];
}

function decrireGate(g: ExigencesGate, types: Map<Id, string>): string[] {
  return [
    ...g.champsObligatoires.map((c) => `Champ obligatoire : ${c}`),
    ...g.checklist.map((c) => `Checklist : ${c.libelle}`),
    ...g.typesLivrablesRequis.map((t) => `Livrable validé : ${types.get(t) ?? t}`),
    ...(g.auMoinsUnLot ? ["Au moins un lot"] : []),
    ...(g.auMoinsUnJalonCle ? ["Au moins un jalon clé"] : []),
    ...(g.budgetVentile ? ["Budget ventilé"] : []),
    ...(g.risquesIdentifies ? ["Risques identifiés"] : []),
    ...(g.ressourcesAffectees ? ["Ressources affectées"] : []),
    ...(g.actionsCloses ? ["Actions closes"] : []),
    ...(g.toutesTachesTerminees ? ["Tâches terminées"] : []),
  ];
}

export async function listerModeles(session: Session): Promise<ModeleVue[]> {
  verifierAcces(session, "modele.gerer", {});
  const repos = getRepositories();
  const [modeles, types, projets] = await Promise.all([repos.modelesProjet.lister(undefined, { trierPar: "nom" }), repos.typesLivrable.lister(), repos.projets.lister({ supprimeLe: null })]);
  const t = new Map(types.map((x) => [x.id, x.libelle]));
  return modeles.map((m) => ({
    id: m.id,
    code: m.code,
    nom: m.nom,
    description: m.description,
    actif: m.actif,
    projets: projets.filter((p) => p.modeleId === m.id).length,
    lots: m.lotsParDefaut.map((l) => `${l.code} · ${l.nom}`),
    jalons: m.jalonsParDefaut.map((j) => `${j.nom}${j.estCle ? " (clé)" : ""} : J+${j.decalageJours}`),
    gates: ORDRE_PHASES.map((ph) => ({ phase: ph, exigences: decrireGate(m.gates[ph], t) })),
  }));
}

export async function changerActivationModele(session: Session, id: Id, actif: boolean) {
  verifierAcces(session, "modele.gerer", {});
  const repos = getRepositories();
  const m = await repos.modelesProjet.trouverParId(id);
  if (!m) throw new RegleMetierError("Modèle introuvable.");
  if (!actif && (await repos.modelesProjet.compter({ actif: true })) <= 1 && m.actif) {
    throw new RegleMetierError("Au moins un modèle doit rester actif : c'est la seule voie de création de projet.");
  }
  await repos.modelesProjet.modifier(id, { actif });
  await journaliser(session, { action: "modele.activation", entiteType: TypeEntite.MODELE_PROJET, entiteId: id, avant: { actif: m.actif }, apres: { actif } });
}

// --- Suppression logique d'un projet (admin uniquement) -----------------------------------

export async function supprimerProjet(session: Session, projetId: Id, motif: string) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "projet.supprimer", { projetId, programmeId: projet.programmeId, celluleId: projet.celluleId });
  if (motif.trim().length < 10) throw new RegleMetierError("Indiquez le motif de la suppression (au moins 10 caractères).");
  const maintenant = new Date().toISOString();
  await getRepositories().projets.modifier(projetId, { supprimeLe: maintenant, supprimeParId: session.utilisateur.id });
  await journaliser(session, { action: "projet.supprimer", entiteType: TypeEntite.PROJET, entiteId: projetId, projet, avant: { supprimeLe: null }, apres: { supprimeLe: maintenant, motif } });
}
