import "server-only";
import {
  CHAMPS_REFERENCE,
  LIBELLE_PHASE,
  Phase,
  StatutAction,
  StatutDemande,
  StatutProjet,
  StatutTache,
  TypeChangement,
  TypeEntite,
  TypeNotification,
  evaluerGate,
  libelleCibleGate,
  messageBloquant,
  phaseSuivante,
  type Centimes,
  type Critere,
  type DemandeChangement,
  type DemandePassagePhase,
  type Id,
  type ItemChecklist,
  type Projet,
  type ValeurChangement,
} from "@/domain";
import { aujourdhuiISO } from "@/lib/dates";
import { formaterDate, formaterMontant } from "@/lib/utils";
import { verifierAcces, type Session } from "@/server/access/session";
import { filtreProjets, ressourceProjet } from "@/server/access/perimetre";
import { getRepositories } from "@/server/data";
import { difference, journaliser } from "../audit";
import { chargerProjet, exigerProjetModifiable, nomComplet } from "../commun";
import { RegleMetierError } from "../erreurs";
import { notifier } from "../notifications";
import { droitsSurProjet, projetAutorise, projetModifiable, type DroitsProjet } from "./acces";

// -----------------------------------------------------------------------------
// Évaluation du gate courant
// -----------------------------------------------------------------------------

export interface EvaluationGate {
  phase: Phase;
  cible: string;
  criteres: Critere[];
  checklist: (ItemChecklist & { coche: boolean })[];
  message: string | null;
  pret: boolean;
}

/** Évalue les conditions de sortie de la phase courante (aucun contrôle d'accès : appelé par les services). */
export async function evaluerGateProjet(projet: Projet): Promise<EvaluationGate> {
  const repos = getRepositories();
  const projetId = projet.id;
  const jour = aujourdhuiISO();
  const [modele, livrables, types, lots, jalons, lignes, risques, affectations, actions, taches] = await Promise.all([
    repos.modelesProjet.trouverParId(projet.modeleId),
    repos.livrables.lister({ projetId }),
    repos.typesLivrable.lister(),
    repos.lots.compter({ projetId }),
    repos.jalons.compter({ projetId, estCle: true }),
    repos.lignesBudget.lister({ projetId }),
    repos.risques.compter({ projetId }),
    repos.affectations.lister({ projetId }),
    repos.actions.compter({ projetId, statut: [StatutAction.A_FAIRE, StatutAction.EN_COURS] }),
    repos.taches.lister({ projetId }),
  ]);
  if (!modele) throw new RegleMetierError("Le modèle du projet est introuvable : contactez le chef de département.");
  const exigences = modele.gates[projet.phase];
  const criteres = evaluerGate(exigences, {
    projet,
    livrables,
    libellesTypes: new Map(types.map((t) => [t.id, t.libelle])),
    nbLots: lots,
    nbJalonsCles: jalons,
    totalPrevuBudget: lignes.reduce((s, l) => s + l.prevu, 0),
    nbRisques: risques,
    nbRessourcesActives: affectations.filter((a) => a.dateDebut <= jour && (!a.dateFin || a.dateFin >= jour)).length,
    nbActionsOuvertes: actions,
    nbTachesNonTerminees: taches.filter((t) => t.statut !== StatutTache.TERMINEE).length,
  });
  const message = messageBloquant(projet.phase, criteres);
  return {
    phase: projet.phase,
    cible: libelleCibleGate(projet.phase),
    criteres,
    checklist: exigences.checklist.map((i) => ({ ...i, coche: projet.checklist[i.id] === true })),
    message,
    pret: message === null,
  };
}

// -----------------------------------------------------------------------------
// Vue Gouvernance
// -----------------------------------------------------------------------------

export interface DemandePassageVue extends DemandePassagePhase {
  demandeur: string;
  decideur: string | null;
}
export interface DemandeChangementVue extends DemandeChangement {
  demandeur: string;
  decideur: string | null;
  avantTexte: string;
  apresTexte: string;
}

export const LIBELLE_TYPE_CHANGEMENT: Record<TypeChangement, string> = {
  PERIMETRE: "Périmètre",
  BUDGET: "Budget",
  DATE_CLE: "Date clé",
};
export const LIBELLE_STATUT_DEMANDE: Record<StatutDemande, string> = {
  BROUILLON: "Brouillon",
  SOUMISE: "En attente de décision",
  APPROUVEE: "Approuvée",
  REFUSEE: "Refusée",
  ANNULEE: "Annulée",
};

export function texteValeur(v: ValeurChangement, jalons: ReadonlyMap<Id, string> = new Map()): string {
  switch (v.type) {
    case "PERIMETRE":
      return v.perimetre;
    case "BUDGET":
      return formaterMontant(v.budgetTotal);
    case "DATE_CLE": {
      const cible = v.cible === "DATE_DEBUT" ? "Début" : v.cible === "DATE_FIN" ? "Fin" : `Jalon « ${jalons.get(v.jalonId ?? "") ?? "?"} »`;
      return `${cible} : ${formaterDate(v.date)}`;
    }
  }
}

export interface GouvernanceVue {
  projet: Projet;
  droits: DroitsProjet;
  evaluation: EvaluationGate;
  demandeEnCours: DemandePassageVue | null;
  historique: DemandePassageVue[];
  changements: DemandeChangementVue[];
  jalonsCles: { id: Id; nom: string; datePrevue: string }[];
}

async function nommer(ids: (Id | null)[]) {
  const us = await getRepositories().utilisateurs.lister({ id: [...new Set(ids.filter((x): x is Id => !!x))] });
  return new Map(us.map((u) => [u.id, nomComplet(u)]));
}

export async function obtenirGouvernance(session: Session, projetId: Id): Promise<GouvernanceVue> {
  const projet = await projetAutorise(session, projetId, "projet.lire");
  const droits = droitsSurProjet(session, projet);
  const repos = getRepositories();
  const [evaluation, demandes, changements, jalons] = await Promise.all([
    evaluerGateProjet(projet),
    repos.demandesPassagePhase.lister({ projetId }, { trierPar: "creeLe", ordre: "desc" }),
    droits["changement.lire"] ? repos.demandesChangement.lister({ projetId }, { trierPar: "creeLe", ordre: "desc" }) : Promise.resolve([]),
    repos.jalons.lister({ projetId, estCle: true }, { trierPar: "datePrevue" }),
  ]);
  const noms = await nommer([...demandes, ...changements].flatMap((d) => [d.demandeurId, d.decideurId]));
  const nj = new Map(jalons.map((j) => [j.id, j.nom]));
  const vueD = (d: DemandePassagePhase): DemandePassageVue => ({ ...d, demandeur: noms.get(d.demandeurId) ?? "—", decideur: d.decideurId ? (noms.get(d.decideurId) ?? "—") : null });
  return {
    projet,
    droits,
    evaluation,
    demandeEnCours: demandes.filter((d) => d.statut === StatutDemande.SOUMISE).map(vueD)[0] ?? null,
    historique: demandes.filter((d) => d.statut !== StatutDemande.SOUMISE).map(vueD),
    changements: changements.map((c) => ({
      ...c,
      demandeur: noms.get(c.demandeurId) ?? "—",
      decideur: c.decideurId ? (noms.get(c.decideurId) ?? "—") : null,
      avantTexte: texteValeur(c.valeurAvant, nj),
      apresTexte: texteValeur(c.valeurApres, nj),
    })),
    jalonsCles: jalons.map((j) => ({ id: j.id, nom: j.nom, datePrevue: j.datePrevue })),
  };
}

// -----------------------------------------------------------------------------
// Fiche projet et checklist
// -----------------------------------------------------------------------------

const CHAMPS_FICHE = ["nom", "description", "objectifs", "perimetre", "horsPerimetre", "beneficiaires", "hypothesesContraintes", "dateDebut", "dateFin", "budgetTotal"] as const;
export type DonneesFiche = Pick<Projet, (typeof CHAMPS_FICHE)[number]>;

/**
 * Met à jour la fiche. Une fois la référence figée (sortie de Cadrage),
 * périmètre, budget total et dates ne changent plus que par une demande de changement.
 */
export async function modifierFiche(session: Session, projetId: Id, d: DonneesFiche) {
  const projet = await projetModifiable(session, projetId, "projet.modifier");
  if (await getRepositories().demandesPassagePhase.compter({ projetId, statut: StatutDemande.SOUMISE })) {
    throw new RegleMetierError("Un passage de phase est en attente de décision : la fiche est verrouillée jusqu'à la décision.");
  }
  const maj: Partial<Projet> = {};
  for (const k of CHAMPS_FICHE) (maj as Record<string, unknown>)[k] = d[k];
  if (projet.budgetTotal !== d.budgetTotal) {
    verifierAcces(session, "budget.modifier", ressourceProjet(projet));
  }
  if (projet.reference) {
    for (const champ of CHAMPS_REFERENCE) {
      if (JSON.stringify(projet[champ]) !== JSON.stringify(d[champ])) {
        throw new RegleMetierError("La référence est figée : le périmètre, le budget total et les dates ne changent que par une demande de changement.");
      }
    }
  }
  if (d.dateDebut && d.dateFin && d.dateFin < d.dateDebut) throw new RegleMetierError("La date de fin doit suivre la date de début.");
  const diff = difference(projet, maj);
  if (!diff.change) return "Aucune modification.";
  await getRepositories().projets.modifier(projetId, maj);
  await journaliser(session, { action: "projet.modifier", entiteType: TypeEntite.PROJET, entiteId: projetId, projet, avant: diff.avant, apres: diff.apres });
  return "Fiche projet enregistrée.";
}

export async function cocherChecklist(session: Session, projetId: Id, itemId: string, coche: boolean) {
  const projet = await projetModifiable(session, projetId, "projet.modifier");
  const ev = await evaluerGateProjet(projet);
  if (!ev.checklist.some((i) => i.id === itemId)) throw new RegleMetierError("Cet élément n'appartient pas à la checklist de la phase en cours.");
  if (await getRepositories().demandesPassagePhase.compter({ projetId, statut: StatutDemande.SOUMISE })) {
    throw new RegleMetierError("Un passage de phase est en attente de décision : la checklist est verrouillée.");
  }
  await getRepositories().projets.modifier(projetId, { checklist: { ...projet.checklist, [itemId]: coche } });
  await journaliser(session, { action: "projet.checklist", entiteType: TypeEntite.PROJET, entiteId: projetId, projet, avant: { [itemId]: projet.checklist[itemId] ?? false }, apres: { [itemId]: coche } });
}

// -----------------------------------------------------------------------------
// Passage de phase (gate) — soumission cellule / validation suiveur
// -----------------------------------------------------------------------------

async function appliquerPassagePhase(
  session: Session,
  projet: Projet,
  phaseCible: Phase | null,
) {
  const repos = getRepositories();
  const maj: Partial<Projet> = {};
  if (phaseCible) maj.phase = phaseCible;
  else maj.statut = StatutProjet.ARCHIVE;
  if (projet.phase === Phase.CADRAGE) {
    maj.reference = { perimetre: projet.perimetre, budgetTotal: projet.budgetTotal!, dateDebut: projet.dateDebut!, dateFin: projet.dateFin! };
  }
  await repos.projets.modifier(projet.id, maj);
  await journaliser(session, {
    action: phaseCible ? "projet.phase.changer" : "projet.archiver",
    entiteType: TypeEntite.PROJET,
    entiteId: projet.id,
    projet,
    avant: { phase: projet.phase, statut: projet.statut, reference: projet.reference },
    apres: { phase: maj.phase ?? projet.phase, statut: maj.statut ?? projet.statut, reference: maj.reference ?? projet.reference },
  });
}

export async function soumettrePassage(session: Session, projetId: Id, commentaire: string): Promise<Id> {
  const projet = await projetModifiable(session, projetId, "gate.soumettre");
  const repos = getRepositories();
  if (await repos.demandesPassagePhase.compter({ projetId, statut: StatutDemande.SOUMISE })) {
    throw new RegleMetierError("Une demande de passage est déjà en attente de décision.");
  }
  const ev = await evaluerGateProjet(projet);
  if (!ev.pret) throw new RegleMetierError(ev.message!);
  const maintenant = new Date().toISOString();
  const d = await repos.demandesPassagePhase.creer({
    projetId,
    phaseDepart: projet.phase,
    phaseCible: phaseSuivante(projet.phase),
    statut: StatutDemande.SOUMISE,
    instantaneCriteres: ev.criteres.map((c) => ({ libelle: c.libelle, satisfait: c.satisfait })),
    commentaireDemandeur: commentaire,
    demandeurId: session.utilisateur.id,
    soumiseLe: maintenant,
    decideurId: null,
    decideeLe: null,
    commentaireDecision: null,
  });
  await journaliser(session, { action: "gate.soumettre", entiteType: TypeEntite.DEMANDE_PASSAGE_PHASE, entiteId: d.id, projet, apres: { de: projet.phase, vers: d.phaseCible, criteres: d.instantaneCriteres.length } });
  if (projet.suiveurId !== session.utilisateur.id) {
    await notifier({
      destinataireId: projet.suiveurId,
      type: TypeNotification.DEMANDE_A_TRAITER,
      titre: `Passage en ${ev.cible} à valider : ${projet.nom}`,
      message: `${nomComplet(session.utilisateur)} demande le passage de ${LIBELLE_PHASE[projet.phase]} à ${ev.cible}.`,
      lien: "/projets/decisions",
    });
  }
  return d.id;
}

/** Validation directe de l'étape par le suiveur du projet (lorsqu'aucune demande n'est en attente). */
export async function validerPassageDirect(session: Session, projetId: Id, commentaire: string): Promise<Id> {
  const projet = await projetModifiable(session, projetId, "gate.valider");
  const repos = getRepositories();
  if (await repos.demandesPassagePhase.compter({ projetId, statut: StatutDemande.SOUMISE })) {
    throw new RegleMetierError("Une demande de passage est déjà soumise : approuvez-la ou refusez-la ci-dessous.");
  }
  const ev = await evaluerGateProjet(projet);
  if (!ev.pret) throw new RegleMetierError(ev.message!);
  const maintenant = new Date().toISOString();
  const phaseCible = phaseSuivante(projet.phase);
  const d = await repos.demandesPassagePhase.creer({
    projetId,
    phaseDepart: projet.phase,
    phaseCible,
    statut: StatutDemande.APPROUVEE,
    instantaneCriteres: ev.criteres.map((c) => ({ libelle: c.libelle, satisfait: c.satisfait })),
    commentaireDemandeur: commentaire.trim(),
    demandeurId: session.utilisateur.id,
    soumiseLe: maintenant,
    decideurId: session.utilisateur.id,
    decideeLe: maintenant,
    commentaireDecision: commentaire.trim() || "Validation directe par le suiveur du projet.",
  });
  await journaliser(session, {
    action: "gate.valider",
    entiteType: TypeEntite.DEMANDE_PASSAGE_PHASE,
    entiteId: d.id,
    projet,
    avant: { phase: projet.phase },
    apres: { statut: StatutDemande.APPROUVEE, de: projet.phase, vers: phaseCible, direct: true },
  });
  await appliquerPassagePhase(session, projet, phaseCible);
  if (projet.porteurId && projet.porteurId !== session.utilisateur.id) {
    const cible = phaseCible ? LIBELLE_PHASE[phaseCible] : "Archivage";
    await notifier({
      destinataireId: projet.porteurId,
      type: TypeNotification.DEMANDE_TRAITEE,
      titre: `Passage en ${cible} : ${projet.nom}`,
      message: `Le projet est passé en phase ${cible}.`,
      lien: `/projets/${projet.id}`,
    });
  }
  return d.id;
}

export async function annulerPassage(session: Session, demandeId: Id) {
  const repos = getRepositories();
  const d = await repos.demandesPassagePhase.trouverParId(demandeId);
  if (!d || d.statut !== StatutDemande.SOUMISE) throw new RegleMetierError("Cette demande n'est plus en attente.");
  const projet = await projetAutorise(session, d.projetId, "gate.soumettre");
  if (d.demandeurId !== session.utilisateur.id) throw new RegleMetierError("Seul l'auteur de la demande peut l'annuler.");
  await repos.demandesPassagePhase.modifier(demandeId, { statut: StatutDemande.ANNULEE });
  await journaliser(session, { action: "gate.annuler", entiteType: TypeEntite.DEMANDE_PASSAGE_PHASE, entiteId: demandeId, projet, avant: { statut: d.statut }, apres: { statut: StatutDemande.ANNULEE } });
}

export const LONGUEUR_MIN_MOTIF_REFUS = 10;

/**
 * Décision du suiveur du projet. Les critères sont réévalués au moment de la décision.
 * Sortie de Cadrage : la référence (périmètre, budget, dates) est figée.
 * Sortie de Clôture : le projet est archivé.
 */
export async function deciderPassage(session: Session, demandeId: Id, approuver: boolean, commentaire: string) {
  const repos = getRepositories();
  const d = await repos.demandesPassagePhase.trouverParId(demandeId);
  if (!d) throw new RegleMetierError("Demande introuvable.");
  const projet = await chargerProjet(d.projetId);
  verifierAcces(session, "gate.valider", ressourceProjet(projet));
  if (d.statut !== StatutDemande.SOUMISE) throw new RegleMetierError("Cette demande a déjà été traitée.");
  if (d.demandeurId === session.utilisateur.id) throw new RegleMetierError("Vous ne pouvez pas valider votre propre demande (séparation des pouvoirs).");
  if (projet.phase !== d.phaseDepart) throw new RegleMetierError("Le projet a changé de phase depuis la demande.");
  if (!approuver && commentaire.trim().length < LONGUEUR_MIN_MOTIF_REFUS) throw new RegleMetierError("Expliquez le refus (au moins 10 caractères) : l'équipe saura quoi corriger.");
  exigerProjetModifiable(projet);

  const maintenant = new Date().toISOString();
  if (approuver) {
    const ev = await evaluerGateProjet(projet);
    if (!ev.pret) throw new RegleMetierError(`Les conditions ne sont plus réunies. ${ev.message}`);
  }
  await repos.demandesPassagePhase.modifier(demandeId, {
    statut: approuver ? StatutDemande.APPROUVEE : StatutDemande.REFUSEE,
    decideurId: session.utilisateur.id,
    decideeLe: maintenant,
    commentaireDecision: commentaire.trim() || null,
  });
  await journaliser(session, {
    action: approuver ? "gate.valider" : "gate.refuser",
    entiteType: TypeEntite.DEMANDE_PASSAGE_PHASE,
    entiteId: demandeId,
    projet,
    avant: { statut: d.statut },
    apres: { statut: approuver ? StatutDemande.APPROUVEE : StatutDemande.REFUSEE, commentaire },
  });

  if (approuver) {
    await appliquerPassagePhase(session, projet, d.phaseCible);
  }
  const cible = d.phaseCible ? LIBELLE_PHASE[d.phaseCible] : "Archivage";
  await notifier({
    destinataireId: d.demandeurId,
    type: TypeNotification.DEMANDE_TRAITEE,
    titre: approuver ? `Passage en ${cible} validé : ${projet.nom}` : `Passage en ${cible} refusé : ${projet.nom}`,
    message: commentaire.trim() || (approuver ? "Demande approuvée." : ""),
    lien: `/projets/${projet.id}/gouvernance`,
  });
  if (approuver && projet.porteurId && projet.porteurId !== session.utilisateur.id && projet.porteurId !== d.demandeurId) {
    await notifier({
      destinataireId: projet.porteurId,
      type: TypeNotification.DEMANDE_TRAITEE,
      titre: `Avancement en ${cible} : ${projet.nom}`,
      message: `Le projet est passé en phase ${cible}.`,
      lien: `/projets/${projet.id}`,
    });
  }
}

// -----------------------------------------------------------------------------
// Demandes de changement (référence figée)
// -----------------------------------------------------------------------------

export type DonneesChangement =
  | { type: "PERIMETRE"; perimetre: string }
  | { type: "BUDGET"; budgetTotal: Centimes }
  | { type: "DATE_CLE"; cible: "DATE_DEBUT" | "DATE_FIN" | "JALON"; jalonId: Id | null; date: string };

async function valeurActuelle(projet: Projet, d: DonneesChangement): Promise<ValeurChangement> {
  const ref = projet.reference!;
  switch (d.type) {
    case "PERIMETRE":
      return { type: "PERIMETRE", perimetre: ref.perimetre };
    case "BUDGET":
      return { type: "BUDGET", budgetTotal: ref.budgetTotal };
    case "DATE_CLE": {
      if (d.cible === "JALON") {
        const j = d.jalonId ? await getRepositories().jalons.trouverParId(d.jalonId) : null;
        if (!j || j.projetId !== projet.id || !j.estCle) throw new RegleMetierError("Choisissez un jalon clé du projet.");
        return { type: "DATE_CLE", cible: "JALON", jalonId: j.id, date: j.datePrevue };
      }
      return { type: "DATE_CLE", cible: d.cible, jalonId: null, date: d.cible === "DATE_DEBUT" ? ref.dateDebut : ref.dateFin };
    }
  }
}

export async function soumettreChangement(
  session: Session,
  projetId: Id,
  d: { titre: string; justification: string; impacts: string; valeur: DonneesChangement },
): Promise<Id> {
  const projet = await projetModifiable(session, projetId, "changement.soumettre");
  if (d.valeur.type === "BUDGET") {
    verifierAcces(session, "budget.modifier", ressourceProjet(projet));
  }
  if (!projet.reference) {
    throw new RegleMetierError("La référence n'est pas encore figée (avant la sortie de Cadrage) : modifiez directement la fiche projet.");
  }
  const avant = await valeurActuelle(projet, d.valeur);
  const apres = d.valeur.type === "DATE_CLE" ? { ...d.valeur, jalonId: d.valeur.cible === "JALON" ? d.valeur.jalonId : null } : d.valeur;
  if (JSON.stringify(avant) === JSON.stringify(apres)) throw new RegleMetierError("La nouvelle valeur est identique à la valeur de référence.");
  if (apres.type === "DATE_CLE" && apres.cible !== "JALON") {
    const debut = apres.cible === "DATE_DEBUT" ? apres.date : projet.reference.dateDebut;
    const fin = apres.cible === "DATE_FIN" ? apres.date : projet.reference.dateFin;
    if (fin < debut) throw new RegleMetierError("La date de fin doit suivre la date de début.");
  }
  const repos = getRepositories();
  const c = await repos.demandesChangement.creer({
    projetId,
    type: d.valeur.type,
    titre: d.titre,
    justification: d.justification,
    impacts: d.impacts,
    valeurAvant: avant,
    valeurApres: apres as ValeurChangement,
    statut: StatutDemande.SOUMISE,
    demandeurId: session.utilisateur.id,
    soumiseLe: new Date().toISOString(),
    decideurId: null,
    decideeLe: null,
    commentaireDecision: null,
  });
  await journaliser(session, { action: "changement.soumettre", entiteType: TypeEntite.DEMANDE_CHANGEMENT, entiteId: c.id, projet, avant: { valeur: avant }, apres: { valeur: apres, titre: d.titre } });
  if (projet.suiveurId !== session.utilisateur.id) {
    await notifier({
      destinataireId: projet.suiveurId,
      type: TypeNotification.DEMANDE_A_TRAITER,
      titre: `Demande de changement (${LIBELLE_TYPE_CHANGEMENT[d.valeur.type].toLowerCase()}) : ${projet.nom}`,
      message: d.titre,
      lien: "/projets/decisions",
    });
  }
  return c.id;
}

export async function deciderChangement(session: Session, demandeId: Id, approuver: boolean, commentaire: string) {
  const repos = getRepositories();
  const c = await repos.demandesChangement.trouverParId(demandeId);
  if (!c) throw new RegleMetierError("Demande introuvable.");
  const projet = await chargerProjet(c.projetId);
  verifierAcces(session, "changement.approuver", ressourceProjet(projet));
  if (c.statut !== StatutDemande.SOUMISE) throw new RegleMetierError("Cette demande a déjà été traitée.");
  if (c.demandeurId === session.utilisateur.id) throw new RegleMetierError("Vous ne pouvez pas approuver votre propre demande (séparation des pouvoirs).");
  if (!approuver && commentaire.trim().length < LONGUEUR_MIN_MOTIF_REFUS) throw new RegleMetierError("Expliquez le refus (au moins 10 caractères).");
  exigerProjetModifiable(projet);
  const ref = projet.reference;
  if (!ref) throw new RegleMetierError("Le projet n'a pas de référence figée.");

  const actuelle = await valeurActuelle(projet, c.valeurApres as DonneesChangement);
  if (approuver && JSON.stringify(actuelle) !== JSON.stringify(c.valeurAvant)) {
    throw new RegleMetierError("La référence a changé depuis la demande : elle doit être refaite sur la base de la référence actuelle.");
  }

  const v = c.valeurApres;
  const majProjet: Partial<Projet> = {};
  if (approuver) {
    if (v.type === "PERIMETRE") {
      majProjet.reference = { ...ref, perimetre: v.perimetre };
      majProjet.perimetre = v.perimetre;
    } else if (v.type === "BUDGET") {
      const [parcours] = await repos.parcours.lister({ projetId: projet.id });
      if (
        parcours &&
        (parcours.statutAdmin === "ACTE_ENGAGEMENT_SIGNE" || parcours.marche.acteEngagementSigne) &&
        parcours.marche.montantEngageCentimes !== null &&
        v.budgetTotal < parcours.marche.montantEngageCentimes
      ) {
        throw new RegleMetierError(
          `Impossible de réduire le budget en dessous du montant engagé par l'acte d'engagement (${formaterMontant(parcours.marche.montantEngageCentimes)}) : point de non-retour sur le financement.`,
        );
      }
      const prevu = (await repos.lignesBudget.lister({ projetId: projet.id })).reduce((s, l) => s + l.prevu, 0);
      if (v.budgetTotal < prevu) throw new RegleMetierError(`Le nouveau budget (${formaterMontant(v.budgetTotal)}) est inférieur au budget déjà ventilé (${formaterMontant(prevu)}).`);
      majProjet.reference = { ...ref, budgetTotal: v.budgetTotal };
      majProjet.budgetTotal = v.budgetTotal;
    } else if (v.cible === "DATE_DEBUT") {
      majProjet.reference = { ...ref, dateDebut: v.date };
      majProjet.dateDebut = v.date;
    } else if (v.cible === "DATE_FIN") {
      majProjet.reference = { ...ref, dateFin: v.date };
      majProjet.dateFin = v.date;
    }
  }
  await repos.demandesChangement.modifier(demandeId, {
    statut: approuver ? StatutDemande.APPROUVEE : StatutDemande.REFUSEE,
    decideurId: session.utilisateur.id,
    decideeLe: new Date().toISOString(),
    commentaireDecision: commentaire.trim() || null,
  });
  await journaliser(session, {
    action: approuver ? "changement.approuver" : "changement.refuser",
    entiteType: TypeEntite.DEMANDE_CHANGEMENT,
    entiteId: demandeId,
    projet,
    avant: { statut: c.statut },
    apres: { statut: approuver ? StatutDemande.APPROUVEE : StatutDemande.REFUSEE, commentaire },
  });
  if (approuver) {
    if (v.type === "DATE_CLE" && v.cible === "JALON" && v.jalonId) {
      const j = await repos.jalons.trouverParId(v.jalonId);
      await repos.jalons.modifier(v.jalonId, { datePrevue: v.date });
      await journaliser(session, { action: "jalon.modifier", entiteType: TypeEntite.JALON, entiteId: v.jalonId, projet, avant: { datePrevue: j?.datePrevue }, apres: { datePrevue: v.date, demandeChangement: demandeId } });
    } else {
      await repos.projets.modifier(projet.id, majProjet);
      await journaliser(session, { action: "projet.reference.modifier", entiteType: TypeEntite.PROJET, entiteId: projet.id, projet, avant: { reference: ref }, apres: { reference: majProjet.reference, demandeChangement: demandeId } });
    }
  }
  await notifier({
    destinataireId: c.demandeurId,
    type: TypeNotification.DEMANDE_TRAITEE,
    titre: `Changement ${approuver ? "approuvé" : "refusé"} : ${c.titre}`,
    message: commentaire.trim() || (approuver ? "La référence du projet est mise à jour." : ""),
    lien: `/projets/${projet.id}/gouvernance`,
  });
}

// -----------------------------------------------------------------------------
// Décisions en attente (Vue Suiveur de projet)
// -----------------------------------------------------------------------------

export interface DecisionsEnAttente {
  passages: (DemandePassageVue & { projet: { id: Id; code: string; nom: string }; criteresActuels: Critere[]; pretActuel: boolean })[];
  changements: (DemandeChangementVue & { projet: { id: Id; code: string; nom: string } })[];
}

export async function listerDecisionsEnAttente(session: Session): Promise<DecisionsEnAttente> {
  const repos = getRepositories();
  const pGate = await repos.projets.lister(filtreProjets(session.contexte, "gate.valider"));
  const pChg = await repos.projets.lister(filtreProjets(session.contexte, "changement.approuver"));
  const [dpp, dch, jalons] = await Promise.all([
    repos.demandesPassagePhase.lister({ projetId: pGate.map((p) => p.id), statut: StatutDemande.SOUMISE }, { trierPar: "soumiseLe" }),
    repos.demandesChangement.lister({ projetId: pChg.map((p) => p.id), statut: StatutDemande.SOUMISE }, { trierPar: "soumiseLe" }),
    repos.jalons.lister({ projetId: pChg.map((p) => p.id), estCle: true }),
  ]);
  const projets = new Map([...pGate, ...pChg].map((p) => [p.id, p]));
  const noms = await nommer([...dpp, ...dch].map((d) => d.demandeurId));
  const nj = new Map(jalons.map((j) => [j.id, j.nom]));
  const resume = (id: Id) => {
    const p = projets.get(id)!;
    return { id: p.id, code: p.code, nom: p.nom };
  };
  return {
    passages: await Promise.all(
      dpp.map(async (d) => {
        const ev = await evaluerGateProjet(projets.get(d.projetId)!);
        return { ...d, demandeur: noms.get(d.demandeurId) ?? "—", decideur: null, projet: resume(d.projetId), criteresActuels: ev.criteres, pretActuel: ev.pret };
      }),
    ),
    changements: dch.map((c) => ({
      ...c,
      demandeur: noms.get(c.demandeurId) ?? "—",
      decideur: null,
      avantTexte: texteValeur(c.valeurAvant, nj),
      apresTexte: texteValeur(c.valeurApres, nj),
      projet: resume(c.projetId),
    })),
  };
}
