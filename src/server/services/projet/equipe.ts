import "server-only";
import {
  LIBELLE_ROLE,
  Role,
  StatutBrancheAdmin,
  StatutBrancheEssais,
  StatutTache,
  TAUX_ALLOCATION_MAX,
  TypeEntite,
  TypeNotification,
  estPointNonRetourFinancement,
  peutExercer,
  type Id,
} from "@/domain";
import { ajouterJours, aujourdhuiISO } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import { projetsVisiblesPour } from "@/server/access/perimetre";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { journaliser } from "../audit";
import { HORS_PERIMETRE, nomComplet } from "../commun";
import { RegleMetierError } from "../erreurs";
import { notifier } from "../notifications";
import type { ResumeParcours } from "../projets";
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

const ROLES_CELLULE: Role[] = [Role.MEMBRE_CELLULE, Role.SUIVEUR_PROJET, Role.CHEF_CELLULE];

const estActive = (a: { dateDebut: string; dateFin: string | null }, jour: string) =>
  a.dateDebut <= jour && (a.dateFin === null || a.dateFin >= jour);

export async function obtenirEquipe(session: Session, projetId: Id) {
  const projet = await projetAutorise(session, projetId, "ressource.lire");
  const repos = getRepositories();
  const jour = aujourdhuiISO();
  const affectations = (await repos.affectations.lister({ projetId })).filter((a) => estActive(a, jour));
  const userIds = affectations.map((a) => a.utilisateurId);

  const [users, cellules, toutesAffectations, taches, temps, membresCellule, suiveur, porteur] = await Promise.all([
    repos.utilisateurs.lister({ id: userIds }),
    repos.cellules.lister(),
    repos.affectations.lister({ utilisateurId: userIds }),
    repos.taches.lister({ projetId }),
    repos.saisiesTemps.lister({ projetId, utilisateurId: userIds }),
    repos.utilisateurs.lister({ role: ROLES_CELLULE, celluleId: projet.celluleId, actif: true }, { trierPar: "nom" }),
    repos.utilisateurs.trouverParId(projet.suiveurId),
    projet.porteurId ? repos.utilisateurs.trouverParId(projet.porteurId) : Promise.resolve(null),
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
    .filter((u) => !dejaAffectes.has(u.id) && u.id !== projet.suiveurId)
    .map((u) => ({ id: u.id, nom: nomComplet(u), cellule: libelleCellule, role: LIBELLE_ROLE[u.role] }));
  const candidatsSuiveur = membresCellule
    .filter((u) => u.id !== projet.suiveurId)
    .map((u) => ({ id: u.id, nom: nomComplet(u), role: LIBELLE_ROLE[u.role] }));

  return {
    suiveur: { id: projet.suiveurId, nom: nomComplet(suiveur), cellule: libelleCellule || "—" },
    porteur: porteur ? { id: porteur.id, nom: nomComplet(porteur) } : null,
    membres,
    candidats,
    candidatsSuiveur,
  };
}

/** Vue Chef de cellule (/cellule/suiveurs) : assigner/changer le suiveur de chaque projet de sa cellule. */
export async function listerProjetsPourAssignationSuiveurs(session: Session) {
  if (!peutExercer(session.contexte, "projet.changerSuiveur")) {
    throw new AccesRefuseError("Votre rôle ne permet pas d'assigner les suiveurs de projet.");
  }
  const repos = getRepositories();
  const projets = await projetsVisiblesPour(repos, session.contexte, "projet.changerSuiveur", { trierPar: "code" });
  const cellIds = [...new Set(projets.map((p) => p.celluleId))];
  const projIds = projets.map((p) => p.id);
  const porteurIds = [...new Set(projets.map((p) => p.porteurId).filter((x): x is Id => !!x))];
  const [cellules, membres, porteurs, parcoursListe] = await Promise.all([
    repos.cellules.lister({ id: cellIds }),
    repos.utilisateurs.lister({ role: ROLES_CELLULE, celluleId: cellIds, actif: true }, { trierPar: "nom" }),
    porteurIds.length ? repos.utilisateurs.lister({ id: porteurIds }) : Promise.resolve([]),
    projIds.length ? repos.parcours.lister({ projetId: projIds }) : Promise.resolve([]),
  ]);
  const cel = new Map(cellules.map((c) => [c.id, c.libelle]));
  const usr = new Map([...membres, ...porteurs].map((u) => [u.id, nomComplet(u)]));
  const parc = new Map(parcoursListe.map((d) => [d.projetId, d]));

  return projets.map((p) => {
    const d = parc.get(p.id);
    const parcours: ResumeParcours = d
      ? {
          stbSoumis: d.stb.soumis,
          cdcStatut: d.cdc.statut,
          statutAdmin: d.statutAdmin,
          statutEssais: d.statutEssais,
          acteEngagementSigne: estPointNonRetourFinancement(d),
          campagneSubjectiveOuverte: d.programmeEssai.campagneSubjectiveStatut === "OUVERTE",
        }
      : {
          stbSoumis: false,
          cdcStatut: "NON_DEMARRE",
          statutAdmin: StatutBrancheAdmin.NON_DEMARREE,
          statutEssais: StatutBrancheEssais.NON_DEMARREE,
          acteEngagementSigne: false,
          campagneSubjectiveOuverte: false,
        };
    return {
      id: p.id,
      code: p.code,
      nom: p.nom,
      parcours,
      statut: p.statut,
      cellule: cel.get(p.celluleId) ?? "—",
      suiveurId: p.suiveurId,
      suiveurNom: usr.get(p.suiveurId) ?? "—",
      porteurNom: p.porteurId ? (usr.get(p.porteurId) ?? "—") : null,
      candidats: membres
        .filter((m) => m.celluleId === p.celluleId)
        .map((m) => ({ id: m.id, nom: nomComplet(m), role: LIBELLE_ROLE[m.role] })),
    };
  });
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
  if (!u || !u.actif || !ROLES_CELLULE.includes(u.role)) throw new RegleMetierError("Seul un membre actif de la cellule peut être affecté.");
  if (u.celluleId !== projet.celluleId) throw new RegleMetierError("Vous ne pouvez affecter que des personnes appartenant à la cellule du projet.");
  if (u.id === projet.suiveurId) throw new RegleMetierError("Le suiveur du projet fait déjà partie du projet.");
  const jour = aujourdhuiISO();
  const existantes = (await repos.affectations.lister({ projetId, utilisateurId: d.utilisateurId })).filter((a) => estActive(a, jour));
  if (existantes.length) throw new RegleMetierError(`${nomComplet(u)} est déjà affecté(e) à ce projet.`);
  const total = (await chargeAutresProjets(d.utilisateurId, null)) + d.tauxAllocation;
  const a = await repos.affectations.creer({ projetId, ...d, dateDebut: jour, dateFin: null });
  await journaliser(session, { action: "ressource.affecter", entiteType: TypeEntite.AFFECTATION, entiteId: a.id, projet, apres: { utilisateur: nomComplet(u), ...d } });
  return `${nomComplet(u)} est affecté(e) au projet.${avertissement(total)}`;
}

export async function changerSuiveurProjet(session: Session, projetId: Id, nouveauSuiveurId: Id): Promise<string> {
  const projet = await projetModifiable(session, projetId, "projet.changerSuiveur");
  const repos = getRepositories();
  const [nouveau, ancien] = await Promise.all([
    repos.utilisateurs.trouverParId(nouveauSuiveurId),
    repos.utilisateurs.trouverParId(projet.suiveurId),
  ]);
  if (!nouveau || !nouveau.actif || !ROLES_CELLULE.includes(nouveau.role)) {
    throw new RegleMetierError("Seul un membre actif de la cellule peut être désigné suiveur.");
  }
  if (nouveau.celluleId !== projet.celluleId) {
    throw new RegleMetierError("Le suiveur doit appartenir à la cellule du projet.");
  }
  if (nouveau.id === projet.suiveurId) return "Cette personne suit déjà ce projet.";

  await repos.projets.modifier(projetId, { suiveurId: nouveau.id });
  await journaliser(session, {
    action: "projet.changerSuiveur",
    entiteType: TypeEntite.PROJET,
    entiteId: projetId,
    projet,
    avant: { suiveurId: projet.suiveurId, suiveur: nomComplet(ancien) },
    apres: { suiveurId: nouveau.id, suiveur: nomComplet(nouveau) },
  });
  await notifier({
    destinataireId: nouveau.id,
    type: TypeNotification.DEMANDE_A_TRAITER,
    titre: `Vous êtes suiveur du projet : ${projet.nom}`,
    message: `${nomComplet(session.utilisateur)} vous a désigné suiveur du projet ${projet.code}.`,
    lien: `/projets/${projetId}`,
  });
  if (projet.suiveurId !== session.utilisateur.id) {
    await notifier({
      destinataireId: projet.suiveurId,
      type: TypeNotification.DEMANDE_TRAITEE,
      titre: `Changement de suiveur : ${projet.nom}`,
      message: `${nomComplet(nouveau)} est désormais suiveur du projet ${projet.code}.`,
      lien: `/projets/${projetId}`,
    });
  }
  return `${nomComplet(nouveau)} est désormais suiveur du projet.`;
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
