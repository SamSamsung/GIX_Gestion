import "server-only";
import {
  Meteo,
  SEUIL_CRITICITE_ELEVEE,
  StatutBrancheAdmin,
  StatutBrancheEssais,
  StatutDemande,
  StatutProjet,
  StatutRisque,
  StatutTache,
  TypeEntite,
  TypeNotification,
  autoriser,
  estPointNonRetourFinancement,
  peutExercer,
  type Permission,
  type Centimes,
  type EtatMeteo,
  type Id,
  type Phase,
  type Projet,
} from "@/domain";
import { aujourdhuiISO } from "@/lib/dates";
import { filtreProjets, ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";
import { getRepositories } from "@/server/data";
import { journaliser } from "./audit";
import { chargerProjet, nomComplet } from "./commun";
import { RegleMetierError } from "./erreurs";
import { notifier } from "./notifications";
import type { ResumeParcours } from "./projets";
import { etatsMeteo } from "./projet/meteo";
import { avancementPondere } from "./projet/synthese";

// -----------------------------------------------------------------------------
// Tableau de bord consolidé (Vue Chef de département)
// -----------------------------------------------------------------------------

export interface LigneProjetMacro {
  id: Id;
  code: string;
  nom: string;
  programmeId: Id | null;
  suiveur: string;
  porteur: string | null;
  couleur: string;
  url: string | null;
  phase: Phase;
  parcours: ResumeParcours;
  statut: StatutProjet;
  meteo: Meteo | null;
  etatMeteo: EtatMeteo;
  avancement: number;
  budgetReference: Centimes | null;
  budgetConsomme: Centimes;
  /** Consommé / référence, en %. */
  tauxConsommation: number | null;
  /** Consommation supérieure à l'avancement + 10 points. */
  derapageCout: boolean;
  jalonsClesEnRetard: number;
  tachesEnRetard: number;
  heuresLoguees: number;
  /** Date de fin prévue (référence, sinon fiche). */
  dateFin: string | null;
  finDepassee: boolean;
  risquesEleves: number;
  demandesEnAttente: number;
}

export interface SyntheseProgramme {
  id: Id;
  code: string;
  nom: string;
  couleur: string;
  url: string | null;
  chefDepartement: string;
  projets: LigneProjetMacro[];
  meteo: Record<Meteo | "AUCUNE", number>;
  budgetReference: Centimes;
  budgetConsomme: Centimes;
  avancementMoyen: number;
}

export interface TableauDeBord {
  programmes: SyntheseProgramme[];
  horsProgramme: LigneProjetMacro[];
  tachesEnRetardListe: { id: Id; titre: string; projetId: Id; projetNom: string; echeance: string }[];
  kpi: {
    projets: number;
    actifs: number;
    tachesTotal: number;
    tachesTerminees: number;
    tachesEnCours: number;
    tachesAFaire: number;
    tachesBloquees: number;
    heuresLoguees: number;
    budgetTotalReference: Centimes;
    budgetTotalConsomme: Centimes;
    tauxBudgetGlobal: number;
    /** Part des projets actifs sans retard (jalon clé, fin, tâches). */
    delaiOk: number;
    projetsEnRetard: number;
    /** Part des projets actifs sans dérapage de coût. */
    coutOk: number;
    projetsDerapageCout: number;
    risquesEleves: number;
    meteosEnRetard: number;
    decisionsEnAttente: number;
  };
}

/** Permission sans ressource précise : le périmètre est appliqué ensuite par filtreProjets. */
function exigerRole(session: Session, permission: Permission) {
  if (!peutExercer(session.contexte, permission)) throw new AccesRefuseError("Votre rôle ne permet pas d'accéder à cette vue.");
}

const pourcentage = (n: number, total: number) => (total === 0 ? 100 : Math.round((n / total) * 100));

export async function obtenirTableauDeBord(session: Session): Promise<TableauDeBord> {
  exigerRole(session, "tableauBord.lire");
  const repos = getRepositories();
  const projets = await repos.projets.lister(filtreProjets(session.contexte, "tableauBord.lire"), { trierPar: "ordre" });
  const ids = projets.map((p) => p.id);
  const programmesVisibles = await repos.programmes.lister(undefined, { trierPar: "ordre" });
  const userIds = [
    ...new Set([
      ...projets.map((p) => p.suiveurId),
      ...projets.map((p) => p.porteurId).filter((x): x is Id => !!x),
      ...programmesVisibles.map((p) => p.chefDepartementId),
    ]),
  ];
  const [taches, lignes, jalons, risques, dpp, dch, saisies, users, etats, parcoursListe] = await Promise.all([
    repos.taches.lister({ projetId: ids }),
    repos.lignesBudget.lister({ projetId: ids }),
    repos.jalons.lister({ projetId: ids, estCle: true }),
    repos.risques.lister({ projetId: ids }),
    repos.demandesPassagePhase.lister({ projetId: ids, statut: StatutDemande.SOUMISE }),
    repos.demandesChangement.lister({ projetId: ids, statut: StatutDemande.SOUMISE }),
    repos.saisiesTemps.lister({ projetId: ids }),
    userIds.length ? repos.utilisateurs.lister({ id: userIds }) : Promise.resolve([]),
    etatsMeteo(projets),
    repos.parcours.lister({ projetId: ids }),
  ]);
  const parcMap = new Map(parcoursListe.map((d) => [d.projetId, d]));
  const jour = aujourdhuiISO();
  const nom = new Map(users.map((u) => [u.id, nomComplet(u)]));
  const parProjet = <T extends { projetId: Id }>(xs: T[]) => {
    const m = new Map<Id, T[]>();
    for (const x of xs) m.set(x.projetId, [...(m.get(x.projetId) ?? []), x]);
    return m;
  };
  const [tP, lP, jP, rP, sP] = [parProjet(taches), parProjet(lignes), parProjet(jalons), parProjet(risques), parProjet(saisies)];
  const demandes = parProjet([...dpp, ...dch]);

  const lignesProjets: LigneProjetMacro[] = projets.map((p) => {
    const ts = tP.get(p.id) ?? [];
    const avancement = avancementPondere(ts);
    const ref = p.reference?.budgetTotal ?? p.budgetTotal;
    const consomme = (lP.get(p.id) ?? []).reduce((s, l) => s + l.consomme, 0);
    const taux = ref ? Math.round((consomme / ref) * 100) : null;
    const dateFin = p.reference?.dateFin ?? p.dateFin;
    const heuresLoguees = (sP.get(p.id) ?? []).reduce((s, x) => s + x.heures, 0);
    const d = parcMap.get(p.id);
    return {
      id: p.id,
      code: p.code,
      nom: p.nom,
      programmeId: p.programmeId,
      suiveur: nom.get(p.suiveurId) ?? "—",
      porteur: p.porteurId ? (nom.get(p.porteurId) ?? "—") : null,
      couleur: p.couleur,
      url: p.url,
      phase: p.phase,
      parcours: d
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
          },
      statut: p.statut,
      meteo: p.derniereMeteo,
      etatMeteo: etats.get(p.id)!,
      avancement,
      budgetReference: ref,
      budgetConsomme: consomme,
      tauxConsommation: taux,
      derapageCout: taux !== null && (taux > 100 || taux > avancement + 10),
      jalonsClesEnRetard: (jP.get(p.id) ?? []).filter((j) => !j.dateReelle && j.datePrevue < jour).length,
      tachesEnRetard: ts.filter((t) => t.statut !== StatutTache.TERMINEE && !!t.dateEcheance && t.dateEcheance < jour).length,
      heuresLoguees,
      dateFin,
      finDepassee: !!dateFin && dateFin < jour && p.statut === StatutProjet.ACTIF,
      risquesEleves: (rP.get(p.id) ?? []).filter((r) => r.statut !== StatutRisque.CLOS && r.criticite >= SEUIL_CRITICITE_ELEVEE).length,
      demandesEnAttente: (demandes.get(p.id) ?? []).length,
    };
  });

  const programmes: SyntheseProgramme[] = programmesVisibles.map((pg) => {
    const ps = lignesProjets.filter((l) => l.programmeId === pg.id);
    const meteo = { VERT: 0, ORANGE: 0, ROUGE: 0, AUCUNE: 0 };
    for (const l of ps) meteo[l.meteo ?? "AUCUNE"]++;
    return {
      id: pg.id,
      code: pg.code,
      nom: pg.nom,
      couleur: pg.couleur,
      url: pg.url,
      chefDepartement: nom.get(pg.chefDepartementId) ?? "—",
      projets: ps,
      meteo,
      budgetReference: ps.reduce((s, l) => s + (l.budgetReference ?? 0), 0),
      budgetConsomme: ps.reduce((s, l) => s + l.budgetConsomme, 0),
      avancementMoyen: ps.length ? Math.round(ps.reduce((s, l) => s + l.avancement, 0) / ps.length) : 0,
    };
  });

  const horsProgramme = lignesProjets.filter((l) => !l.programmeId);
  const projetNom = new Map(projets.map((p) => [p.id, p.nom]));
  const tachesEnRetardListe = taches
    .filter((t) => t.statut !== StatutTache.TERMINEE && !!t.dateEcheance && t.dateEcheance < jour)
    .sort((a, b) => a.dateEcheance!.localeCompare(b.dateEcheance!))
    .map((t) => ({ id: t.id, titre: t.titre, projetId: t.projetId, projetNom: projetNom.get(t.projetId) ?? "—", echeance: t.dateEcheance! }));

  const actifs = lignesProjets.filter((l) => l.statut === StatutProjet.ACTIF);
  const enRetard = actifs.filter((l) => l.jalonsClesEnRetard > 0 || l.finDepassee || l.tachesEnRetard > 2).length;
  const derapage = actifs.filter((l) => l.derapageCout).length;
  const budgetTotalReference = lignesProjets.reduce((s, l) => s + (l.budgetReference ?? 0), 0);
  const budgetTotalConsomme = lignesProjets.reduce((s, l) => s + l.budgetConsomme, 0);

  return {
    programmes,
    horsProgramme,
    tachesEnRetardListe,
    kpi: {
      projets: lignesProjets.length,
      actifs: actifs.length,
      tachesTotal: taches.length,
      tachesTerminees: taches.filter((t) => t.statut === StatutTache.TERMINEE).length,
      tachesEnCours: taches.filter((t) => t.statut === StatutTache.EN_COURS || t.statut === StatutTache.EN_REVUE).length,
      tachesAFaire: taches.filter((t) => t.statut === StatutTache.A_FAIRE).length,
      tachesBloquees: taches.filter((t) => t.statut === StatutTache.BLOQUEE).length,
      heuresLoguees: saisies.reduce((s, x) => s + x.heures, 0),
      budgetTotalReference,
      budgetTotalConsomme,
      tauxBudgetGlobal: budgetTotalReference ? Math.round((budgetTotalConsomme / budgetTotalReference) * 100) : 0,
      delaiOk: pourcentage(actifs.length - enRetard, actifs.length),
      projetsEnRetard: enRetard,
      coutOk: pourcentage(actifs.length - derapage, actifs.length),
      projetsDerapageCout: derapage,
      risquesEleves: lignesProjets.reduce((s, l) => s + l.risquesEleves, 0),
      meteosEnRetard: lignesProjets.filter((l) => l.etatMeteo === "EN_RETARD").length,
      decisionsEnAttente: dpp.length + dch.length,
    },
  };
}

// -----------------------------------------------------------------------------
// Roadmap
// -----------------------------------------------------------------------------

export interface RoadmapVue {
  programmes: {
    id: Id;
    nom: string;
    dateDebut: string;
    dateFin: string;
    projets: {
      id: Id;
      code: string;
      nom: string;
      phase: Phase;
      statut: StatutProjet;
      meteo: Meteo | null;
      dateDebut: string | null;
      dateFin: string | null;
      jalons: { id: Id; nom: string; datePrevue: string; atteint: boolean }[];
    }[];
  }[];
}

export async function obtenirRoadmap(session: Session): Promise<RoadmapVue> {
  exigerRole(session, "roadmap.lire");
  const repos = getRepositories();
  const projets = await repos.projets.lister(filtreProjets(session.contexte, "roadmap.lire"), { trierPar: "ordre" });
  const ids = projets.map((p) => p.id);
  const progIds = [...new Set(projets.map((p) => p.programmeId).filter((x): x is Id => !!x))];
  const [programmes, jalons] = await Promise.all([
    progIds.length ? repos.programmes.lister({ id: progIds }, { trierPar: "ordre" }) : Promise.resolve([]),
    repos.jalons.lister({ projetId: ids, estCle: true }, { trierPar: "datePrevue" }),
  ]);
  return {
    programmes: programmes.map((pg) => ({
      id: pg.id,
      nom: pg.nom,
      dateDebut: pg.dateDebut,
      dateFin: pg.dateFin,
      projets: projets
        .filter((p) => p.programmeId === pg.id)
        .map((p) => ({
          id: p.id,
          code: p.code,
          nom: p.nom,
          phase: p.phase,
          statut: p.statut,
          meteo: p.derniereMeteo,
          dateDebut: p.reference?.dateDebut ?? p.dateDebut,
          dateFin: p.reference?.dateFin ?? p.dateFin,
          jalons: jalons.filter((j) => j.projetId === p.id).map((j) => ({ id: j.id, nom: j.nom, datePrevue: j.datePrevue, atteint: !!j.dateReelle })),
        })),
    })),
  };
}

// -----------------------------------------------------------------------------
// Arbitrages
// -----------------------------------------------------------------------------

export interface ArbitrageVue {
  id: Id;
  programme: string;
  projets: { id: Id; nom: string }[];
  sujet: string;
  options: string;
  decision: string;
  decideur: string;
  decideLe: string;
}

export async function listerArbitrages(session: Session): Promise<ArbitrageVue[]> {
  exigerRole(session, "arbitrage.lire");
  const repos = getRepositories();
  const arbitrages = await repos.arbitrages.lister(undefined, { trierPar: "decideLe", ordre: "desc" });
  const [programmes, projets, users] = await Promise.all([
    repos.programmes.lister(),
    repos.projets.lister({ id: [...new Set(arbitrages.flatMap((a) => a.projetIds))] }),
    repos.utilisateurs.lister({ id: [...new Set(arbitrages.map((a) => a.decideurId))] }),
  ]);
  const pg = new Map(programmes.map((p) => [p.id, p.nom]));
  const pj = new Map(projets.map((p) => [p.id, p.nom]));
  const u = new Map(users.map((x) => [x.id, nomComplet(x)]));
  return arbitrages.map((a) => ({
    id: a.id,
    programme: pg.get(a.programmeId) ?? "—",
    projets: a.projetIds.map((id) => ({ id, nom: pj.get(id) ?? id })),
    sujet: a.sujet,
    options: a.options,
    decision: a.decision,
    decideur: u.get(a.decideurId) ?? "—",
    decideLe: a.decideLe,
  }));
}

export interface DonneesArbitrage {
  programmeId: Id;
  projetIds: Id[];
  sujet: string;
  options: string;
  decision: string;
  /** Effet optionnel sur un projet concerné. */
  effet: "AUCUN" | "SUSPENDRE" | "REACTIVER";
}

/**
 * Enregistre une décision d'arbitrage (tracée). La suspension et la réactivation
 * d'un projet ne se font QUE par ce biais, avec un motif écrit.
 */
export async function deciderArbitrage(session: Session, d: DonneesArbitrage): Promise<Id> {
  const repos = getRepositories();
  const programme = await repos.programmes.trouverParId(d.programmeId);
  if (!programme) throw new RegleMetierError("Programme inconnu.");
  const decision = autoriser(session.contexte, "arbitrage.decider", { programmeId: d.programmeId });
  if (!decision.autorise) throw new AccesRefuseError(decision.raison);

  const projets: Projet[] = [];
  for (const id of d.projetIds) {
    const p = await chargerProjet(id);
    if (p.programmeId !== d.programmeId) throw new RegleMetierError(`Le projet ${p.nom} n'appartient pas à ce programme.`);
    projets.push(p);
  }
  if (d.effet !== "AUCUN") {
    if (projets.length !== 1) throw new RegleMetierError("Pour suspendre ou réactiver, sélectionnez exactement un projet.");
    const p = projets[0]!;
    verifierAcces(session, "projet.suspendre", ressourceProjet(p));
    if (p.statut === StatutProjet.ARCHIVE) throw new RegleMetierError("Un projet archivé ne peut être ni suspendu ni réactivé.");
    if (d.effet === "SUSPENDRE" && p.statut === StatutProjet.SUSPENDU) throw new RegleMetierError("Ce projet est déjà suspendu.");
    if (d.effet === "REACTIVER" && p.statut !== StatutProjet.SUSPENDU) throw new RegleMetierError("Seul un projet suspendu peut être réactivé.");
  }

  const a = await repos.arbitrages.creer({
    programmeId: d.programmeId,
    projetIds: d.projetIds,
    sujet: d.sujet,
    options: d.options,
    decision: d.decision,
    decideurId: session.utilisateur.id,
    decideLe: new Date().toISOString(),
  });
  await journaliser(session, {
    action: "arbitrage.decider",
    entiteType: TypeEntite.ARBITRAGE,
    entiteId: a.id,
    projet: projets.length === 1 ? projets[0] : undefined,
    apres: { sujet: d.sujet, decision: d.decision, effet: d.effet },
  });

  if (d.effet !== "AUCUN") {
    const p = projets[0]!;
    const statut = d.effet === "SUSPENDRE" ? StatutProjet.SUSPENDU : StatutProjet.ACTIF;
    await repos.projets.modifier(p.id, { statut });
    await journaliser(session, {
      action: d.effet === "SUSPENDRE" ? "projet.suspendre" : "projet.reactiver",
      entiteType: TypeEntite.PROJET,
      entiteId: p.id,
      projet: p,
      avant: { statut: p.statut },
      apres: { statut, arbitrage: a.id },
    });
  }
  for (const p of projets) {
    if (p.suiveurId === session.utilisateur.id) continue;
    await notifier({
      destinataireId: p.suiveurId,
      type: TypeNotification.DEMANDE_TRAITEE,
      titre: d.effet === "SUSPENDRE" ? `Projet suspendu : ${p.nom}` : d.effet === "REACTIVER" ? `Projet réactivé : ${p.nom}` : `Arbitrage : ${d.sujet}`,
      message: d.decision,
      lien: `/projets/${p.id}`,
    });
  }
  return a.id;
}

/** Projets du programme sur lesquels l'utilisateur peut arbitrer. */
export async function optionsArbitrage(session: Session) {
  const repos = getRepositories();
  const projets = await repos.projets.lister(filtreProjets(session.contexte, "arbitrage.decider"), { trierPar: "code" });
  const programmes = await repos.programmes.lister(undefined, { trierPar: "ordre" });
  return programmes
    .filter((pg) => autoriser(session.contexte, "arbitrage.decider", { programmeId: pg.id }).autorise)
    .map((pg) => ({
      id: pg.id,
      nom: pg.nom,
      projets: projets.filter((p) => p.programmeId === pg.id && p.statut !== StatutProjet.ARCHIVE).map((p) => ({ id: p.id, nom: `${p.code} · ${p.nom}`, statut: p.statut })),
    }));
}
