import "server-only";
import {
  Perimetre,
  StatutBlocage,
  TRANSITIONS_STATUT,
  TypeEntite,
  autoriser,
  calculerMiseAJourTache,
  perimetresActifs,
  verifierProjetModifiable,
  type Id,
  type Livrable,
  type StatutLivrable,
  type StatutTache,
  type Tache,
} from "@/domain";
import { aujourdhuiISO } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import { projetsVisiblesPour, ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";
import { difference, journaliser } from "./audit";
import { HORS_PERIMETRE, chargerProjet, chargerProjets, exigerProjetModifiable, nomComplet } from "./commun";
import { RegleMetierError } from "./erreurs";

export interface TacheVue {
  id: Id;
  titre: string;
  description: string;
  statut: StatutTache;
  avancement: number;
  dateEcheance: string | null;
  enRetard: boolean;
  chargeEstimeeHeures: number | null;
  tempsPasseHeures: number;
  projet: { id: Id; code: string; nom: string };
  lot: { id: Id; nom: string };
  blocageOuvert: { description: string; depuis: string } | null;
  /** L'utilisateur peut-il modifier cette tâche (droit + projet actif) ? */
  modifiable: boolean;
}

export interface TacheDetail extends TacheVue {
  assignes: string[];
  transitionsPossibles: StatutTache[];
  raisonLectureSeule: string | null;
  livrables: { id: Id; titre: string; statut: StatutLivrable }[];
  mesHeures: number;
}

const estEnRetard = (t: Pick<Tache, "dateEcheance" | "statut">, aujourdhui: string) =>
  !!t.dateEcheance && t.dateEcheance < aujourdhui && t.statut !== "TERMINEE";

/** Construit les vues d'un lot de tâches (une requête par collection liée). */
async function versVues(session: Session, taches: Tache[]): Promise<TacheVue[]> {
  if (taches.length === 0) return [];
  const repos = getRepositories();
  const ids = taches.map((t) => t.id);
  const lotIds = [...new Set(taches.map((t) => t.lotId).filter((x): x is Id => !!x))];
  const [projets, lots, saisies, blocages] = await Promise.all([
    chargerProjets(taches.map((t) => t.projetId)),
    lotIds.length ? repos.lots.lister({ id: lotIds }) : Promise.resolve([]),
    repos.saisiesTemps.lister({ tacheId: ids }),
    repos.blocages.lister({ tacheId: ids, statut: StatutBlocage.OUVERT }),
  ]);
  const lotParId = new Map(lots.map((l) => [l.id, l]));
  const temps = new Map<Id, number>();
  for (const s of saisies) temps.set(s.tacheId, (temps.get(s.tacheId) ?? 0) + s.heures);
  const blocageParTache = new Map(blocages.map((b) => [b.tacheId, b]));
  const aujourdhui = aujourdhuiISO();

  return taches.flatMap((t) => {
    const projet = projets.get(t.projetId);
    if (!projet) return [];
    const blocage = blocageParTache.get(t.id);
    const modifiable =
      autoriser(session.contexte, "tache.mettreAJour", ressourceProjet(projet, t.assigneIds)).autorise &&
      verifierProjetModifiable(projet).ok;
    return [
      {
        id: t.id,
        titre: t.titre,
        description: t.description,
        statut: t.statut,
        avancement: t.avancement,
        dateEcheance: t.dateEcheance,
        enRetard: estEnRetard(t, aujourdhui),
        chargeEstimeeHeures: t.chargeEstimeeHeures,
        tempsPasseHeures: temps.get(t.id) ?? 0,
        projet: { id: projet.id, code: projet.code, nom: projet.nom },
        lot: { id: t.lotId ?? "", nom: t.lotId ? (lotParId.get(t.lotId)?.nom ?? "—") : "Sans lot" },
        blocageOuvert: blocage ? { description: blocage.description, depuis: blocage.creeLe } : null,
        modifiable,
      },
    ];
  });
}

/** Ids des projets où l'utilisateur peut lire les tâches. */
async function projetsLisibles(session: Session): Promise<Id[]> {
  const projets = await projetsVisiblesPour(getRepositories(), session.contexte, "tache.lire");
  return projets.map((p) => p.id);
}

/** « Mes tâches » : tâches assignées par défaut, ou toutes les tâches de la cellule si `portee: "cellule"`. */
export async function listerMesTaches(
  session: Session,
  filtre: { projetId?: Id; portee?: "moi" | "cellule" } = {},
): Promise<{ taches: TacheVue[]; projets: { id: Id; nom: string }[]; peutVoirCellule: boolean }> {
  const repos = getRepositories();
  const lisibles = await projetsLisibles(session);
  const peutVoirCellule = perimetresActifs(session.contexte, "tache.mettreAJour").some(
    (p) => p === Perimetre.CELLULE || p === Perimetre.GLOBAL,
  );
  const voirTout = filtre.portee === "cellule" && peutVoirCellule;
  const toutes = voirTout
    ? await repos.taches.lister({ projetId: lisibles })
    : await repos.taches.lister({ assigneIds: session.utilisateur.id, projetId: lisibles });
  const projetsAvecTaches = await chargerProjets(toutes.map((t) => t.projetId));
  const selection = filtre.projetId ? toutes.filter((t) => t.projetId === filtre.projetId) : toutes;
  const vues = await versVues(session, selection);
  vues.sort(
    (a, b) =>
      Number(a.statut === "TERMINEE") - Number(b.statut === "TERMINEE") ||
      (a.dateEcheance ?? "9999").localeCompare(b.dateEcheance ?? "9999"),
  );
  return {
    taches: vues,
    projets: [...projetsAvecTaches.values()].map((p) => ({ id: p.id, nom: p.nom })).sort((a, b) => a.nom.localeCompare(b.nom)),
    peutVoirCellule,
  };
}

async function chargerTacheAutorisee(session: Session, tacheId: Id) {
  const tache = await getRepositories().taches.trouverParId(tacheId);
  if (!tache) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await chargerProjet(tache.projetId);
  verifierAcces(session, "tache.lire", ressourceProjet(projet, tache.assigneIds));
  return { tache, projet };
}

export async function obtenirTache(session: Session, tacheId: Id): Promise<TacheDetail> {
  const repos = getRepositories();
  const { tache, projet } = await chargerTacheAutorisee(session, tacheId);
  const [vue] = await versVues(session, [tache]);
  const [assignes, livrables, mesSaisies] = await Promise.all([
    repos.utilisateurs.lister({ id: tache.assigneIds }),
    repos.livrables.lister({ tacheId: tache.id }),
    repos.saisiesTemps.lister({ tacheId: tache.id, utilisateurId: session.utilisateur.id }),
  ]);
  const droit = autoriser(session.contexte, "tache.mettreAJour", ressourceProjet(projet, tache.assigneIds));
  const etatProjet = verifierProjetModifiable(projet);
  return {
    ...vue!,
    assignes: assignes.map(nomComplet),
    transitionsPossibles: [...TRANSITIONS_STATUT[tache.statut]],
    raisonLectureSeule: !droit.autorise
      ? "Vous n'êtes pas autorisé à modifier cette tâche : consultation seule."
      : !etatProjet.ok
        ? etatProjet.erreur
        : null,
    livrables: livrables.map((l: Livrable) => ({ id: l.id, titre: l.titre, statut: l.statut })),
    mesHeures: mesSaisies.reduce((s, x) => s + x.heures, 0),
  };
}

/** Mise à jour du statut et/ou de l'avancement (liste, fiche ou kanban). */
export async function mettreAJourTache(
  session: Session,
  tacheId: Id,
  demande: { statut?: StatutTache; avancement?: number },
): Promise<void> {
  const { tache, projet } = await chargerTacheAutorisee(session, tacheId);
  verifierAcces(session, "tache.mettreAJour", ressourceProjet(projet, tache.assigneIds));
  exigerProjetModifiable(projet);

  const r = calculerMiseAJourTache(tache, demande);
  if (!r.ok) throw new RegleMetierError(r.erreur);

  const diff = difference(tache, r.valeur);
  if (!diff.change) return;
  await getRepositories().taches.modifier(tache.id, r.valeur);
  await journaliser(session, {
    action: "tache.mettreAJour",
    entiteType: TypeEntite.TACHE,
    entiteId: tache.id,
    projet,
    avant: diff.avant,
    apres: diff.apres,
  });
}
