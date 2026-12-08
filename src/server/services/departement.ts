import "server-only";
import {
  Phase,
  Role,
  StatutProjet,
  StatutTache,
  TAUX_HORAIRE_DEFAUT_EUROS,
  TypeEntite,
  autoriser,
  peutExercer,
  validerHeures,
  type Centimes,
  type Id,
  type Projet,
} from "@/domain";
import { ajouterJours, aujourdhuiISO } from "@/lib/dates";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";
import { filtreProjets, ressourceProjet } from "@/server/access/perimetre";
import { getRepositories } from "@/server/data";
import { difference, journaliser } from "./audit";
import { chargerProjet, exigerProjetModifiable, nomComplet } from "./commun";
import { RegleMetierError } from "./erreurs";
import { avancementPondere } from "./projet/synthese";

export { TAUX_HORAIRE_DEFAUT_EUROS };

export function safeUrl(u?: string | null): string | null {
  const s = (u ?? "").trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+/.test(s)) return `https://${s}`;
  throw new RegleMetierError("Lien invalide : indiquez une adresse http:// ou https://.");
}

const PALETTE = ["#4f6df5", "#22c58b", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6"];

// -----------------------------------------------------------------------------
// Types exposés à l'interface Vue Chef de département
// -----------------------------------------------------------------------------

export interface ProgrammeDep {
  id: Id;
  code: string;
  nom: string;
  couleur: string;
  url: string | null;
  ordre: number;
  dateDebut: string;
  dateFin: string;
}

export interface ProjetDep {
  id: Id;
  code: string;
  nom: string;
  programmeId: Id | null;
  celluleId: Id;
  celluleNom: string;
  suiveurId: Id;
  suiveurNom: string;
  porteurId: Id | null;
  porteurNom: string | null;
  phase: Phase;
  statut: StatutProjet;
  couleur: string;
  url: string | null;
  ordre: number;
  dateDebut: string | null;
  dateFin: string | null;
  referenceFigee: boolean;
  budgetEuros: number;
  heuresPassees: number;
  budgetConsommeEstimeEuros: number;
  budgetConsommeReelEuros: number;
  budgetAlloueEuros: number;
  tachesTotal: number;
  tachesTerminees: number;
  avancement: number;
}

export interface LotDep {
  id: Id;
  projetId: Id;
  code: string;
  nom: string;
  ordre: number;
  url: string | null;
}

export interface TacheDep {
  id: Id;
  projetId: Id;
  lotId: Id | null;
  titre: string;
  description: string;
  statut: StatutTache;
  avancement: number;
  dateDebut: string | null;
  dateEcheance: string | null;
  chargeEstimeeHeures: number | null;
  budgetAlloueEuros: number;
  couleur: string | null;
  url: string | null;
  estJalon: boolean;
  heuresPassees: number;
  ordreKanban: number;
}

export interface SaisieTempsDep {
  id: Id;
  tacheId: Id;
  projetId: Id;
  tacheTitre: string;
  tacheUrl: string | null;
  lotNom: string | null;
  projetNom: string;
  utilisateurId: Id;
  utilisateurNom: string;
  date: string;
  heures: number;
  commentaire: string;
}

export interface JalonDep {
  id: Id;
  projetId: Id;
  nom: string;
  datePrevue: string;
  atteint: boolean;
  estCle: boolean;
}

export interface DonneesDepartement {
  programmes: ProgrammeDep[];
  projets: ProjetDep[];
  lots: LotDep[];
  taches: TacheDep[];
  jalons: JalonDep[];
  saisiesTemps: SaisieTempsDep[];
  cellules: { id: Id; libelle: string }[];
  peutEditer: boolean;
}

export async function obtenirDonneesDepartement(session: Session): Promise<DonneesDepartement> {
  if (!peutExercer(session.contexte, "tableauBord.lire") && !peutExercer(session.contexte, "roadmap.lire")) {
    throw new AccesRefuseError("Votre rôle ne permet pas d'accéder à cette vue.");
  }
  const repos = getRepositories();
  const projets = await repos.projets.lister(filtreProjets(session.contexte, "projet.lire"), { trierPar: "ordre" });
  const ids = projets.map((p) => p.id);
  const [programmes, lots, taches, jalons, saisies, lignesBudget, cellules, utilisateurs] = await Promise.all([
    repos.programmes.lister(undefined, { trierPar: "ordre" }),
    ids.length ? repos.lots.lister({ projetId: ids }, { trierPar: "ordre" }) : Promise.resolve([]),
    ids.length ? repos.taches.lister({ projetId: ids }, { trierPar: "ordreKanban" }) : Promise.resolve([]),
    ids.length ? repos.jalons.lister({ projetId: ids }, { trierPar: "datePrevue" }) : Promise.resolve([]),
    ids.length ? repos.saisiesTemps.lister({ projetId: ids }, { trierPar: "date", ordre: "desc" }) : Promise.resolve([]),
    ids.length ? repos.lignesBudget.lister({ projetId: ids }) : Promise.resolve([]),
    repos.cellules.lister({ actif: true }, { trierPar: "libelle" }),
    repos.utilisateurs.lister(),
  ]);

  const celMap = new Map(cellules.map((c) => [c.id, c.libelle]));
  const usrMap = new Map(utilisateurs.map((u) => [u.id, nomComplet(u)]));
  const lotMap = new Map(lots.map((l) => [l.id, l]));
  const projMap = new Map(projets.map((p) => [p.id, p]));
  const tacheMap = new Map(taches.map((t) => [t.id, t]));

  const heuresParTache = new Map<Id, number>();
  const heuresParProjet = new Map<Id, number>();
  for (const s of saisies) {
    heuresParTache.set(s.tacheId, (heuresParTache.get(s.tacheId) ?? 0) + s.heures);
    heuresParProjet.set(s.projetId, (heuresParProjet.get(s.projetId) ?? 0) + s.heures);
  }

  return {
    peutEditer: autoriser(session.contexte, "programme.gerer", {}).autorise,
    cellules: cellules.map((c) => ({ id: c.id, libelle: c.libelle })),
    programmes: programmes.map((g) => ({
      id: g.id,
      code: g.code,
      nom: g.nom,
      couleur: g.couleur,
      url: g.url,
      ordre: g.ordre,
      dateDebut: g.dateDebut,
      dateFin: g.dateFin,
    })),
    projets: projets.map((p) => {
      const pts = taches.filter((t) => t.projetId === p.id);
      const hp = heuresParProjet.get(p.id) ?? 0;
      const budgetCentimes = p.reference?.budgetTotal ?? p.budgetTotal ?? 0;
      const consommeReel = lignesBudget.filter((l) => l.projetId === p.id).reduce((s, l) => s + l.consomme, 0);
      const alloueTaches = pts.reduce((s, t) => s + (t.budgetAlloue ?? 0), 0);
      return {
        id: p.id,
        code: p.code,
        nom: p.nom,
        programmeId: p.programmeId,
        celluleId: p.celluleId,
        celluleNom: celMap.get(p.celluleId) ?? "—",
        suiveurId: p.suiveurId,
        suiveurNom: usrMap.get(p.suiveurId) ?? "—",
        porteurId: p.porteurId,
        porteurNom: p.porteurId ? (usrMap.get(p.porteurId) ?? "—") : null,
        phase: p.phase,
        statut: p.statut,
        couleur: p.couleur,
        url: p.url,
        ordre: p.ordre,
        dateDebut: p.reference?.dateDebut ?? p.dateDebut,
        dateFin: p.reference?.dateFin ?? p.dateFin,
        referenceFigee: p.reference !== null,
        budgetEuros: Math.round(budgetCentimes / 100),
        heuresPassees: hp,
        budgetConsommeEstimeEuros: Math.round(hp * TAUX_HORAIRE_DEFAUT_EUROS),
        budgetConsommeReelEuros: Math.round(consommeReel / 100),
        budgetAlloueEuros: Math.round(alloueTaches / 100),
        tachesTotal: pts.length,
        tachesTerminees: pts.filter((t) => t.statut === StatutTache.TERMINEE).length,
        avancement: avancementPondere(pts),
      };
    }),
    lots: lots.map((l) => ({
      id: l.id,
      projetId: l.projetId,
      code: l.code,
      nom: l.nom,
      ordre: l.ordre,
      url: l.url,
    })),
    taches: taches.map((t) => ({
      id: t.id,
      projetId: t.projetId,
      lotId: t.lotId,
      titre: t.titre,
      description: t.description,
      statut: t.statut,
      avancement: t.avancement,
      dateDebut: t.dateDebut,
      dateEcheance: t.dateEcheance,
      chargeEstimeeHeures: t.chargeEstimeeHeures,
      budgetAlloueEuros: t.budgetAlloue ? Math.round(t.budgetAlloue / 100) : 0,
      couleur: t.couleur,
      url: t.url,
      estJalon: t.estJalon,
      heuresPassees: heuresParTache.get(t.id) ?? 0,
      ordreKanban: t.ordreKanban,
    })),
    jalons: jalons.map((j) => ({
      id: j.id,
      projetId: j.projetId,
      nom: j.nom,
      datePrevue: j.datePrevue,
      atteint: !!j.dateReelle,
      estCle: j.estCle,
    })),
    saisiesTemps: saisies.map((s) => {
      const t = tacheMap.get(s.tacheId);
      const l = t?.lotId ? lotMap.get(t.lotId) : undefined;
      const p = projMap.get(s.projetId);
      return {
        id: s.id,
        tacheId: s.tacheId,
        projetId: s.projetId,
        tacheTitre: t?.titre ?? "—",
        tacheUrl: t?.url ?? null,
        lotNom: l?.nom ?? null,
        projetNom: p?.nom ?? "—",
        utilisateurId: s.utilisateurId,
        utilisateurNom: usrMap.get(s.utilisateurId) ?? "—",
        date: s.date,
        heures: s.heures,
        commentaire: s.commentaire,
      };
    }),
  };
}

// -----------------------------------------------------------------------------
// Programmes
// -----------------------------------------------------------------------------

export async function creerProgramme(session: Session, d: { nom: string; couleur?: string | null; url?: string | null }): Promise<Id> {
  verifierAcces(session, "programme.gerer", {});
  const repos = getRepositories();
  const nom = d.nom.trim();
  if (nom.length < 2) throw new RegleMetierError("Donnez un nom au programme.");
  const [existants, portefeuilles] = await Promise.all([repos.programmes.lister(), repos.portefeuilles.lister()]);
  let portefeuilleId = portefeuilles[0]?.id;
  if (!portefeuilleId) {
    const ptf = await repos.portefeuilles.creer({ code: "PTF-1", nom: "Portefeuille principal", description: "" });
    portefeuilleId = ptf.id;
  }
  const debut = aujourdhuiISO();
  const fin = ajouterJours(debut, 365);
  const ordre = Math.max(0, ...existants.map((g) => g.ordre)) + 1;
  const code = `PRG-${String(existants.length + 1).padStart(2, "0")}`;
  const prg = await repos.programmes.creer({
    portefeuilleId,
    code,
    nom,
    description: "",
    chefDepartementId: session.utilisateur.id,
    couleur: d.couleur || PALETTE[existants.length % PALETTE.length]!,
    url: safeUrl(d.url),
    ordre,
    dateDebut: debut,
    dateFin: fin,
  });
  await journaliser(session, { action: "programme.creer", entiteType: TypeEntite.PROGRAMME, entiteId: prg.id, apres: { nom: prg.nom, couleur: prg.couleur } });
  return prg.id;
}

export async function modifierProgramme(session: Session, programmeId: Id, d: { nom?: string; couleur?: string; url?: string | null }) {
  verifierAcces(session, "programme.gerer", { programmeId });
  const repos = getRepositories();
  const prg = await repos.programmes.trouverParId(programmeId);
  if (!prg) throw new RegleMetierError("Programme introuvable.");
  const maj: Partial<typeof prg> = {};
  if (d.nom !== undefined) {
    const nom = d.nom.trim();
    if (nom.length < 2) throw new RegleMetierError("Le nom du programme doit comporter au moins 2 caractères.");
    maj.nom = nom;
  }
  if (d.couleur !== undefined) maj.couleur = d.couleur;
  if (d.url !== undefined) maj.url = safeUrl(d.url);
  const diff = difference(prg, maj);
  if (!diff.change) return;
  await repos.programmes.modifier(programmeId, maj);
  await journaliser(session, { action: "programme.modifier", entiteType: TypeEntite.PROGRAMME, entiteId: programmeId, avant: diff.avant, apres: diff.apres });
}

export async function reordonnerProgramme(session: Session, programmeId: Id, direction: -1 | 1) {
  verifierAcces(session, "programme.gerer", { programmeId });
  const repos = getRepositories();
  const prgs = await repos.programmes.lister(undefined, { trierPar: "ordre" });
  const i = prgs.findIndex((p) => p.id === programmeId);
  if (i < 0) throw new RegleMetierError("Programme introuvable.");
  const j = i + direction;
  if (j < 0 || j >= prgs.length) return;
  const a = prgs[i]!;
  const b = prgs[j]!;
  const ordreA = a.ordre === b.ordre ? i + 1 : a.ordre;
  const ordreB = a.ordre === b.ordre ? j + 1 : b.ordre;
  await Promise.all([
    repos.programmes.modifier(a.id, { ordre: ordreB }),
    repos.programmes.modifier(b.id, { ordre: ordreA }),
  ]);
  await journaliser(session, { action: "programme.reordonner", entiteType: TypeEntite.PROGRAMME, entiteId: a.id, avant: { ordre: ordreA }, apres: { ordre: ordreB } });
}

export async function supprimerProgramme(session: Session, programmeId: Id) {
  verifierAcces(session, "programme.gerer", { programmeId });
  const repos = getRepositories();
  const prg = await repos.programmes.trouverParId(programmeId);
  if (!prg) throw new RegleMetierError("Programme introuvable.");
  const projets = await repos.projets.lister({ programmeId });
  for (const p of projets) {
    await repos.projets.modifier(p.id, { programmeId: null });
  }
  await repos.programmes.supprimer(programmeId);
  await journaliser(session, { action: "programme.supprimer", entiteType: TypeEntite.PROGRAMME, entiteId: programmeId, avant: { nom: prg.nom }, apres: null });
}

// -----------------------------------------------------------------------------
// Projets (création rapide, édition en ligne, réorganisation, suppression logique)
// -----------------------------------------------------------------------------

async function suiveurParDefaut(celluleId: Id, courantId: Id): Promise<Id> {
  const users = await getRepositories().utilisateurs.lister({ celluleId, actif: true });
  const suiveur = users.find((u) => u.role === Role.SUIVEUR_PROJET)
    ?? users.find((u) => u.role === Role.CHEF_CELLULE)
    ?? users.find((u) => u.role === Role.MEMBRE_CELLULE);
  return suiveur?.id ?? courantId;
}

export async function creerProjetRapide(
  session: Session,
  d: { nom: string; budgetEuros?: number | null; couleur?: string | null; programmeId?: Id | null; celluleId?: Id | null; dateDebut?: string | null; dateFin?: string | null },
): Promise<Id> {
  const repos = getRepositories();
  const nom = d.nom.trim();
  if (nom.length < 2) throw new RegleMetierError("Donnez un nom au projet (2 caractères minimum).");

  const cellules = await repos.cellules.lister({ actif: true }, { trierPar: "libelle" });
  const celluleId = d.celluleId || session.utilisateur.celluleId || cellules[0]?.id;
  if (!celluleId) throw new RegleMetierError("Aucune cellule active n'est configurée.");

  verifierAcces(session, "projet.creer", { programmeId: d.programmeId ?? null, celluleId });

  const [modeles, existants, suiveurId] = await Promise.all([
    repos.modelesProjet.lister({ actif: true }),
    repos.projets.lister(),
    suiveurParDefaut(celluleId, session.utilisateur.id),
  ]);
  const modele = modeles[0];
  if (!modele) throw new RegleMetierError("Aucun modèle de projet actif.");
  if (d.dateDebut && d.dateFin && d.dateFin < d.dateDebut) {
    throw new RegleMetierError("La date de fin doit suivre la date de début.");
  }

  const numero = existants.length + 1;
  const actifs = existants.filter((p) => !p.supprimeLe);
  const ordre = Math.max(0, ...actifs.map((p) => p.ordre)) + 1;
  const budgetCentimes: Centimes | null = d.budgetEuros && d.budgetEuros > 0 ? Math.round(d.budgetEuros * 100) : null;
  if (budgetCentimes !== null) {
    verifierAcces(session, "budget.modifier", { programmeId: d.programmeId ?? null, celluleId });
  }

  const projet = await repos.projets.creer({
    programmeId: d.programmeId || null,
    modeleId: modele.id,
    code: `PRJ-${String(numero).padStart(3, "0")}`,
    nom,
    description: "",
    suiveurId,
    porteurId: session.utilisateur.id,
    celluleId,
    phase: Phase.INITIALISATION,
    statut: StatutProjet.ACTIF,
    couleur: d.couleur || PALETTE[(numero - 1) % PALETTE.length]!,
    url: null,
    ordre,
    objectifs: "",
    perimetre: "",
    horsPerimetre: "",
    beneficiaires: "",
    hypothesesContraintes: "",
    dateDebut: d.dateDebut || null,
    dateFin: d.dateFin || null,
    budgetTotal: budgetCentimes,
    reference: null,
    checklist: {},
    derniereMeteo: null,
    derniereMeteoLe: null,
    supprimeLe: null,
    supprimeParId: null,
  });

  for (const [i, l] of modele.lotsParDefaut.entries()) {
    await repos.lots.creer({
      projetId: projet.id, code: l.code, nom: l.nom, description: "", responsableId: null, ordre: i + 1, dateDebut: null, dateFin: null, url: null,
    });
  }
  await journaliser(session, {
    action: "projet.creer",
    entiteType: TypeEntite.PROJET,
    entiteId: projet.id,
    projet,
    apres: { code: projet.code, nom: projet.nom, programmeId: projet.programmeId, celluleId },
  });
  return projet.id;
}

export async function modifierProjetRapide(
  session: Session,
  projetId: Id,
  d: { nom?: string; couleur?: string; url?: string | null; programmeId?: Id | null; dateDebut?: string | null; dateFin?: string | null; budgetEuros?: number | null },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "projet.modifier", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const repos = getRepositories();
  const maj: Partial<Projet> = {};

  if (d.nom !== undefined) {
    const nom = d.nom.trim();
    if (nom.length < 2) throw new RegleMetierError("Le nom du projet doit comporter au moins 2 caractères.");
    maj.nom = nom;
  }
  if (d.couleur !== undefined) maj.couleur = d.couleur;
  if (d.url !== undefined) maj.url = safeUrl(d.url);
  if (d.programmeId !== undefined) {
    if (d.programmeId) {
      const pg = await repos.programmes.trouverParId(d.programmeId);
      if (!pg) throw new RegleMetierError("Programme inconnu.");
    }
    maj.programmeId = d.programmeId || null;
  }

  const nouveauBudget =
    d.budgetEuros !== undefined ? (d.budgetEuros !== null ? Math.round(d.budgetEuros * 100) : null) : undefined;
  if (nouveauBudget !== undefined && nouveauBudget !== projet.budgetTotal) {
    verifierAcces(session, "budget.modifier", ressourceProjet(projet));
  }

  const toucheReference = d.dateDebut !== undefined || d.dateFin !== undefined || d.budgetEuros !== undefined;
  if (toucheReference) {
    if (projet.reference) {
      throw new RegleMetierError("La référence est figée après Cadrage : utilisez une demande de changement dans la fiche projet.");
    }
    const deb = d.dateDebut !== undefined ? d.dateDebut : projet.dateDebut;
    let fin = d.dateFin !== undefined ? d.dateFin : projet.dateFin;
    if (deb && fin && fin < deb) fin = deb;
    if (d.dateDebut !== undefined) maj.dateDebut = deb;
    if (d.dateFin !== undefined || (deb && fin !== projet.dateFin)) maj.dateFin = fin;
    if (nouveauBudget !== undefined) maj.budgetTotal = nouveauBudget;
  }

  const diff = difference(projet, maj);
  if (!diff.change) return;
  await repos.projets.modifier(projetId, maj);
  await journaliser(session, { action: "projet.modifier", entiteType: TypeEntite.PROJET, entiteId: projetId, projet, avant: diff.avant, apres: diff.apres });
}

export async function reordonnerProjet(session: Session, projetId: Id, direction: -1 | 1) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "projet.modifier", ressourceProjet(projet));
  const repos = getRepositories();
  const tous = await repos.projets.lister({ supprimeLe: null }, { trierPar: "ordre" });
  const pairs = tous.filter((p) => (p.programmeId ?? null) === (projet.programmeId ?? null));
  const i = pairs.findIndex((p) => p.id === projetId);
  if (i < 0) return;
  const j = i + direction;
  if (j < 0 || j >= pairs.length) return;
  const a = pairs[i]!;
  const b = pairs[j]!;
  const ordreA = a.ordre === b.ordre ? i + 1 : a.ordre;
  const ordreB = a.ordre === b.ordre ? j + 1 : b.ordre;
  await Promise.all([
    repos.projets.modifier(a.id, { ordre: ordreB }),
    repos.projets.modifier(b.id, { ordre: ordreA }),
  ]);
  await journaliser(session, { action: "projet.reordonner", entiteType: TypeEntite.PROJET, entiteId: a.id, projet, avant: { ordre: ordreA }, apres: { ordre: ordreB } });
}

export async function supprimerProjetRapide(session: Session, projetId: Id) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "projet.supprimer", ressourceProjet(projet));
  const repos = getRepositories();
  const [parcours] = await repos.parcours.lister({ projetId });
  if (parcours && (parcours.statutAdmin === "ACTE_ENGAGEMENT_SIGNE" || parcours.marche.acteEngagementSigne)) {
    throw new RegleMetierError(
      "Impossible de supprimer ce projet : l'acte d'engagement (CCAP signé) marque le point de non-retour sur le financement.",
    );
  }
  const maintenant = new Date().toISOString();
  await repos.projets.modifier(projetId, { supprimeLe: maintenant, supprimeParId: session.utilisateur.id });
  await journaliser(session, {
    action: "projet.supprimer",
    entiteType: TypeEntite.PROJET,
    entiteId: projetId,
    projet,
    avant: { supprimeLe: null },
    apres: { supprimeLe: maintenant, motif: "Suppression depuis le pilotage département" },
  });
}

// -----------------------------------------------------------------------------
// Lots (création, renommage, lien, réaffectation entre projets, suppression)
// -----------------------------------------------------------------------------

export async function creerLotRapide(session: Session, projetId: Id, nom: string, url?: string | null): Promise<Id> {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "planning.modifier", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const propre = nom.trim();
  if (propre.length < 2) throw new RegleMetierError("Donnez un nom au lot.");
  const repos = getRepositories();
  const lots = await repos.lots.lister({ projetId });
  const lot = await repos.lots.creer({
    projetId,
    code: `L${lots.length + 1}`,
    nom: propre,
    description: "",
    responsableId: null,
    ordre: Math.max(0, ...lots.map((l) => l.ordre)) + 1,
    dateDebut: null,
    dateFin: null,
    url: safeUrl(url),
  });
  await journaliser(session, { action: "lot.creer", entiteType: TypeEntite.LOT, entiteId: lot.id, projet, apres: { nom: lot.nom } });
  return lot.id;
}

export async function modifierLotRapide(session: Session, lotId: Id, d: { nom?: string; url?: string | null }) {
  const repos = getRepositories();
  const lot = await repos.lots.trouverParId(lotId);
  if (!lot) throw new RegleMetierError("Lot introuvable.");
  const projet = await chargerProjet(lot.projetId);
  verifierAcces(session, "planning.modifier", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const maj: Partial<typeof lot> = {};
  if (d.nom !== undefined) {
    const nom = d.nom.trim();
    if (nom.length < 2) throw new RegleMetierError("Le nom du lot doit comporter au moins 2 caractères.");
    maj.nom = nom;
  }
  if (d.url !== undefined) maj.url = safeUrl(d.url);
  const diff = difference(lot, maj);
  if (!diff.change) return;
  await repos.lots.modifier(lotId, maj);
  await journaliser(session, { action: "lot.modifier", entiteType: TypeEntite.LOT, entiteId: lotId, projet, avant: diff.avant, apres: diff.apres });
}

/** Réaffecte un lot et toutes ses tâches (plus saisies/blocages/livrables liés) à un autre projet. */
export async function reaffecterLot(session: Session, lotId: Id, nouveauProjetId: Id) {
  const repos = getRepositories();
  const lot = await repos.lots.trouverParId(lotId);
  if (!lot) throw new RegleMetierError("Lot introuvable.");
  if (lot.projetId === nouveauProjetId) return;
  const [source, cible] = await Promise.all([chargerProjet(lot.projetId), chargerProjet(nouveauProjetId)]);
  verifierAcces(session, "planning.modifier", ressourceProjet(source));
  verifierAcces(session, "planning.modifier", ressourceProjet(cible));
  exigerProjetModifiable(source);
  exigerProjetModifiable(cible);

  const [lotsCible, taches] = await Promise.all([
    repos.lots.lister({ projetId: nouveauProjetId }),
    repos.taches.lister({ lotId }),
  ]);
  await repos.lots.modifier(lotId, {
    projetId: nouveauProjetId,
    ordre: Math.max(0, ...lotsCible.map((l) => l.ordre)) + 1,
  });
  for (const t of taches) {
    await repos.taches.modifier(t.id, { projetId: nouveauProjetId });
    const [saisies, blocages, livrables] = await Promise.all([
      repos.saisiesTemps.lister({ tacheId: t.id }),
      repos.blocages.lister({ tacheId: t.id }),
      repos.livrables.lister({ tacheId: t.id }),
    ]);
    for (const s of saisies) await repos.saisiesTemps.modifier(s.id, { projetId: nouveauProjetId });
    for (const b of blocages) await repos.blocages.modifier(b.id, { projetId: nouveauProjetId });
    for (const l of livrables) await repos.livrables.modifier(l.id, { projetId: nouveauProjetId });
  }
  await journaliser(session, {
    action: "lot.reaffecter",
    entiteType: TypeEntite.LOT,
    entiteId: lotId,
    projet: cible,
    avant: { projetId: source.id, taches: taches.length },
    apres: { projetId: cible.id, taches: taches.length },
  });
}

export async function supprimerLotRapide(session: Session, lotId: Id) {
  const repos = getRepositories();
  const lot = await repos.lots.trouverParId(lotId);
  if (!lot) throw new RegleMetierError("Lot introuvable.");
  const projet = await chargerProjet(lot.projetId);
  verifierAcces(session, "planning.modifier", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const taches = await repos.taches.lister({ lotId });
  for (const t of taches) {
    await repos.taches.modifier(t.id, { lotId: null });
  }
  await repos.lots.supprimer(lotId);
  await journaliser(session, { action: "lot.supprimer", entiteType: TypeEntite.LOT, entiteId: lotId, projet, avant: { nom: lot.nom }, apres: null });
}

// -----------------------------------------------------------------------------
// Tâches (création rapide, édition complète modale, kanban drag, timeline drag/resize)
// -----------------------------------------------------------------------------

export async function creerTacheRapide(
  session: Session,
  d: {
    projetId: Id;
    lotId?: Id | null;
    titre: string;
    dateDebut?: string | null;
    dateEcheance?: string | null;
    chargeEstimeeHeures?: number | null;
    budgetAlloueEuros?: number | null;
    couleur?: string | null;
    estJalon?: boolean;
  },
): Promise<Id> {
  const repos = getRepositories();
  const projet = await chargerProjet(d.projetId);
  verifierAcces(session, "tache.creer", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const titre = d.titre.trim();
  if (titre.length < 2) throw new RegleMetierError("Donnez un titre à la tâche (2 caractères minimum).");
  if (d.lotId) {
    const lot = await repos.lots.trouverParId(d.lotId);
    if (!lot || lot.projetId !== d.projetId) throw new RegleMetierError("Le lot choisi n'appartient pas à ce projet.");
  }
  const deb = d.dateDebut || null;
  let fin = d.dateEcheance || null;
  if (d.estJalon && deb && !fin) fin = deb;
  if (deb && fin && fin < deb) fin = deb;
  const budgetAlloue = d.budgetAlloueEuros && d.budgetAlloueEuros > 0 ? Math.round(d.budgetAlloueEuros * 100) : null;
  if (budgetAlloue !== null) {
    verifierAcces(session, "budget.modifier", ressourceProjet(projet));
  }

  const tache = await repos.taches.creer({
    projetId: d.projetId,
    lotId: d.lotId || null,
    titre,
    description: "",
    assigneIds: [],
    statut: StatutTache.A_FAIRE,
    avancement: 0,
    chargeEstimeeHeures: d.chargeEstimeeHeures ?? null,
    budgetAlloue,
    dateDebut: deb,
    dateEcheance: fin,
    couleur: d.couleur || null,
    url: null,
    estJalon: !!d.estJalon,
    dependances: [],
    ordreKanban: await repos.taches.compter({ projetId: d.projetId }),
  });
  await journaliser(session, { action: "tache.creer", entiteType: TypeEntite.TACHE, entiteId: tache.id, projet, apres: { titre: tache.titre, estJalon: tache.estJalon } });
  return tache.id;
}

export async function modifierTacheComplete(
  session: Session,
  tacheId: Id,
  d: {
    titre: string;
    dateDebut: string | null;
    dateEcheance: string | null;
    chargeEstimeeHeures: number | null;
    budgetAlloueEuros: number | null;
    url: string | null;
    couleur: string | null;
    lotId: Id | null;
    estJalon: boolean;
    statut: StatutTache;
  },
) {
  const repos = getRepositories();
  const tache = await repos.taches.trouverParId(tacheId);
  if (!tache) throw new RegleMetierError("Tâche introuvable.");
  const projet = await chargerProjet(tache.projetId);
  verifierAcces(session, "tache.mettreAJour", ressourceProjet(projet, tache.assigneIds));
  verifierAcces(session, "planning.modifier", ressourceProjet(projet));
  exigerProjetModifiable(projet);

  if (d.lotId) {
    const lot = await repos.lots.trouverParId(d.lotId);
    if (!lot || lot.projetId !== projet.id) throw new RegleMetierError("Ce lot n'appartient pas au projet de la tâche.");
  }
  const titre = d.titre.trim();
  if (titre.length < 2) throw new RegleMetierError("Le titre est obligatoire.");
  let fin = d.dateEcheance;
  if (d.dateDebut && fin && fin < d.dateDebut) fin = d.dateDebut;
  if (d.estJalon && d.dateDebut && !fin) fin = d.dateDebut;

  const avancement = d.statut === StatutTache.TERMINEE ? 100 : d.statut === StatutTache.A_FAIRE ? 0 : tache.avancement;
  const budgetAlloue = d.budgetAlloueEuros && d.budgetAlloueEuros > 0 ? Math.round(d.budgetAlloueEuros * 100) : null;
  if (budgetAlloue !== tache.budgetAlloue) {
    verifierAcces(session, "budget.modifier", ressourceProjet(projet));
  }
  const maj = {
    titre,
    dateDebut: d.dateDebut,
    dateEcheance: fin,
    chargeEstimeeHeures: d.chargeEstimeeHeures,
    budgetAlloue,
    url: safeUrl(d.url),
    couleur: d.couleur || null,
    lotId: d.lotId || null,
    estJalon: d.estJalon,
    statut: d.statut,
    avancement,
  };
  const diff = difference(tache, maj);
  if (!diff.change) return;
  await repos.taches.modifier(tacheId, maj);
  await journaliser(session, { action: "tache.modifier", entiteType: TypeEntite.TACHE, entiteId: tacheId, projet, avant: diff.avant, apres: diff.apres });
}

export async function deplacerTacheKanban(session: Session, tacheId: Id, statut: StatutTache) {
  const repos = getRepositories();
  const tache = await repos.taches.trouverParId(tacheId);
  if (!tache) throw new RegleMetierError("Tâche introuvable.");
  const projet = await chargerProjet(tache.projetId);
  verifierAcces(session, "tache.mettreAJour", ressourceProjet(projet, tache.assigneIds));
  exigerProjetModifiable(projet);
  if (tache.statut === statut) return;
  const avancement = statut === StatutTache.TERMINEE ? 100 : statut === StatutTache.A_FAIRE ? 0 : Math.max(10, tache.avancement);
  await repos.taches.modifier(tacheId, { statut, avancement });
  await journaliser(session, {
    action: "tache.mettreAJour",
    entiteType: TypeEntite.TACHE,
    entiteId: tacheId,
    projet,
    avant: { statut: tache.statut, avancement: tache.avancement },
    apres: { statut, avancement },
  });
}

export async function decalerTacheTimeline(session: Session, tacheId: Id, dateDebut: string, dateEcheance: string) {
  const repos = getRepositories();
  const tache = await repos.taches.trouverParId(tacheId);
  if (!tache) throw new RegleMetierError("Tâche introuvable.");
  const projet = await chargerProjet(tache.projetId);
  verifierAcces(session, "planning.modifier", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const fin = tache.estJalon ? dateDebut : dateEcheance < dateDebut ? dateDebut : dateEcheance;
  const diff = difference(tache, { dateDebut, dateEcheance: fin });
  if (!diff.change) return;
  await repos.taches.modifier(tacheId, { dateDebut, dateEcheance: fin });
  await journaliser(session, { action: "tache.modifier", entiteType: TypeEntite.TACHE, entiteId: tacheId, projet, avant: diff.avant, apres: diff.apres });
}

export async function supprimerTacheRapide(session: Session, tacheId: Id) {
  const repos = getRepositories();
  const tache = await repos.taches.trouverParId(tacheId);
  if (!tache) throw new RegleMetierError("Tâche introuvable.");
  const projet = await chargerProjet(tache.projetId);
  verifierAcces(session, "planning.modifier", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const saisies = await repos.saisiesTemps.lister({ tacheId });
  for (const s of saisies) await repos.saisiesTemps.supprimer(s.id);
  await repos.taches.supprimer(tacheId);
  await journaliser(session, { action: "tache.supprimer", entiteType: TypeEntite.TACHE, entiteId: tacheId, projet, avant: { titre: tache.titre }, apres: null });
}

// -----------------------------------------------------------------------------
// Temps passé (saisie directe / suppression depuis Temps & Budget)
// -----------------------------------------------------------------------------

export async function saisirTempsRapide(session: Session, d: { tacheId: Id; date: string; heures: number; commentaire?: string }) {
  const repos = getRepositories();
  const tache = await repos.taches.trouverParId(d.tacheId);
  if (!tache) throw new RegleMetierError("Tâche introuvable.");
  const projet = await chargerProjet(tache.projetId);
  verifierAcces(session, "temps.saisir", ressourceProjet(projet, tache.assigneIds));
  exigerProjetModifiable(projet);
  if (d.heures <= 0) throw new RegleMetierError("Indiquez un nombre d'heures supérieur à 0.");
  const v = validerHeures(d.heures);
  if (!v.ok) throw new RegleMetierError(v.erreur);
  const s = await repos.saisiesTemps.creer({
    tacheId: tache.id,
    projetId: projet.id,
    utilisateurId: session.utilisateur.id,
    date: d.date,
    heures: d.heures,
    commentaire: (d.commentaire ?? "").trim().slice(0, 500),
  });
  await journaliser(session, { action: "temps.saisir", entiteType: TypeEntite.SAISIE_TEMPS, entiteId: s.id, projet, apres: { tacheId: tache.id, date: d.date, heures: d.heures } });
}

export async function supprimerSaisieTemps(session: Session, saisieId: Id) {
  const repos = getRepositories();
  const s = await repos.saisiesTemps.trouverParId(saisieId);
  if (!s) throw new RegleMetierError("Saisie introuvable.");
  const tache = await repos.taches.trouverParId(s.tacheId);
  const projet = await chargerProjet(s.projetId);
  verifierAcces(session, "temps.saisir", ressourceProjet(projet, tache ? [...tache.assigneIds, s.utilisateurId] : [s.utilisateurId]));
  exigerProjetModifiable(projet);
  await repos.saisiesTemps.supprimer(saisieId);
  await journaliser(session, { action: "temps.supprimer", entiteType: TypeEntite.SAISIE_TEMPS, entiteId: saisieId, projet, avant: { date: s.date, heures: s.heures }, apres: null });
}

// -----------------------------------------------------------------------------
// Export / Import JSON compatible suivi-projets.html
// -----------------------------------------------------------------------------

export interface ExportSuiviJson {
  programs: { id: string; name: string; color: string; url?: string | null }[];
  projects: { id: string; name: string; color: string; budget: number; start: string | null; end: string | null; programId: string | null; url?: string | null }[];
  phases: { id: string; projectId: string; name: string; url?: string | null }[];
  tasks: {
    id: string;
    projectId: string;
    title: string;
    status: "todo" | "doing" | "done";
    start: string | null;
    end: string | null;
    estimate: number;
    budget: number;
    color?: string | null;
    phaseId: string | null;
    milestone?: boolean;
    url?: string | null;
  }[];
  timeEntries: { id: string; taskId: string; date: string; hours: number; note: string }[];
}

const versStatutExport = (s: StatutTache): "todo" | "doing" | "done" =>
  s === StatutTache.A_FAIRE ? "todo" : s === StatutTache.TERMINEE ? "done" : "doing";

const depuisStatutImport = (s: string): StatutTache =>
  s === "done" ? StatutTache.TERMINEE : s === "doing" ? StatutTache.EN_COURS : StatutTache.A_FAIRE;

export async function exporterSuiviJson(session: Session): Promise<ExportSuiviJson> {
  verifierAcces(session, "programme.gerer", {});
  const d = await obtenirDonneesDepartement(session);
  return {
    programs: d.programmes.map((g) => ({ id: g.id, name: g.nom, color: g.couleur, ...(g.url ? { url: g.url } : {}) })),
    projects: d.projets.map((p) => ({
      id: p.id,
      name: p.nom,
      color: p.couleur,
      budget: p.budgetEuros,
      start: p.dateDebut,
      end: p.dateFin,
      programId: p.programmeId,
      ...(p.url ? { url: p.url } : {}),
    })),
    phases: d.lots.map((l) => ({ id: l.id, projectId: l.projetId, name: l.nom, ...(l.url ? { url: l.url } : {}) })),
    tasks: d.taches.map((t) => ({
      id: t.id,
      projectId: t.projetId,
      title: t.titre,
      status: versStatutExport(t.statut),
      start: t.dateDebut,
      end: t.dateEcheance,
      estimate: t.chargeEstimeeHeures ?? 0,
      budget: t.budgetAlloueEuros,
      ...(t.couleur ? { color: t.couleur } : {}),
      phaseId: t.lotId,
      milestone: t.estJalon,
      ...(t.url ? { url: t.url } : {}),
    })),
    timeEntries: d.saisiesTemps.map((e) => ({ id: e.id, taskId: e.tacheId, date: e.date, hours: e.heures, note: e.commentaire })),
  };
}

export async function importerSuiviJson(session: Session, donnees: ExportSuiviJson): Promise<{ programmes: number; projets: number; lots: number; taches: number; temps: number }> {
  verifierAcces(session, "programme.gerer", {});
  const repos = getRepositories();
  const cellules = await repos.cellules.lister({ actif: true });
  const celluleId = cellules[0]?.id;
  if (!celluleId) throw new RegleMetierError("Aucune cellule active pour importer les projets.");
  const modeles = await repos.modelesProjet.lister({ actif: true });
  const modele = modeles[0];
  if (!modele) throw new RegleMetierError("Aucun modèle de projet actif.");
  const suiveurId = await suiveurParDefaut(celluleId, session.utilisateur.id);

  const [portefeuilles, progsExistants, projsExistants] = await Promise.all([
    repos.portefeuilles.lister(),
    repos.programmes.lister(),
    repos.projets.lister(),
  ]);
  let portefeuilleId = portefeuilles[0]?.id;
  if (!portefeuilleId) {
    const ptf = await repos.portefeuilles.creer({ code: "PTF-IMP", nom: "Portefeuille importé", description: "" });
    portefeuilleId = ptf.id;
  }

  const mapProg = new Map<string, Id>();
  const mapProj = new Map<string, Id>();
  const mapLot = new Map<string, Id>();
  const mapTache = new Map<string, Id>();

  let ordreProg = Math.max(0, ...progsExistants.map((g) => g.ordre));
  let nbProgs = 0;
  for (const g of donnees.programs ?? []) {
    const cree = await repos.programmes.creer({
      portefeuilleId,
      code: `IMP-G${++ordreProg}`,
      nom: g.name.trim() || "Programme importé",
      description: "Importé depuis suivi-projets",
      chefDepartementId: session.utilisateur.id,
      couleur: g.color || "#4f6df5",
      url: safeUrl(g.url),
      ordre: ordreProg,
      dateDebut: aujourdhuiISO(),
      dateFin: ajouterJours(aujourdhuiISO(), 365),
    });
    mapProg.set(g.id, cree.id);
    nbProgs++;
  }

  let nbProjBase = projsExistants.length;
  let ordreProj = Math.max(0, ...projsExistants.map((p) => p.ordre));
  let nbProjs = 0;
  for (const p of donnees.projects ?? []) {
    const progId = p.programId ? (mapProg.get(p.programId) ?? null) : null;
    const cree = await repos.projets.creer({
      programmeId: progId,
      modeleId: modele.id,
      code: `PRJ-${String(++nbProjBase).padStart(3, "0")}`,
      nom: p.name.trim() || "Projet importé",
      description: "",
      suiveurId,
      porteurId: session.utilisateur.id,
      celluleId,
      phase: Phase.EXECUTION,
      statut: StatutProjet.ACTIF,
      couleur: p.color || "#4f6df5",
      url: safeUrl(p.url),
      ordre: ++ordreProj,
      objectifs: "",
      perimetre: "",
      horsPerimetre: "",
      beneficiaires: "",
      hypothesesContraintes: "",
      dateDebut: p.start || null,
      dateFin: p.end || null,
      budgetTotal: p.budget > 0 ? Math.round(p.budget * 100) : null,
      reference: null,
      checklist: {},
      derniereMeteo: null,
      derniereMeteoLe: null,
      supprimeLe: null,
      supprimeParId: null,
    });
    mapProj.set(p.id, cree.id);
    nbProjs++;
  }

  let nbLots = 0;
  const ordresLot = new Map<Id, number>();
  for (const l of donnees.phases ?? []) {
    const projetId = mapProj.get(l.projectId);
    if (!projetId) continue;
    const n = (ordresLot.get(projetId) ?? 0) + 1;
    ordresLot.set(projetId, n);
    const cree = await repos.lots.creer({
      projetId,
      code: `L${n}`,
      nom: l.name.trim() || "Lot",
      description: "",
      responsableId: null,
      ordre: n,
      dateDebut: null,
      dateFin: null,
      url: safeUrl(l.url),
    });
    mapLot.set(l.id, cree.id);
    nbLots++;
  }

  let nbTaches = 0;
  for (const t of donnees.tasks ?? []) {
    const projetId = mapProj.get(t.projectId);
    if (!projetId) continue;
    const statut = depuisStatutImport(t.status);
    const cree = await repos.taches.creer({
      projetId,
      lotId: t.phaseId ? (mapLot.get(t.phaseId) ?? null) : null,
      titre: t.title.trim() || "Tâche",
      description: "",
      assigneIds: [],
      statut,
      avancement: statut === StatutTache.TERMINEE ? 100 : statut === StatutTache.EN_COURS ? 50 : 0,
      chargeEstimeeHeures: t.estimate > 0 ? t.estimate : null,
      budgetAlloue: t.budget > 0 ? Math.round(t.budget * 100) : null,
      dateDebut: t.start || null,
      dateEcheance: t.end || null,
      couleur: t.color || null,
      url: safeUrl(t.url),
      estJalon: !!t.milestone,
      dependances: [],
      ordreKanban: nbTaches,
    });
    mapTache.set(t.id, cree.id);
    nbTaches++;
  }

  let nbTemps = 0;
  for (const e of donnees.timeEntries ?? []) {
    const tacheId = mapTache.get(e.taskId);
    if (!tacheId || !(e.hours > 0)) continue;
    const tache = await repos.taches.trouverParId(tacheId);
    if (!tache) continue;
    await repos.saisiesTemps.creer({
      tacheId,
      projetId: tache.projetId,
      utilisateurId: session.utilisateur.id,
      date: e.date || aujourdhuiISO(),
      heures: Math.min(24, Math.round(e.hours * 4) / 4 || 0.25),
      commentaire: (e.note ?? "").slice(0, 500),
    });
    nbTemps++;
  }

  await journaliser(session, {
    action: "departement.importer",
    entiteType: TypeEntite.PROGRAMME,
    entiteId: portefeuilleId,
    apres: { programmes: nbProgs, projets: nbProjs, lots: nbLots, taches: nbTaches, temps: nbTemps },
  });
  return { programmes: nbProgs, projets: nbProjs, lots: nbLots, taches: nbTaches, temps: nbTemps };
}
