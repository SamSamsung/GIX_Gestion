import "server-only";
import {
  StatutAction,
  StatutRisque,
  TypeEntite,
  criticite,
  type ActionProjet,
  type Id,
  type Niveau,
  type Risque,
} from "@/domain";
import { aujourdhuiISO } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { difference, journaliser } from "../audit";
import { HORS_PERIMETRE, nomComplet } from "../commun";
import { RegleMetierError } from "../erreurs";
import { projetAutorise, projetModifiable } from "./acces";

export interface RisqueVue extends Risque {
  proprietaire: string;
  actions: (ActionProjet & { responsable: string; enRetard: boolean })[];
}

export async function obtenirRisques(session: Session, projetId: Id) {
  const projet = await projetAutorise(session, projetId, "risque.lire");
  const repos = getRepositories();
  const [risques, actions, affectations] = await Promise.all([
    repos.risques.lister({ projetId }),
    repos.actions.lister({ projetId }, { trierPar: "echeance" }),
    repos.affectations.lister({ projetId }),
  ]);
  const ids = [...new Set([projet.porteurId, ...affectations.map((a) => a.utilisateurId), ...risques.map((r) => r.proprietaireId), ...actions.map((a) => a.responsableId)])];
  const users = await repos.utilisateurs.lister({ id: ids }, { trierPar: "nom" });
  const nom = new Map(users.map((u) => [u.id, nomComplet(u)]));
  const jour = aujourdhuiISO();
  const ouverte = (a: ActionProjet) => a.statut === StatutAction.A_FAIRE || a.statut === StatutAction.EN_COURS;
  const enrichir = (a: ActionProjet) => ({ ...a, responsable: nom.get(a.responsableId) ?? "—", enRetard: ouverte(a) && a.echeance < jour });

  const vues: RisqueVue[] = risques
    .map((r) => ({ ...r, proprietaire: nom.get(r.proprietaireId) ?? "—", actions: actions.filter((a) => a.risqueId === r.id).map(enrichir) }))
    .sort((a, b) => Number(a.statut === StatutRisque.CLOS) - Number(b.statut === StatutRisque.CLOS) || b.criticite - a.criticite);
  return {
    risques: vues,
    actionsLibres: actions.filter((a) => !a.risqueId).map(enrichir),
    personnes: users.filter((u) => u.actif && ids.includes(u.id)).map((u) => ({ id: u.id, nom: nomComplet(u) })),
  };
}

export interface DonneesRisque {
  titre: string;
  description: string;
  probabilite: Niveau;
  impact: Niveau;
  proprietaireId: Id;
}

export async function creerRisque(session: Session, projetId: Id, d: DonneesRisque) {
  const projet = await projetModifiable(session, projetId, "risque.gerer");
  const r = await getRepositories().risques.creer({ projetId, ...d, criticite: criticite(d.probabilite, d.impact), statut: StatutRisque.OUVERT });
  await journaliser(session, { action: "risque.creer", entiteType: TypeEntite.RISQUE, entiteId: r.id, projet, apres: { ...d, criticite: r.criticite } });
}

export async function modifierRisque(session: Session, risqueId: Id, d: DonneesRisque & { statut: StatutRisque }) {
  const repos = getRepositories();
  const r = await repos.risques.trouverParId(risqueId);
  if (!r) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, r.projetId, "risque.gerer");
  if (d.statut === StatutRisque.CLOS) {
    const ouvertes = (await repos.actions.lister({ risqueId })).filter((a) => a.statut === StatutAction.A_FAIRE || a.statut === StatutAction.EN_COURS);
    if (ouvertes.length) throw new RegleMetierError(`Clôturez ou annulez d'abord les ${ouvertes.length} action(s) ouvertes de ce risque.`);
  }
  const maj = { ...d, criticite: criticite(d.probabilite, d.impact) };
  const diff = difference(r, maj);
  if (!diff.change) return;
  await repos.risques.modifier(risqueId, maj);
  await journaliser(session, { action: "risque.modifier", entiteType: TypeEntite.RISQUE, entiteId: risqueId, projet, avant: diff.avant, apres: diff.apres });
}

export async function creerAction(
  session: Session,
  projetId: Id,
  d: { risqueId: Id | null; titre: string; responsableId: Id; echeance: string },
) {
  const projet = await projetModifiable(session, projetId, "risque.gerer");
  if (d.risqueId) {
    const r = await getRepositories().risques.trouverParId(d.risqueId);
    if (!r || r.projetId !== projetId) throw new RegleMetierError("Risque inconnu.");
    if (r.statut === StatutRisque.CLOS) throw new RegleMetierError("Ce risque est clos.");
  }
  const a = await getRepositories().actions.creer({ projetId, ...d, statut: StatutAction.A_FAIRE });
  if (d.risqueId) await getRepositories().risques.modifier(d.risqueId, { statut: StatutRisque.EN_TRAITEMENT });
  await journaliser(session, { action: "action.creer", entiteType: TypeEntite.ACTION, entiteId: a.id, projet, apres: d });
}

export async function changerStatutAction(session: Session, actionId: Id, statut: StatutAction) {
  const repos = getRepositories();
  const a = await repos.actions.trouverParId(actionId);
  if (!a) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, a.projetId, "risque.gerer");
  if (a.statut === statut) return;
  await repos.actions.modifier(actionId, { statut });
  await journaliser(session, { action: "action.modifier", entiteType: TypeEntite.ACTION, entiteId: actionId, projet, avant: { statut: a.statut }, apres: { statut } });
}
