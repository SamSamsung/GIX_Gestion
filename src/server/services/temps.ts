import "server-only";
import {
  MAX_HEURES_PAR_JOUR,
  Perimetre,
  SEMAINES_SAISIE_MODIFIABLES,
  StatutTache,
  TypeEntite,
  autoriser,
  perimetresActifs,
  validerHeures,
  verifierProjetModifiable,
  type Id,
  type SaisieTemps,
  type Tache,
} from "@/domain";
import { aujourdhuiISO, decalerSemaine, joursDeSemaine, libelleJour, lundiDeSemaine, semaineISO } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import { projetsVisiblesPour, ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { journaliser } from "./audit";
import { HORS_PERIMETRE, chargerProjets } from "./commun";
import { RegleMetierError } from "./erreurs";

export interface LigneFeuille {
  tacheId: Id;
  titre: string;
  projet: string;
  /** Heures par date ISO. */
  heures: Record<string, number>;
  /** Faux si le projet est suspendu/archivé (ligne en lecture seule). */
  modifiable: boolean;
}

export interface FeuilleDeTemps {
  semaine: string;
  jours: string[];
  /** Jours où la saisie est possible (ni futurs, ni verrouillés). */
  joursModifiables: string[];
  lignes: LigneFeuille[];
  premiereSemaineModifiable: string;
  semaineCourante: string;
}

/** Fenêtre de saisie : de la semaine courante − N jusqu'à aujourd'hui inclus. */
function fenetreSaisie(aujourdhui = aujourdhuiISO()) {
  const semaineCourante = semaineISO(aujourdhui);
  const premiereSemaineModifiable = decalerSemaine(semaineCourante, -SEMAINES_SAISIE_MODIFIABLES);
  const debut = lundiDeSemaine(premiereSemaineModifiable);
  return {
    semaineCourante,
    premiereSemaineModifiable,
    estModifiable: (date: string) => date >= debut && date <= aujourdhui,
  };
}

/** Tâches sur lesquelles l'utilisateur peut saisir : toutes les tâches du périmètre si CELLULE/GLOBAL, sinon assignées. */
async function tachesSaisissables(session: Session): Promise<Tache[]> {
  const repos = getRepositories();
  const lisibles = await projetsVisiblesPour(repos, session.contexte, "tache.lire");
  if (lisibles.length === 0) return [];
  const pIds = lisibles.map((p) => p.id);
  const perims = perimetresActifs(session.contexte, "temps.saisir");
  if (perims.includes(Perimetre.CELLULE) || perims.includes(Perimetre.GLOBAL)) {
    return repos.taches.lister({ projetId: pIds });
  }
  return repos.taches.lister({ assigneIds: session.utilisateur.id, projetId: pIds });
}

export async function obtenirFeuilleDeTemps(session: Session, semaine: string): Promise<FeuilleDeTemps> {
  const repos = getRepositories();
  const jours = joursDeSemaine(semaine);
  const fenetre = fenetreSaisie();
  const [taches, saisies] = await Promise.all([
    tachesSaisissables(session),
    repos.saisiesTemps.lister({ utilisateurId: session.utilisateur.id, date: jours }),
  ]);
  const tachesSaisies = new Set(saisies.map((s) => s.tacheId));
  const estAssigneee = (t: Tache) => t.assigneIds.includes(session.utilisateur.id);
  // Lignes affichées : tâches assignées non terminées, ou tâches ayant déjà du temps saisi cette semaine,
  // ou (si l'utilisateur n'a aucune tâche assignée dans sa cellule) toutes les tâches ouvertes de sa cellule.
  const aDesAssignees = taches.some(estAssigneee);
  const affichees = taches.filter(
    (t) => tachesSaisies.has(t.id) || (t.statut !== StatutTache.TERMINEE && (aDesAssignees ? estAssigneee(t) : true)),
  );
  const projets = await chargerProjets(affichees.map((t) => t.projetId));

  const lignes: LigneFeuille[] = affichees.map((t) => {
    const projet = projets.get(t.projetId);
    const heures: Record<string, number> = {};
    for (const s of saisies) if (s.tacheId === t.id) heures[s.date] = (heures[s.date] ?? 0) + s.heures;
    return {
      tacheId: t.id,
      titre: t.titre,
      projet: projet?.nom ?? "—",
      heures,
      modifiable: !!projet && verifierProjetModifiable(projet).ok,
    };
  });
  lignes.sort((a, b) => a.projet.localeCompare(b.projet) || a.titre.localeCompare(b.titre));

  return {
    semaine,
    jours,
    joursModifiables: jours.filter(fenetre.estModifiable),
    lignes,
    premiereSemaineModifiable: fenetre.premiereSemaineModifiable,
    semaineCourante: fenetre.semaineCourante,
  };
}

export interface SaisieDemandee {
  tacheId: Id;
  date: string;
  heures: number;
}

/**
 * Enregistre la feuille d'une semaine (création / modification / suppression
 * des saisies qui ont changé). Tout ou rien : si une seule valeur est
 * invalide, rien n'est enregistré.
 */
export async function enregistrerFeuilleDeTemps(
  session: Session,
  semaine: string,
  demandes: SaisieDemandee[],
): Promise<{ modifications: number }> {
  const repos = getRepositories();
  const jours = new Set(joursDeSemaine(semaine));
  const fenetre = fenetreSaisie();
  const moi = session.utilisateur.id;

  // 1. Contrôles d'accès et de validité, AVANT toute écriture.
  const taches = new Map((await tachesSaisissables(session)).map((t) => [t.id, t]));
  const projets = await chargerProjets([...taches.values()].map((t) => t.projetId));
  const cible = new Map<string, SaisieDemandee>();
  for (const d of demandes) {
    const tache = taches.get(d.tacheId);
    const projet = tache && projets.get(tache.projetId);
    if (!tache || !projet) throw new AccesRefuseError(HORS_PERIMETRE);
    if (!autoriser(session.contexte, "temps.saisir", ressourceProjet(projet, tache.assigneIds)).autorise) {
      throw new AccesRefuseError("Vous ne pouvez pas saisir de temps sur cette tâche.");
    }
    if (!jours.has(d.date)) throw new RegleMetierError("Une date saisie n'appartient pas à la semaine affichée.");
    const v = validerHeures(d.heures);
    if (!v.ok) throw new RegleMetierError(`${libelleJour(d.date)} · ${tache.titre} : ${v.erreur}`);
    cible.set(`${d.tacheId}|${d.date}`, d);
  }

  const existantes = await repos.saisiesTemps.lister({ utilisateurId: moi, date: [...jours] });
  const parCle = new Map<string, SaisieTemps[]>();
  for (const s of existantes) {
    const cle = `${s.tacheId}|${s.date}`;
    parCle.set(cle, [...(parCle.get(cle) ?? []), s]);
  }

  // 2. Calcul des changements + règles (jours verrouillés, projet actif, total/jour).
  type Changement =
    | { type: "creer"; d: SaisieDemandee }
    | { type: "modifier"; s: SaisieTemps; heures: number }
    | { type: "supprimer"; s: SaisieTemps };
  const changements: Changement[] = [];
  for (const [cle, d] of cible) {
    const actuelles = parCle.get(cle) ?? [];
    const total = actuelles.reduce((x, s) => x + s.heures, 0);
    if (Math.abs(total - d.heures) < 1e-9) continue;
    if (!fenetre.estModifiable(d.date)) {
      throw new RegleMetierError(
        `${libelleJour(d.date)} n'est pas modifiable : on ne saisit ni dans le futur, ni au-delà de ${SEMAINES_SAISIE_MODIFIABLES} semaines passées.`,
      );
    }
    const projet = projets.get(taches.get(d.tacheId)!.projetId)!;
    const etat = verifierProjetModifiable(projet);
    if (!etat.ok) throw new RegleMetierError(`${projet.nom} : ${etat.erreur}`);

    const [premiere, ...doublons] = actuelles;
    doublons.forEach((s) => changements.push({ type: "supprimer", s }));
    if (d.heures === 0) {
      if (premiere) changements.push({ type: "supprimer", s: premiere });
    } else if (premiere) changements.push({ type: "modifier", s: premiere, heures: d.heures });
    else changements.push({ type: "creer", d });
  }

  const totalJour = new Map<string, number>();
  for (const s of existantes) {
    const cle = `${s.tacheId}|${s.date}`;
    const h = cible.has(cle) ? 0 : s.heures;
    totalJour.set(s.date, (totalJour.get(s.date) ?? 0) + h);
  }
  for (const d of cible.values()) totalJour.set(d.date, (totalJour.get(d.date) ?? 0) + d.heures);
  for (const [date, total] of totalJour) {
    if (total > MAX_HEURES_PAR_JOUR) {
      throw new RegleMetierError(`${libelleJour(date)} : ${total} h saisies, le maximum est de ${MAX_HEURES_PAR_JOUR} h par jour.`);
    }
  }

  // 3. Écritures + audit.
  for (const c of changements) {
    const tache = taches.get(c.type === "creer" ? c.d.tacheId : c.s.tacheId)!;
    const projet = projets.get(tache.projetId)!;
    if (c.type === "creer") {
      const s = await repos.saisiesTemps.creer({
        tacheId: c.d.tacheId, projetId: projet.id, utilisateurId: moi, date: c.d.date, heures: c.d.heures, commentaire: "",
      });
      await journaliser(session, { action: "temps.saisir", entiteType: TypeEntite.SAISIE_TEMPS, entiteId: s.id, projet, avant: null, apres: { tacheId: s.tacheId, date: s.date, heures: s.heures } });
    } else if (c.type === "modifier") {
      await repos.saisiesTemps.modifier(c.s.id, { heures: c.heures });
      await journaliser(session, { action: "temps.modifier", entiteType: TypeEntite.SAISIE_TEMPS, entiteId: c.s.id, projet, avant: { heures: c.s.heures }, apres: { heures: c.heures } });
    } else {
      await repos.saisiesTemps.supprimer(c.s.id);
      await journaliser(session, { action: "temps.supprimer", entiteType: TypeEntite.SAISIE_TEMPS, entiteId: c.s.id, projet, avant: { tacheId: c.s.tacheId, date: c.s.date, heures: c.s.heures }, apres: null });
    }
  }
  return { modifications: changements.length };
}
