import "server-only";
import {
  SEUIL_CRITICITE_ELEVEE,
  StatutAction,
  StatutBlocage,
  StatutBrancheAdmin,
  StatutBrancheEssais,
  StatutDemande,
  StatutLivrable,
  StatutRisque,
  StatutTache,
  autoriser,
  creerDossierParcoursInitial,
  estPointNonRetourFinancement,
  type Centimes,
  type EtatMeteo,
  type Id,
  type Projet,
  type Tache,
} from "@/domain";
import { aujourdhuiISO } from "@/lib/dates";
import { ressourceProjet } from "@/server/access/perimetre";
import { getRepositories } from "@/server/data";
import type { Session } from "@/server/access/session";
import { nomComplet } from "../commun";
import type { ResumeParcours } from "../projets";
import { droitsSurProjet, projetAutorise, type DroitsProjet } from "./acces";
import { etatsMeteo } from "./meteo";
import { evaluerGateProjet } from "./gouvernance";

/** Avancement global : moyenne des tâches pondérée par la charge estimée (1 h par défaut). */
export function avancementPondere(taches: Pick<Tache, "avancement" | "chargeEstimeeHeures">[]): number {
  if (taches.length === 0) return 0;
  let poids = 0;
  let somme = 0;
  for (const t of taches) {
    const p = t.chargeEstimeeHeures && t.chargeEstimeeHeures > 0 ? t.chargeEstimeeHeures : 1;
    poids += p;
    somme += p * t.avancement;
  }
  return Math.round(somme / poids);
}

export interface EnTeteProjet {
  projet: Projet;
  programme: { id: Id; nom: string } | null;
  suiveur: string;
  porteur: string | null;
  cellule: string;
  etatMeteo: EtatMeteo;
  droits: DroitsProjet;
  gate: { cible: string; message: string | null; pret: boolean; demandeEnAttente: boolean };
  parcours: ResumeParcours;
  peutTelechargerFiche: boolean;
}

export async function obtenirEnTeteProjet(session: Session, projetId: Id): Promise<EnTeteProjet> {
  const projet = await projetAutorise(session, projetId, "projet.lire");
  const repos = getRepositories();
  const [programme, suiveur, porteur, cellule, etats, ev, enAttente, parcoursListe] = await Promise.all([
    projet.programmeId ? repos.programmes.trouverParId(projet.programmeId) : Promise.resolve(null),
    repos.utilisateurs.trouverParId(projet.suiveurId),
    projet.porteurId ? repos.utilisateurs.trouverParId(projet.porteurId) : Promise.resolve(null),
    repos.cellules.trouverParId(projet.celluleId),
    etatsMeteo([projet]),
    evaluerGateProjet(projet),
    repos.demandesPassagePhase.compter({ projetId, statut: StatutDemande.SOUMISE }),
    repos.parcours.lister({ projetId }),
  ]);
  const d = parcoursListe[0] ?? creerDossierParcoursInitial(projet);
  return {
    projet,
    programme: programme ? { id: programme.id, nom: programme.nom } : null,
    suiveur: nomComplet(suiveur),
    porteur: porteur ? nomComplet(porteur) : null,
    cellule: cellule?.libelle ?? "—",
    etatMeteo: etats.get(projet.id)!,
    droits: droitsSurProjet(session, projet),
    gate: { cible: ev.cible, message: ev.message, pret: ev.pret, demandeEnAttente: enAttente > 0 },
    parcours: {
      stbSoumis: d.stb.soumis,
      cdcStatut: d.cdc.statut,
      statutAdmin: d.statutAdmin ?? StatutBrancheAdmin.NON_DEMARREE,
      statutEssais: d.statutEssais ?? StatutBrancheEssais.NON_DEMARREE,
      acteEngagementSigne: estPointNonRetourFinancement(d),
      campagneSubjectiveOuverte: d.programmeEssai.campagneSubjectiveStatut === "OUVERTE",
    },
    peutTelechargerFiche: autoriser(session.contexte, "ficheDescriptive.telecharger", ressourceProjet(projet)).autorise,
  };
}

export interface SyntheseProjet {
  avancement: number;
  taches: { total: number; terminees: number; enRetard: number; bloquees: number };
  budget: { total: Centimes | null; consomme: Centimes; prevu: Centimes } | null;
  prochainsJalons: { id: Id; nom: string; datePrevue: string; estCle: boolean; enRetard: boolean }[];
  risquesEleves: { id: Id; titre: string; criticite: number }[] | null;
  actionsEnRetard: number | null;
  livrablesAValider: number | null;
  blocagesOuverts: number | null;
  heuresSaisies: number;
}

export async function obtenirSynthese(session: Session, projetId: Id): Promise<SyntheseProjet> {
  const projet = await projetAutorise(session, projetId, "projet.lire");
  const d = droitsSurProjet(session, projet);
  const repos = getRepositories();
  const [taches, lignes, jalons, risques, actions, livrables, types, blocages, temps] = await Promise.all([
    repos.taches.lister({ projetId }),
    d["budget.lire"] ? repos.lignesBudget.lister({ projetId }) : Promise.resolve(null),
    repos.jalons.lister({ projetId }, { trierPar: "datePrevue" }),
    d["risque.lire"] ? repos.risques.lister({ projetId }) : Promise.resolve(null),
    d["risque.lire"] ? repos.actions.lister({ projetId }) : Promise.resolve(null),
    repos.livrables.lister({ projetId, statut: StatutLivrable.DEPOSE }),
    repos.typesLivrable.lister(),
    d["blocage.lire"] ? repos.blocages.compter({ projetId, statut: StatutBlocage.OUVERT }) : Promise.resolve(null),
    repos.saisiesTemps.lister({ projetId }),
  ]);
  const adminTypeIds = new Set(types.filter((t) => t.validationAdministrative).map((t) => t.id));
  const livVal =
    d["livrable.valider"] || d["livrable.validerAdmin"]
      ? livrables.filter((l) => (adminTypeIds.has(l.typeLivrableId) ? d["livrable.validerAdmin"] : d["livrable.valider"])).length
      : null;
  const jour = aujourdhuiISO();
  return {
    avancement: avancementPondere(taches),
    taches: {
      total: taches.length,
      terminees: taches.filter((t) => t.statut === StatutTache.TERMINEE).length,
      enRetard: taches.filter((t) => t.statut !== StatutTache.TERMINEE && !!t.dateEcheance && t.dateEcheance < jour).length,
      bloquees: taches.filter((t) => t.statut === StatutTache.BLOQUEE).length,
    },
    budget: lignes
      ? { total: projet.budgetTotal, consomme: lignes.reduce((s, l) => s + l.consomme, 0), prevu: lignes.reduce((s, l) => s + l.prevu, 0) }
      : null,
    prochainsJalons: jalons
      .filter((j) => !j.dateReelle)
      .slice(0, 4)
      .map((j) => ({ id: j.id, nom: j.nom, datePrevue: j.datePrevue, estCle: j.estCle, enRetard: j.datePrevue < jour })),
    risquesEleves: risques
      ? risques
          .filter((r) => r.statut !== StatutRisque.CLOS && r.criticite >= SEUIL_CRITICITE_ELEVEE)
          .sort((a, b) => b.criticite - a.criticite)
          .map((r) => ({ id: r.id, titre: r.titre, criticite: r.criticite }))
      : null,
    actionsEnRetard: actions
      ? actions.filter((a) => (a.statut === StatutAction.A_FAIRE || a.statut === StatutAction.EN_COURS) && a.echeance < jour).length
      : null,
    livrablesAValider: livVal,
    blocagesOuverts: blocages,
    heuresSaisies: temps.reduce((s, t) => s + t.heures, 0),
  };
}
