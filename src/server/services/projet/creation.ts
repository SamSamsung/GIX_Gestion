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

const PALETTE_COULEURS = ["#4f6df5", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4", "#ef4444"];

export interface OptionsCreation {
  modeles: { id: Id; nom: string; description: string; lots: string[]; jalons: string[]; livrables: string[] }[];
  programmes: { id: Id; nom: string; portefeuille: string }[];
  /** Acteurs cellule : cellule imposée. Chef de département : cellules et suiveurs au choix. */
  celluleImposee: { id: Id; libelle: string } | null;
  peutChoisirSuiveur: boolean;
  suiveurParDefaut: { id: Id; nom: string } | null;
  cellules: { id: Id; libelle: string; suiveurs: { id: Id; nom: string }[] }[];
  porteurs: { id: Id; nom: string }[];
}

export async function optionsCreation(session: Session): Promise<OptionsCreation> {
  const { utilisateur, contexte } = session;
  if (!peutExercer(contexte, "projet.creer")) throw new AccesRefuseError("Votre rôle ne permet pas de créer un projet.");
  const repos = getRepositories();
  const [modeles, programmes, portefeuilles, cellules, utilisateurs, types] = await Promise.all([
    repos.modelesProjet.lister({ actif: true }, { trierPar: "nom" }),
    repos.programmes.lister(undefined, { trierPar: "nom" }),
    repos.portefeuilles.lister(),
    repos.cellules.lister({ actif: true }, { trierPar: "libelle" }),
    repos.utilisateurs.lister({ actif: true }, { trierPar: "nom" }),
    repos.typesLivrable.lister(),
  ]);
  const ptf = new Map(portefeuilles.map((p) => [p.id, p.nom]));
  const type = new Map(types.map((t) => [t.id, t.libelle]));
  const programmesOk = programmes.filter((p) =>
    autoriser(contexte, "projet.creer", { programmeId: p.id, celluleId: utilisateur.celluleId }).autorise,
  );
  const rolesCellule: Role[] = [Role.MEMBRE_CELLULE, Role.SUIVEUR_PROJET, Role.CHEF_CELLULE];
  const membresCellule = utilisateurs.filter((u) => rolesCellule.includes(u.role));
  const porteurs = utilisateurs.filter((u) => u.role === Role.PORTEUR_PROJET);
  const estActeurCellule = utilisateur.role !== Role.CHEF_DEPARTEMENT;
  const celluleUser = cellules.find((c) => c.id === utilisateur.celluleId);
  const peutChoisirSuiveur = peutExercer(contexte, "projet.changerSuiveur");
  let suiveurParDefaut: { id: Id; nom: string } | null = null;
  if (estActeurCellule && celluleUser) {
    const membresCelluleUser = membresCellule.filter((u) => u.celluleId === celluleUser.id);
    const suivDefaut =
      utilisateur.role === Role.SUIVEUR_PROJET || utilisateur.role === Role.CHEF_CELLULE
        ? utilisateur
        : (membresCelluleUser.find((u) => u.role === Role.SUIVEUR_PROJET) ??
          membresCelluleUser.find((u) => u.role === Role.CHEF_CELLULE) ??
          utilisateur);
    suiveurParDefaut = { id: suivDefaut.id, nom: nomComplet(suivDefaut) };
  }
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
    celluleImposee: estActeurCellule && celluleUser ? { id: celluleUser.id, libelle: celluleUser.libelle } : null,
    peutChoisirSuiveur,
    suiveurParDefaut,
    cellules: cellules.map((c) => ({
      id: c.id,
      libelle: c.libelle,
      suiveurs: membresCellule.filter((u) => u.celluleId === c.id).map((u) => ({ id: u.id, nom: nomComplet(u) })),
    })),
    porteurs: porteurs.map((p) => ({ id: p.id, nom: nomComplet(p) })),
  };
}

export interface DonneesCreation {
  modeleId: Id;
  programmeId: Id | null;
  celluleId: Id | null;
  suiveurId: Id | null;
  porteurId?: Id | null;
  nom: string;
  description: string;
  objectifs: string;
  beneficiaires: string;
  couleur?: string;
}

/**
 * Crée un projet à partir d'un modèle standardisé.
 * Le projet démarre en Initialisation, avec les lots, jalons et livrables
 * attendus du modèle.
 */
export async function creerProjet(session: Session, d: DonneesCreation): Promise<Id> {
  const { utilisateur, contexte } = session;
  if (!peutExercer(contexte, "projet.creer")) {
    throw new AccesRefuseError("Votre rôle ne permet pas de créer un projet.");
  }
  const repos = getRepositories();
  const estActeurCellule = utilisateur.role !== Role.CHEF_DEPARTEMENT;
  const celluleId = estActeurCellule ? utilisateur.celluleId : d.celluleId;
  if (!celluleId) throw new RegleMetierError("Choisissez la cellule qui portera le projet.");

  const decision = autoriser(contexte, "projet.creer", { programmeId: d.programmeId, celluleId });
  if (!decision.autorise) {
    throw new AccesRefuseError(estActeurCellule ? "Vous ne pouvez créer un projet que dans votre cellule." : decision.raison);
  }

  const peutChoisirSuiveur = autoriser(contexte, "projet.changerSuiveur", { celluleId }).autorise;
  let suiveurId = d.suiveurId;
  if (peutChoisirSuiveur) {
    if (!suiveurId && estActeurCellule) {
      suiveurId = utilisateur.id;
    }
  } else if (utilisateur.role === Role.SUIVEUR_PROJET) {
    suiveurId = utilisateur.id;
  } else {
    const membresCellule = await repos.utilisateurs.lister({
      role: [Role.MEMBRE_CELLULE, Role.SUIVEUR_PROJET, Role.CHEF_CELLULE],
      celluleId,
      actif: true,
    });
    const suivDefaut =
      membresCellule.find((u) => u.role === Role.SUIVEUR_PROJET) ??
      membresCellule.find((u) => u.role === Role.CHEF_CELLULE) ??
      utilisateur;
    suiveurId = suivDefaut.id;
  }
  if (!suiveurId) throw new RegleMetierError("Choisissez le suiveur du projet.");

  const [modele, programme, suiveur, porteur] = await Promise.all([
    repos.modelesProjet.trouverParId(d.modeleId),
    d.programmeId ? repos.programmes.trouverParId(d.programmeId) : Promise.resolve(null),
    repos.utilisateurs.trouverParId(suiveurId),
    d.porteurId ? repos.utilisateurs.trouverParId(d.porteurId) : Promise.resolve(null),
  ]);
  if (!modele || !modele.actif) throw new RegleMetierError("Choisissez un modèle de projet actif.");
  if (d.programmeId && !programme) throw new RegleMetierError("Programme inconnu.");
  if (
    !suiveur ||
    !suiveur.actif ||
    (suiveur.role !== Role.MEMBRE_CELLULE && suiveur.role !== Role.SUIVEUR_PROJET && suiveur.role !== Role.CHEF_CELLULE) ||
    suiveur.celluleId !== celluleId
  ) {
    throw new RegleMetierError("Le suiveur doit être un membre actif de la cellule choisie.");
  }
  if (d.porteurId && (!porteur || !porteur.actif)) {
    throw new RegleMetierError("Le porteur de projet choisi est introuvable ou inactif.");
  }

  const tousProjets = await repos.projets.lister({ supprimeLe: null });
  if (tousProjets.some((p) => (p.programmeId ?? null) === (d.programmeId ?? null) && p.nom.toLowerCase() === d.nom.trim().toLowerCase())) {
    throw new RegleMetierError("Un projet porte déjà ce nom dans ce programme.");
  }

  const numero = (await repos.projets.compter()) + 1;
  const ordre = Math.max(0, ...tousProjets.map((p) => p.ordre)) + 1;
  const projet = await repos.projets.creer({
    programmeId: d.programmeId || null,
    modeleId: modele.id,
    code: `PRJ-${String(numero).padStart(3, "0")}`,
    nom: d.nom.trim(),
    description: d.description,
    suiveurId: suiveur.id,
    porteurId: porteur?.id ?? utilisateur.id,
    celluleId,
    phase: Phase.INITIALISATION,
    statut: StatutProjet.ACTIF,
    couleur: d.couleur || PALETTE_COULEURS[(numero - 1) % PALETTE_COULEURS.length]!,
    url: null,
    ordre,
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
    await repos.lots.creer({
      projetId: projet.id, code: l.code, nom: l.nom, description: "", responsableId: null, ordre: i + 1, dateDebut: null, dateFin: null, url: null,
    });
  }
  for (const j of modele.jalonsParDefaut) {
    await repos.jalons.creer({ projetId: projet.id, nom: j.nom, datePrevue: ajouterJours(jour, j.decalageJours), dateReelle: null, estCle: j.estCle });
  }
  const types = new Map((await repos.typesLivrable.lister()).map((t) => [t.id, t.libelle]));
  for (const phase of ORDRE_PHASES) {
    for (const typeId of modele.gates[phase].typesLivrablesRequis) {
      await repos.livrables.creer({
        projetId: projet.id, lotId: null, tacheId: null, typeLivrableId: typeId, titre: types.get(typeId) ?? "Livrable",
        requisPourPhase: phase, statut: StatutLivrable.ATTENDU, responsableDepotId: suiveur.id, validateurId: null, valideLe: null, motifRejet: null,
      });
    }
  }

  await journaliser(session, {
    action: "projet.creer",
    entiteType: TypeEntite.PROJET,
    entiteId: projet.id,
    projet,
    apres: { code: projet.code, nom: projet.nom, modele: modele.nom, programme: programme?.nom ?? "Hors programme", suiveur: nomComplet(suiveur), celluleId },
  });
  const destinataires = new Set<Id>();
  if (suiveur.id !== utilisateur.id) destinataires.add(suiveur.id);
  if (programme && programme.chefDepartementId !== utilisateur.id) destinataires.add(programme.chefDepartementId);
  for (const dest of destinataires) {
    await notifier({
      destinataireId: dest,
      type: TypeNotification.DEMANDE_A_TRAITER,
      titre: `Nouveau projet : ${projet.nom}`,
      message: `${nomComplet(utilisateur)} a créé le projet ${projet.code}${programme ? ` dans ${programme.nom}` : ""}.`,
      lien: `/projets/${projet.id}`,
    });
  }
  return projet.id;
}
