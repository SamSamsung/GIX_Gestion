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
    destinataireId: projet.porteurId,
    type: TypeNotification.BLOCAGE_SIGNALE,
    titre: `Blocage signalé sur « ${tache.titre} »`,
    message: `${nomComplet(session.utilisateur)} (${projet.nom}) : ${texte}`,
    lien: `/projets/${projet.id}`,
  });
}
