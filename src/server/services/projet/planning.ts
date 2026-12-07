import "server-only";
import {
  StatutTache,
  TypeEntite,
  TypeNotification,
  referenceFigee,
  type Id,
  type Jalon,
  type StatutTache as TStatutTache,
} from "@/domain";
import { aujourdhuiISO } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";
import { ressourceProjet } from "@/server/access/perimetre";
import { difference, journaliser } from "../audit";
import { HORS_PERIMETRE, nomComplet } from "../commun";
import { RegleMetierError } from "../erreurs";
import { notifier } from "../notifications";
import { projetAutorise, projetModifiable } from "./acces";

export interface TachePlanning {
  id: Id;
  titre: string;
  statut: TStatutTache;
  avancement: number;
  dateDebut: string | null;
  dateEcheance: string | null;
  chargeEstimeeHeures: number | null;
  assignes: { id: Id; nom: string }[];
  enRetard: boolean;
}

export interface PlanningVue {
  dateDebut: string | null;
  dateFin: string | null;
  lots: { id: Id; code: string; nom: string; responsable: string | null; taches: TachePlanning[] }[];
  jalons: (Jalon & { verrouille: boolean })[];
  membres: { id: Id; nom: string }[];
  referenceFigee: boolean;
}

/** Personnes assignables : affectées au projet (affectation active) + suiveur. */
async function personnesAssignables(projetId: Id, suiveurId: Id) {
  const repos = getRepositories();
  const aujourdhui = aujourdhuiISO();
  const affectations = (await repos.affectations.lister({ projetId })).filter(
    (a) => a.dateDebut <= aujourdhui && (a.dateFin === null || a.dateFin >= aujourdhui),
  );
  const ids = [...new Set([suiveurId, ...affectations.map((a) => a.utilisateurId)])];
  const users = await repos.utilisateurs.lister({ id: ids, actif: true }, { trierPar: "nom" });
  return users.map((u) => ({ id: u.id, nom: nomComplet(u) }));
}

export async function obtenirPlanning(session: Session, projetId: Id): Promise<PlanningVue> {
  const projet = await projetAutorise(session, projetId, "planning.lire");
  const repos = getRepositories();
  const [lots, taches, jalons, membres] = await Promise.all([
    repos.lots.lister({ projetId }, { trierPar: "ordre" }),
    repos.taches.lister({ projetId }, { trierPar: "dateDebut" }),
    repos.jalons.lister({ projetId }, { trierPar: "datePrevue" }),
    personnesAssignables(projetId, projet.suiveurId),
  ]);
  const ids = [...new Set([...taches.flatMap((t) => t.assigneIds), ...lots.map((l) => l.responsableId).filter((x): x is Id => !!x)])];
  const users = new Map((await repos.utilisateurs.lister({ id: ids })).map((u) => [u.id, nomComplet(u)]));
  const aujourdhui = aujourdhuiISO();
  const figee = referenceFigee(projet);

  const mapTache = (t: (typeof taches)[number]): TachePlanning => ({
    id: t.id,
    titre: t.titre,
    statut: t.statut,
    avancement: t.avancement,
    dateDebut: t.dateDebut,
    dateEcheance: t.dateEcheance,
    chargeEstimeeHeures: t.chargeEstimeeHeures,
    assignes: t.assigneIds.map((id) => ({ id, nom: users.get(id) ?? "—" })),
    enRetard: !!t.dateEcheance && t.dateEcheance < aujourdhui && t.statut !== StatutTache.TERMINEE,
  });

  const lotsVues = lots.map((l) => ({
    id: l.id,
    code: l.code,
    nom: l.nom,
    responsable: l.responsableId ? (users.get(l.responsableId) ?? null) : null,
    taches: taches.filter((t) => t.lotId === l.id).map(mapTache),
  }));
  const sansLot = taches.filter((t) => !t.lotId || !lots.some((l) => l.id === t.lotId));
  if (sansLot.length > 0) {
    lotsVues.push({
      id: "sans-lot",
      code: "—",
      nom: "Tâches sans lot",
      responsable: null,
      taches: sansLot.map(mapTache),
    });
  }

  return {
    dateDebut: projet.dateDebut,
    dateFin: projet.dateFin,
    referenceFigee: figee,
    membres,
    lots: lotsVues,
    jalons: jalons.map((j) => ({ ...j, verrouille: figee && j.estCle })),
  };
}

// --- Lots ------------------------------------------------------------------------

export async function creerLot(session: Session, projetId: Id, d: { nom: string; responsableId: Id | null }) {
  const projet = await projetModifiable(session, projetId, "planning.modifier");
  const repos = getRepositories();
  const lots = await repos.lots.lister({ projetId });
  const lot = await repos.lots.creer({
    projetId,
    code: `L${lots.length + 1}`,
    nom: d.nom,
    description: "",
    responsableId: d.responsableId,
    ordre: Math.max(0, ...lots.map((l) => l.ordre)) + 1,
    dateDebut: null,
    dateFin: null,
    url: null,
  });
  await journaliser(session, { action: "lot.creer", entiteType: TypeEntite.LOT, entiteId: lot.id, projet, apres: { nom: lot.nom } });
}

// --- Tâches ----------------------------------------------------------------------

export interface DonneesTache {
  lotId: Id | null;
  titre: string;
  description: string;
  dateDebut: string | null;
  dateEcheance: string | null;
  chargeEstimeeHeures: number | null;
  assigneIds: Id[];
}

async function verifierDonneesTache(projetId: Id, suiveurId: Id, d: DonneesTache) {
  if (d.lotId) {
    const lot = await getRepositories().lots.trouverParId(d.lotId);
    if (!lot || lot.projetId !== projetId) throw new RegleMetierError("Le lot choisi n'appartient pas à ce projet.");
  }
  if (d.dateDebut && d.dateEcheance && d.dateEcheance < d.dateDebut) {
    throw new RegleMetierError("L'échéance doit être postérieure à la date de début.");
  }
  const assignables = new Set((await personnesAssignables(projetId, suiveurId)).map((m) => m.id));
  const intrus = d.assigneIds.filter((id) => !assignables.has(id));
  if (intrus.length) throw new RegleMetierError("On ne peut assigner que des personnes affectées au projet (onglet Équipe).");
}

async function notifierAssignes(session: Session, ids: Id[], titre: string, projetNom: string, tacheId: Id) {
  for (const id of ids.filter((x) => x !== session.utilisateur.id)) {
    await notifier({
      destinataireId: id,
      type: TypeNotification.TACHE_AFFECTEE,
      titre: `Nouvelle tâche : « ${titre} »`,
      message: `${nomComplet(session.utilisateur)} vous a assigné une tâche sur ${projetNom}.`,
      lien: `/cellule/taches/${tacheId}`,
    });
  }
}

export async function creerTache(session: Session, projetId: Id, d: DonneesTache) {
  const projet = await projetModifiable(session, projetId, "tache.creer");
  if (d.assigneIds.length) verifierAcces(session, "tache.affecter", ressourceProjet(projet));
  await verifierDonneesTache(projetId, projet.suiveurId, d);
  const repos = getRepositories();
  const tache = await repos.taches.creer({
    ...d,
    projetId,
    statut: StatutTache.A_FAIRE,
    avancement: 0,
    budgetAlloue: null,
    couleur: null,
    url: null,
    estJalon: false,
    dependances: [],
    ordreKanban: await repos.taches.compter({ projetId }),
  });
  await journaliser(session, { action: "tache.creer", entiteType: TypeEntite.TACHE, entiteId: tache.id, projet, apres: { ...d } });
  await notifierAssignes(session, d.assigneIds, d.titre, projet.nom, tache.id);
}

export async function obtenirTachePourEdition(session: Session, tacheId: Id) {
  const tache = await getRepositories().taches.trouverParId(tacheId);
  if (!tache) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetAutorise(session, tache.projetId, "planning.modifier");
  const [lots, membres] = await Promise.all([
    getRepositories().lots.lister({ projetId: projet.id }, { trierPar: "ordre" }),
    personnesAssignables(projet.id, projet.suiveurId),
  ]);
  return { tache, projet, lots, membres };
}

export async function modifierTache(session: Session, tacheId: Id, d: DonneesTache) {
  const repos = getRepositories();
  const tache = await repos.taches.trouverParId(tacheId);
  if (!tache) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, tache.projetId, "planning.modifier");
  const assignationChange = JSON.stringify([...d.assigneIds].sort()) !== JSON.stringify([...tache.assigneIds].sort());
  if (assignationChange) verifierAcces(session, "tache.affecter", ressourceProjet(projet));
  await verifierDonneesTache(projet.id, projet.suiveurId, d);
  const diff = difference(tache, d);
  if (!diff.change) return;
  await repos.taches.modifier(tacheId, d);
  await journaliser(session, { action: "tache.modifier", entiteType: TypeEntite.TACHE, entiteId: tacheId, projet, avant: diff.avant, apres: diff.apres });
  const nouveaux = d.assigneIds.filter((id) => !tache.assigneIds.includes(id));
  await notifierAssignes(session, nouveaux, d.titre, projet.nom, tacheId);
}

export async function supprimerTache(session: Session, tacheId: Id) {
  const repos = getRepositories();
  const tache = await repos.taches.trouverParId(tacheId);
  if (!tache) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, tache.projetId, "planning.modifier");
  const [temps, livrables] = await Promise.all([repos.saisiesTemps.compter({ tacheId }), repos.livrables.compter({ tacheId })]);
  if (temps > 0 || livrables > 0) {
    throw new RegleMetierError("Cette tâche a déjà du temps saisi ou des livrables : elle ne peut pas être supprimée. Passez-la plutôt « Terminée ».");
  }
  await repos.taches.supprimer(tacheId);
  await journaliser(session, { action: "tache.supprimer", entiteType: TypeEntite.TACHE, entiteId: tacheId, projet, avant: { titre: tache.titre, lotId: tache.lotId }, apres: null });
}

// --- Jalons ----------------------------------------------------------------------

export async function creerJalon(session: Session, projetId: Id, d: { nom: string; datePrevue: string; estCle: boolean }) {
  const projet = await projetModifiable(session, projetId, "planning.modifier");
  const jalon = await getRepositories().jalons.creer({ projetId, nom: d.nom, datePrevue: d.datePrevue, dateReelle: null, estCle: d.estCle });
  await journaliser(session, { action: "jalon.creer", entiteType: TypeEntite.JALON, entiteId: jalon.id, projet, apres: d });
}

export async function modifierJalon(
  session: Session,
  jalonId: Id,
  d: { nom: string; datePrevue: string; dateReelle: string | null; estCle: boolean },
) {
  const repos = getRepositories();
  const jalon = await repos.jalons.trouverParId(jalonId);
  if (!jalon) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, jalon.projetId, "planning.modifier");
  if (referenceFigee(projet) && jalon.estCle) {
    if (d.datePrevue !== jalon.datePrevue) {
      throw new RegleMetierError(
        "La date prévue d'un jalon clé validé ne se modifie que par une demande de changement (onglet Gouvernance).",
      );
    }
    if (!d.estCle) throw new RegleMetierError("Un jalon clé validé ne peut pas redevenir un jalon simple.");
  }
  if (d.dateReelle && d.dateReelle > aujourdhuiISO()) throw new RegleMetierError("La date réelle ne peut pas être dans le futur.");
  const diff = difference(jalon, d);
  if (!diff.change) return;
  await repos.jalons.modifier(jalonId, d);
  await journaliser(session, { action: "jalon.modifier", entiteType: TypeEntite.JALON, entiteId: jalonId, projet, avant: diff.avant, apres: diff.apres });
}

export async function supprimerJalon(session: Session, jalonId: Id) {
  const repos = getRepositories();
  const jalon = await repos.jalons.trouverParId(jalonId);
  if (!jalon) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, jalon.projetId, "planning.modifier");
  if (referenceFigee(projet) && jalon.estCle) {
    throw new RegleMetierError("Un jalon clé validé ne peut être supprimé que par une demande de changement.");
  }
  await repos.jalons.supprimer(jalonId);
  await journaliser(session, { action: "jalon.supprimer", entiteType: TypeEntite.JALON, entiteId: jalonId, projet, avant: { ...jalon }, apres: null });
}
