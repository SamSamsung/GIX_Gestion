import "server-only";
import { StatutBlocage, StatutTache, TypeEntite, TypeNotification, type Id } from "@/domain";
import { getRepositories } from "@/server/data";
import { ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";
import { journaliser } from "./audit";
import { HORS_PERIMETRE, chargerProjet, exigerProjetModifiable, nomComplet } from "./commun";
import { RegleMetierError } from "./erreurs";
import { notifier } from "./notifications";

export const LONGUEUR_MIN_DESCRIPTION_BLOCAGE = 15;

/**
 * Signale un blocage : la tâche passe « Bloquée », le porteur est notifié,
 * l'action est auditée. Le déblocage est fait par le porteur (Vue Projet).
 */
export async function signalerBlocage(session: Session, tacheId: Id, description: string): Promise<void> {
  const repos = getRepositories();
  const tache = await repos.taches.trouverParId(tacheId);
  if (!tache) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await chargerProjet(tache.projetId);
  verifierAcces(session, "blocage.signaler", ressourceProjet(projet, tache.assigneIds));
  exigerProjetModifiable(projet);

  const texte = description.trim();
  if (texte.length < LONGUEUR_MIN_DESCRIPTION_BLOCAGE) {
    throw new RegleMetierError(
      `Décrivez le blocage en au moins ${LONGUEUR_MIN_DESCRIPTION_BLOCAGE} caractères : ce qui bloque, depuis quand, et ce dont vous avez besoin.`,
    );
  }
  if (tache.statut === StatutTache.TERMINEE) throw new RegleMetierError("Une tâche terminée ne peut pas être bloquée.");
  const ouvert = await repos.blocages.compter({ tacheId, statut: StatutBlocage.OUVERT });
  if (ouvert > 0) throw new RegleMetierError("Un blocage est déjà ouvert sur cette tâche.");

  const blocage = await repos.blocages.creer({
    tacheId,
    projetId: projet.id,
    signaleParId: session.utilisateur.id,
    description: texte,
    statut: StatutBlocage.OUVERT,
    resoluParId: null,
    resoluLe: null,
    resolution: null,
  });
  await repos.taches.modifier(tache.id, { statut: StatutTache.BLOQUEE });

  await journaliser(session, {
    action: "blocage.signaler",
    entiteType: TypeEntite.BLOCAGE,
    entiteId: blocage.id,
    projet,
    avant: null,
    apres: { tacheId, description: texte },
  });
  await journaliser(session, {
    action: "tache.mettreAJour",
    entiteType: TypeEntite.TACHE,
    entiteId: tache.id,
    projet,
    avant: { statut: tache.statut },
    apres: { statut: StatutTache.BLOQUEE },
  });
  await notifier({
    destinataireId: projet.suiveurId,
    type: TypeNotification.BLOCAGE_SIGNALE,
    titre: `Blocage signalé sur « ${tache.titre} »`,
    message: `${nomComplet(session.utilisateur)} (${projet.nom}) : ${texte}`,
    lien: `/projets/${projet.id}`,
  });
}

// --- Côté porteur : consultation et résolution ----------------------------------

export async function listerBlocagesOuverts(session: Session, projetId: Id) {
  const repos = getRepositories();
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "blocage.lire", ressourceProjet(projet));
  const blocages = await repos.blocages.lister({ projetId, statut: StatutBlocage.OUVERT }, { trierPar: "creeLe" });
  const [taches, users] = await Promise.all([
    repos.taches.lister({ id: blocages.map((b) => b.tacheId) }),
    repos.utilisateurs.lister({ id: blocages.map((b) => b.signaleParId) }),
  ]);
  const t = new Map(taches.map((x) => [x.id, x.titre]));
  const u = new Map(users.map((x) => [x.id, nomComplet(x)]));
  return blocages.map((b) => ({ ...b, tache: t.get(b.tacheId) ?? "—", signalePar: u.get(b.signaleParId) ?? "—" }));
}

/** Résout un blocage : la tâche repasse « En cours », l'auteur du signalement est prévenu. */
export async function resoudreBlocage(session: Session, blocageId: Id, resolution: string): Promise<void> {
  const repos = getRepositories();
  const blocage = await repos.blocages.trouverParId(blocageId);
  if (!blocage) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await chargerProjet(blocage.projetId);
  verifierAcces(session, "blocage.resoudre", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  if (blocage.statut !== StatutBlocage.OUVERT) throw new RegleMetierError("Ce blocage est déjà résolu.");
  const texte = resolution.trim();
  if (texte.length < 5) throw new RegleMetierError("Indiquez comment le blocage a été levé.");

  await repos.blocages.modifier(blocageId, {
    statut: StatutBlocage.RESOLU,
    resoluParId: session.utilisateur.id,
    resoluLe: new Date().toISOString(),
    resolution: texte,
  });
  const tache = await repos.taches.trouverParId(blocage.tacheId);
  if (tache?.statut === StatutTache.BLOQUEE) {
    await repos.taches.modifier(tache.id, { statut: StatutTache.EN_COURS });
  }
  await journaliser(session, {
    action: "blocage.resoudre",
    entiteType: TypeEntite.BLOCAGE,
    entiteId: blocageId,
    projet,
    avant: { statut: StatutBlocage.OUVERT },
    apres: { statut: StatutBlocage.RESOLU, resolution: texte },
  });
  await notifier({
    destinataireId: blocage.signaleParId,
    type: TypeNotification.BLOCAGE_SIGNALE,
    titre: `Blocage levé : « ${tache?.titre ?? "tâche"} »`,
    message: `${nomComplet(session.utilisateur)} : ${texte}`,
    lien: `/cellule/taches/${blocage.tacheId}`,
  });
}
