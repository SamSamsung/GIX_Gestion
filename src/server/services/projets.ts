import "server-only";
import {
  StatutBrancheAdmin,
  StatutBrancheEssais,
  estPointNonRetourFinancement,
  type Id,
  type Meteo,
  type Phase,
  type Projet,
  type StatutProjet,
} from "@/domain";
import { getRepositories } from "@/server/data";
import { projetsVisiblesPour, ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";

export interface ResumeParcours {
  stbSoumis: boolean;
  cdcStatut: "NON_DEMARRE" | "EN_COURS" | "FINALISE" | "NON_REQUIS";
  statutAdmin: StatutBrancheAdmin;
  statutEssais: StatutBrancheEssais;
  acteEngagementSigne: boolean;
  campagneSubjectiveOuverte: boolean;
}

export interface ProjetResume {
  id: Id;
  code: string;
  nom: string;
  phase: Phase;
  statut: StatutProjet;
  meteo: Meteo | null;
  meteoLe: string | null;
  couleur: string;
  programme: { id: Id; nom: string } | null;
  suiveur: { id: Id; nom: string };
  porteur: { id: Id; nom: string } | null;
  cellule: { id: Id; libelle: string };
  estSuiveur: boolean;
  estPorteur: boolean;
  parcours: ResumeParcours;
}

const resumeParcoursDefaut = (): ResumeParcours => ({
  stbSoumis: false,
  cdcStatut: "NON_DEMARRE",
  statutAdmin: StatutBrancheAdmin.NON_DEMARREE,
  statutEssais: StatutBrancheEssais.NON_DEMARREE,
  acteEngagementSigne: false,
  campagneSubjectiveOuverte: false,
});

/** Projets visibles par l'utilisateur, filtrés à la source selon son périmètre. */
export async function listerProjetsVisibles(session: Session): Promise<ProjetResume[]> {
  const repos = getRepositories();
  const projets = await projetsVisiblesPour(repos, session.contexte, "projet.lire", { trierPar: "code" });
  if (projets.length === 0) return [];

  const ids = projets.map((p) => p.id);
  const progIds = unique(projets.map((p) => p.programmeId).filter((x): x is Id => !!x));
  const userIds = unique([
    ...projets.map((p) => p.suiveurId),
    ...projets.map((p) => p.porteurId).filter((x): x is Id => !!x),
  ]);

  const [programmes, utilisateurs, cellules, parcoursListe] = await Promise.all([
    progIds.length ? repos.programmes.lister({ id: progIds }) : Promise.resolve([]),
    userIds.length ? repos.utilisateurs.lister({ id: userIds }) : Promise.resolve([]),
    repos.cellules.lister({ id: unique(projets.map((p) => p.celluleId)) }),
    repos.parcours.lister({ projetId: ids }),
  ]);
  const prg = new Map(programmes.map((p) => [p.id, p]));
  const usr = new Map(utilisateurs.map((u) => [u.id, u]));
  const cel = new Map(cellules.map((c) => [c.id, c]));
  const parc = new Map(parcoursListe.map((d) => [d.projetId, d]));

  return projets.map((p) => {
    const suiveur = usr.get(p.suiveurId);
    const porteur = p.porteurId ? usr.get(p.porteurId) : undefined;
    const prog = p.programmeId ? prg.get(p.programmeId) : undefined;
    const d = parc.get(p.id);
    return {
      id: p.id,
      code: p.code,
      nom: p.nom,
      phase: p.phase,
      statut: p.statut,
      meteo: p.derniereMeteo,
      meteoLe: p.derniereMeteoLe,
      couleur: p.couleur,
      programme: prog ? { id: prog.id, nom: prog.nom } : null,
      suiveur: { id: p.suiveurId, nom: suiveur ? `${suiveur.prenom} ${suiveur.nom}` : "—" },
      porteur: p.porteurId ? { id: p.porteurId, nom: porteur ? `${porteur.prenom} ${porteur.nom}` : "—" } : null,
      cellule: { id: p.celluleId, libelle: cel.get(p.celluleId)?.libelle ?? "—" },
      estSuiveur: p.suiveurId === session.utilisateur.id,
      estPorteur: p.porteurId === session.utilisateur.id,
      parcours: d
        ? {
            stbSoumis: d.stb.soumis,
            cdcStatut: d.cdc.statut,
            statutAdmin: d.statutAdmin,
            statutEssais: d.statutEssais,
            acteEngagementSigne: estPointNonRetourFinancement(d),
            campagneSubjectiveOuverte: d.programmeEssai.campagneSubjectiveStatut === "OUVERTE",
          }
        : resumeParcoursDefaut(),
    };
  });
}

/** Lecture d'un projet avec contrôle rôle + périmètre. */
export async function obtenirProjet(session: Session, projetId: Id): Promise<Projet> {
  const projet = await getRepositories().projets.trouverParId(projetId);
  // Même message que pour un refus : on ne révèle pas l'existence d'un projet hors périmètre.
  if (!projet || projet.supprimeLe) throw new AccesRefuseError("Cet élément est hors de votre périmètre.");
  verifierAcces(session, "projet.lire", ressourceProjet(projet));
  return projet;
}

export interface ProjetPorteurVue extends ProjetResume {
  description: string;
  avancement: number;
  dateDebut: string | null;
  dateFin: string | null;
  tachesTotal: number;
  tachesTerminees: number;
  prochainsJalons: { id: Id; nom: string; datePrevue: string; estCle: boolean }[];
}

/** Vue Porteur de projet (opérateur) : consultation seule des projets qu'il a demandés. */
export async function obtenirVuePorteur(session: Session): Promise<ProjetPorteurVue[]> {
  const repos = getRepositories();
  const projets = await repos.projets.lister({ porteurId: session.utilisateur.id, supprimeLe: null }, { trierPar: "code" });
  if (projets.length === 0) return [];
  const ids = projets.map((p) => p.id);
  const progIds = unique(projets.map((p) => p.programmeId).filter((x): x is Id => !!x));
  const userIds = unique([...projets.map((p) => p.suiveurId), session.utilisateur.id]);
  const [programmes, utilisateurs, cellules, taches, jalons, parcoursListe] = await Promise.all([
    progIds.length ? repos.programmes.lister({ id: progIds }) : Promise.resolve([]),
    repos.utilisateurs.lister({ id: userIds }),
    repos.cellules.lister({ id: unique(projets.map((p) => p.celluleId)) }),
    repos.taches.lister({ projetId: ids }),
    repos.jalons.lister({ projetId: ids }, { trierPar: "datePrevue" }),
    repos.parcours.lister({ projetId: ids }),
  ]);
  const prg = new Map(programmes.map((p) => [p.id, p]));
  const usr = new Map(utilisateurs.map((u) => [u.id, u]));
  const cel = new Map(cellules.map((c) => [c.id, c]));
  const parc = new Map(parcoursListe.map((d) => [d.projetId, d]));

  return projets.map((p) => {
    const ts = taches.filter((t) => t.projetId === p.id);
    const poids = ts.reduce((s, t) => s + (t.chargeEstimeeHeures && t.chargeEstimeeHeures > 0 ? t.chargeEstimeeHeures : 1), 0);
    const somme = ts.reduce((s, t) => s + (t.chargeEstimeeHeures && t.chargeEstimeeHeures > 0 ? t.chargeEstimeeHeures : 1) * t.avancement, 0);
    const avancement = poids ? Math.round(somme / poids) : 0;
    const suiveur = usr.get(p.suiveurId);
    const porteur = p.porteurId ? usr.get(p.porteurId) : undefined;
    const prog = p.programmeId ? prg.get(p.programmeId) : undefined;
    const d = parc.get(p.id);
    return {
      id: p.id,
      code: p.code,
      nom: p.nom,
      description: p.description,
      phase: p.phase,
      statut: p.statut,
      meteo: p.derniereMeteo,
      meteoLe: p.derniereMeteoLe,
      couleur: p.couleur,
      programme: prog ? { id: prog.id, nom: prog.nom } : null,
      suiveur: { id: p.suiveurId, nom: suiveur ? `${suiveur.prenom} ${suiveur.nom}` : "—" },
      porteur: p.porteurId ? { id: p.porteurId, nom: porteur ? `${porteur.prenom} ${porteur.nom}` : "—" } : null,
      cellule: { id: p.celluleId, libelle: cel.get(p.celluleId)?.libelle ?? "—" },
      estSuiveur: p.suiveurId === session.utilisateur.id,
      estPorteur: true,
      avancement,
      dateDebut: p.reference?.dateDebut ?? p.dateDebut,
      dateFin: p.reference?.dateFin ?? p.dateFin,
      tachesTotal: ts.length,
      tachesTerminees: ts.filter((t) => t.statut === "TERMINEE").length,
      prochainsJalons: jalons
        .filter((j) => j.projetId === p.id && !j.dateReelle)
        .slice(0, 3)
        .map((j) => ({ id: j.id, nom: j.nom, datePrevue: j.datePrevue, estCle: j.estCle })),
      parcours: d
        ? {
            stbSoumis: d.stb.soumis,
            cdcStatut: d.cdc.statut,
            statutAdmin: d.statutAdmin,
            statutEssais: d.statutEssais,
            acteEngagementSigne: estPointNonRetourFinancement(d),
            campagneSubjectiveOuverte: d.programmeEssai.campagneSubjectiveStatut === "OUVERTE",
          }
        : resumeParcoursDefaut(),
    };
  });
}

const unique = <T>(l: T[]) => [...new Set(l)];
