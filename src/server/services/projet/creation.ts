import "server-only";
import {
  ORDRE_PHASES,
  Phase,
  Role,
  StatutLivrable,
  StatutProjet,
  TypeEntite,
  TypeNotification,
  autoriser,
  peutExercer,
  type Id,
} from "@/domain";
import { ajouterJours, aujourdhuiISO } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { journaliser } from "../audit";
import { nomComplet } from "../commun";
import { RegleMetierError } from "../erreurs";
import { notifier } from "../notifications";

export interface OptionsCreation {
  modeles: { id: Id; nom: string; description: string; lots: string[]; jalons: string[]; livrables: string[] }[];
  programmes: { id: Id; nom: string; portefeuille: string }[];
  /** Porteur : sa cellule imposée. Directeur : cellules et porteurs au choix. */
  celluleImposee: { id: Id; libelle: string } | null;
  cellules: { id: Id; libelle: string; porteurs: { id: Id; nom: string }[] }[];
}

export async function optionsCreation(session: Session): Promise<OptionsCreation> {
  const { utilisateur, contexte } = session;
  if (!peutExercer(contexte, "projet.creer")) throw new AccesRefuseError("Votre rôle ne permet pas de créer un projet.");
  const repos = getRepositories();
  const [modeles, programmes, portefeuilles, cellules, porteurs, types] = await Promise.all([
    repos.modelesProjet.lister({ actif: true }, { trierPar: "nom" }),
    repos.programmes.lister(undefined, { trierPar: "nom" }),
    repos.portefeuilles.lister(),
    repos.cellules.lister({ actif: true }, { trierPar: "libelle" }),
    repos.utilisateurs.lister({ role: [Role.PORTEUR_PROJET, Role.MEMBRE_CELLULE], actif: true }, { trierPar: "nom" }),
    repos.typesLivrable.lister(),
  ]);
  const ptf = new Map(portefeuilles.map((p) => [p.id, p.nom]));
  const type = new Map(types.map((t) => [t.id, t.libelle]));
  // Programmes proposés : ceux où la création est autorisée par la matrice.
  const programmesOk = programmes.filter((p) =>
    autoriser(contexte, "projet.creer", { programmeId: p.id, celluleId: utilisateur.celluleId }).autorise,
  );
  const celluleUser = cellules.find((c) => c.id === utilisateur.celluleId);
  return {
    modeles: modeles.map((m) => ({
      id: m.id,
      nom: m.nom,
      description: m.description,
      lots: m.lotsParDefaut.map((l) => l.nom),
      jalons: m.jalonsParDefaut.map((j) => j.nom + (j.estCle ? " (clé)" : "")),
      livrables: ORDRE_PHASES.flatMap((ph) => m.gates[ph].typesLivrablesRequis.map((t) => type.get(t) ?? t)),
    })),
    programmes: programmesOk.map((p) => ({ id: p.id, nom: p.nom, portefeuille: ptf.get(p.portefeuilleId) ?? "" })),
    celluleImposee: utilisateur.role === Role.PORTEUR_PROJET && celluleUser ? { id: celluleUser.id, libelle: celluleUser.libelle } : null,
    cellules: cellules.map((c) => ({
      id: c.id,
      libelle: c.libelle,
      porteurs: porteurs.filter((p) => p.celluleId === c.id).map((p) => ({ id: p.id, nom: nomComplet(p) })),
    })),
  };
}

export interface DonneesCreation {
  modeleId: Id;
  programmeId: Id;
  celluleId: Id | null;
  porteurId: Id | null;
  nom: string;
  description: string;
  objectifs: string;
  beneficiaires: string;
}

/**
 * Crée un projet à partir d'un modèle standardisé (seule voie de création).
 * Le projet démarre en Initialisation, avec les lots, jalons et livrables
 * attendus du modèle.
 */
export async function creerProjet(session: Session, d: DonneesCreation): Promise<Id> {
  const { utilisateur, contexte } = session;
  const repos = getRepositories();
  const estPorteur = utilisateur.role === Role.PORTEUR_PROJET;
  const celluleId = estPorteur ? utilisateur.celluleId : d.celluleId;
  const porteurId = estPorteur ? utilisateur.id : d.porteurId;
  if (!celluleId) throw new RegleMetierError("Choisissez la cellule qui portera le projet.");
  if (!porteurId) throw new RegleMetierError("Choisissez le porteur du projet.");

  const decision = autoriser(contexte, "projet.creer", { programmeId: d.programmeId, celluleId });
  if (!decision.autorise) {
    throw new AccesRefuseError(estPorteur ? "Vous ne pouvez créer un projet que dans votre cellule." : decision.raison);
  }
  const [modele, programme, porteur] = await Promise.all([
    repos.modelesProjet.trouverParId(d.modeleId),
    repos.programmes.trouverParId(d.programmeId),
    repos.utilisateurs.trouverParId(porteurId),
  ]);
  if (!modele || !modele.actif) throw new RegleMetierError("Choisissez un modèle de projet actif.");
  if (!programme) throw new RegleMetierError("Programme inconnu.");
  if (!porteur || !porteur.actif || porteur.role === Role.DIRECTEUR_PROGRAMME || porteur.celluleId !== celluleId) {
    throw new RegleMetierError("Le porteur doit être un membre actif de la cellule choisie.");
  }
  const nomPris = await repos.projets.compter({ programmeId: d.programmeId, nom: d.nom, supprimeLe: null });
  if (nomPris) throw new RegleMetierError("Un projet porte déjà ce nom dans ce programme.");

  const numero = (await repos.projets.compter()) + 1;
  const projet = await repos.projets.creer({
    programmeId: d.programmeId,
    modeleId: modele.id,
    code: `PRJ-${String(numero).padStart(3, "0")}`,
    nom: d.nom,
    description: d.description,
    porteurId,
    celluleId,
    phase: Phase.INITIALISATION,
    statut: StatutProjet.ACTIF,
    objectifs: d.objectifs,
    perimetre: "",
    horsPerimetre: "",
    beneficiaires: d.beneficiaires,
    hypothesesContraintes: "",
    dateDebut: null,
    dateFin: null,
    budgetTotal: null,
    reference: null,
    checklist: {},
    derniereMeteo: null,
    derniereMeteoLe: null,
    supprimeLe: null,
    supprimeParId: null,
  });

  const jour = aujourdhuiISO();
  for (const [i, l] of modele.lotsParDefaut.entries()) {
    await repos.lots.creer({ projetId: projet.id, code: l.code, nom: l.nom, description: "", responsableId: null, ordre: i + 1, dateDebut: null, dateFin: null });
  }
  for (const j of modele.jalonsParDefaut) {
    await repos.jalons.creer({ projetId: projet.id, nom: j.nom, datePrevue: ajouterJours(jour, j.decalageJours), dateReelle: null, estCle: j.estCle });
  }
  const types = new Map((await repos.typesLivrable.lister()).map((t) => [t.id, t.libelle]));
  for (const phase of ORDRE_PHASES) {
    for (const typeId of modele.gates[phase].typesLivrablesRequis) {
      await repos.livrables.creer({
        projetId: projet.id, lotId: null, tacheId: null, typeLivrableId: typeId, titre: types.get(typeId) ?? "Livrable",
        requisPourPhase: phase, statut: StatutLivrable.ATTENDU, responsableDepotId: porteurId, validateurId: null, valideLe: null, motifRejet: null,
      });
    }
  }

  await journaliser(session, {
    action: "projet.creer",
    entiteType: TypeEntite.PROJET,
    entiteId: projet.id,
    projet,
    apres: { code: projet.code, nom: projet.nom, modele: modele.nom, programme: programme.nom, porteur: nomComplet(porteur), celluleId },
  });
  const destinataire = estPorteur ? programme.directeurId : porteurId;
  if (destinataire !== utilisateur.id) {
    await notifier({
      destinataireId: destinataire,
      type: TypeNotification.DEMANDE_A_TRAITER,
      titre: `Nouveau projet : ${projet.nom}`,
      message: `${nomComplet(utilisateur)} a créé le projet ${projet.code} dans le programme ${programme.nom}.`,
      lien: `/projets/${projet.id}`,
    });
  }
  return projet.id;
}
