import "server-only";
import { LIBELLE_ROLE, Role, StatutTache, TAUX_ALLOCATION_MAX, TypeEntite, TypeNotification, type Id } from "@/domain";
import { ajouterJours, aujourdhuiISO } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { journaliser } from "../audit";
import { HORS_PERIMETRE, nomComplet } from "../commun";
import { RegleMetierError } from "../erreurs";
import { notifier } from "../notifications";
import { projetAutorise, projetModifiable } from "./acces";

export interface MembreEquipe {
  affectationId: Id;
  utilisateurId: Id;
  nom: string;
  cellule: string | null;
  fonction: string;
  tauxAllocation: number;
  /** Somme des taux de toutes ses affectations actives (tous projets). */
  chargeTotale: number;
  tachesOuvertes: number;
  heures4Semaines: number;
  depuis: string;
}

const estActive = (a: { dateDebut: string; dateFin: string | null }, jour: string) =>
  a.dateDebut <= jour && (a.dateFin === null || a.dateFin >= jour);

export async function obtenirEquipe(session: Session, projetId: Id) {
  const projet = await projetAutorise(session, projetId, "ressource.lire");
  const repos = getRepositories();
  const jour = aujourdhuiISO();
  const affectations = (await repos.affectations.lister({ projetId })).filter((a) => estActive(a, jour));
  const userIds = affectations.map((a) => a.utilisateurId);

  const [users, cellules, toutesAffectations, taches, temps, membresCellule, porteur] = await Promise.all([
    repos.utilisateurs.lister({ id: userIds }),
    repos.cellules.lister(),
    repos.affectations.lister({ utilisateurId: userIds }),
    repos.taches.lister({ projetId }),
    repos.saisiesTemps.lister({ projetId, utilisateurId: userIds }),
    repos.utilisateurs.lister({ role: [Role.MEMBRE_CELLULE, Role.PORTEUR_PROJET], celluleId: projet.celluleId, actif: true }, { trierPar: "nom" }),
    repos.utilisateurs.trouverParId(projet.porteurId),
  ]);
  const cel = new Map(cellules.map((c) => [c.id, c.libelle]));
  const user = new Map(users.map((u) => [u.id, u]));
  const depuis4s = ajouterJours(jour, -28);

  const membres: MembreEquipe[] = affectations.map((a) => {
    const u = user.get(a.utilisateurId);
    return {
      affectationId: a.id,
      utilisateurId: a.utilisateurId,
      nom: nomComplet(u),
      cellule: u?.celluleId ? (cel.get(u.celluleId) ?? null) : null,
      fonction: a.fonction,
      tauxAllocation: a.tauxAllocation,
      chargeTotale: toutesAffectations
        .filter((x) => x.utilisateurId === a.utilisateurId && estActive(x, jour))
        .reduce((s, x) => s + x.tauxAllocation, 0),
      tachesOuvertes: taches.filter((t) => t.assigneIds.includes(a.utilisateurId) && t.statut !== StatutTache.TERMINEE).length,
      heures4Semaines: temps.filter((t) => t.utilisateurId === a.utilisateurId && t.date >= depuis4s).reduce((s, t) => s + t.heures, 0),
      depuis: a.dateDebut,
    };
  });
  membres.sort((a, b) => a.nom.localeCompare(b.nom));

  const dejaAffectes = new Set(userIds);
  const libelleCellule = cel.get(projet.celluleId) ?? "";
  const candidats = membresCellule
    .filter((u) => !dejaAffectes.has(u.id) && u.id !== projet.porteurId)
    .map((u) => ({ id: u.id, nom: nomComplet(u), cellule: libelleCellule, role: LIBELLE_ROLE[u.role] }));
  const candidatsPorteur = membresCellule
    .filter((u) => u.id !== projet.porteurId)
    .map((u) => ({ id: u.id, nom: nomComplet(u), role: LIBELLE_ROLE[u.role] }));

  return {
    porteur: { id: projet.porteurId, nom: nomComplet(porteur), cellule: libelleCellule || "—" },
    membres,
    candidats,
    candidatsPorteur,
  };
}

async function chargeAutresProjets(utilisateurId: Id, saufAffectationId: Id | null) {
  const jour = aujourdhuiISO();
  const affs = await getRepositories().affectations.lister({ utilisateurId });
  return affs.filter((a) => a.id !== saufAffectationId && estActive(a, jour)).reduce((s, a) => s + a.tauxAllocation, 0);
}

const avertissement = (total: number) =>
  total > TAUX_ALLOCATION_MAX ? ` Attention : cette personne est désormais allouée à ${total} % (surallocation).` : "";

export async function affecterRessource(
  session: Session,
  projetId: Id,
  d: { utilisateurId: Id; fonction: string; tauxAllocation: number },
): Promise<string> {
  const projet = await projetModifiable(session, projetId, "ressource.affecter");
  const repos = getRepositories();
  const u = await repos.utilisateurs.trouverParId(d.utilisateurId);
  if (!u || !u.actif || u.role === Role.DIRECTEUR_PROGRAMME) throw new RegleMetierError("Seul un membre actif de la cellule peut être affecté.");
  if (u.celluleId !== projet.celluleId) throw new RegleMetierError("Vous ne pouvez affecter que des personnes appartenant à la cellule du projet.");
  if (u.id === projet.porteurId) throw new RegleMetierError("Le porteur du projet fait déjà partie du projet.");
  const jour = aujourdhuiISO();
  const existantes = (await repos.affectations.lister({ projetId, utilisateurId: d.utilisateurId })).filter((a) => estActive(a, jour));
  if (existantes.length) throw new RegleMetierError(`${nomComplet(u)} est déjà affecté(e) à ce projet.`);
  const total = (await chargeAutresProjets(d.utilisateurId, null)) + d.tauxAllocation;
  const a = await repos.affectations.creer({ projetId, ...d, dateDebut: jour, dateFin: null });
  await journaliser(session, { action: "ressource.affecter", entiteType: TypeEntite.AFFECTATION, entiteId: a.id, projet, apres: { utilisateur: nomComplet(u), ...d } });
  return `${nomComplet(u)} est affecté(e) au projet.${avertissement(total)}`;
}

export async function changerPorteurProjet(session: Session, projetId: Id, nouveauPorteurId: Id): Promise<string> {
  const projet = await projetModifiable(session, projetId, "projet.changerPorteur");
  const repos = getRepositories();
  const [nouveau, ancien] = await Promise.all([
    repos.utilisateurs.trouverParId(nouveauPorteurId),
    repos.utilisateurs.trouverParId(projet.porteurId),
  ]);
  if (!nouveau || !nouveau.actif || nouveau.role === Role.DIRECTEUR_PROGRAMME) {
    throw new RegleMetierError("Seul un membre actif de la cellule peut être désigné porteur.");
  }
  if (nouveau.celluleId !== projet.celluleId) {
    throw new RegleMetierError("Le porteur doit appartenir à la cellule du projet.");
  }
  if (nouveau.id === projet.porteurId) return "Cette personne est déjà porteuse du projet.";

  await repos.projets.modifier(projetId, { porteurId: nouveau.id });
  await journaliser(session, {
    action: "projet.changerPorteur",
    entiteType: TypeEntite.PROJET,
    entiteId: projetId,
    projet,
    avant: { porteurId: projet.porteurId, porteur: nomComplet(ancien) },
    apres: { porteurId: nouveau.id, porteur: nomComplet(nouveau) },
  });
  await notifier({
    destinataireId: nouveau.id,
    type: TypeNotification.DEMANDE_A_TRAITER,
    titre: `Vous êtes porteur du projet : ${projet.nom}`,
    message: `${nomComplet(session.utilisateur)} vous a désigné porteur du projet ${projet.code}.`,
    lien: `/projets/${projetId}`,
  });
  if (projet.porteurId !== session.utilisateur.id) {
    await notifier({
      destinataireId: projet.porteurId,
      type: TypeNotification.DEMANDE_TRAITEE,
      titre: `Changement de porteur : ${projet.nom}`,
      message: `${nomComplet(nouveau)} est désormais porteur du projet ${projet.code}.`,
      lien: `/projets/${projetId}`,
    });
  }
  return `${nomComplet(nouveau)} est désormais porteur du projet.`;
}

export async function modifierAffectation(session: Session, affectationId: Id, d: { fonction: string; tauxAllocation: number }): Promise<string> {
  const repos = getRepositories();
  const a = await repos.affectations.trouverParId(affectationId);
  if (!a) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, a.projetId, "ressource.affecter");
  await repos.affectations.modifier(affectationId, d);
  await journaliser(session, {
    action: "ressource.modifier", entiteType: TypeEntite.AFFECTATION, entiteId: affectationId, projet,
    avant: { fonction: a.fonction, tauxAllocation: a.tauxAllocation }, apres: d,
  });
  const total = (await chargeAutresProjets(a.utilisateurId, affectationId)) + d.tauxAllocation;
  return `Affectation mise à jour.${avertissement(total)}`;
}

/** Fin d'affectation (jamais de suppression : l'historique est conservé). */
export async function retirerRessource(session: Session, affectationId: Id) {
  const repos = getRepositories();
  const a = await repos.affectations.trouverParId(affectationId);
  if (!a) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, a.projetId, "ressource.affecter");
  const ouvertes = (await repos.taches.lister({ projetId: projet.id, assigneIds: a.utilisateurId })).filter(
    (t) => t.statut !== StatutTache.TERMINEE,
  );
  if (ouvertes.length) {
    throw new RegleMetierError(
      `Impossible de retirer cette personne : ${ouvertes.length} tâche(s) ouverte(s) lui sont assignées. Réassignez-les d'abord (onglet Planning).`,
    );
  }
  const hier = ajouterJours(aujourdhuiISO(), -1);
  await repos.affectations.modifier(affectationId, { dateFin: hier < a.dateDebut ? a.dateDebut : hier });
  await journaliser(session, { action: "ressource.retirer", entiteType: TypeEntite.AFFECTATION, entiteId: affectationId, projet, avant: { dateFin: null }, apres: { dateFin: hier } });
}
