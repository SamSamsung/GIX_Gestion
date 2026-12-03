/**
 * Moteur d'évaluation des gates (pur, sans accès aux données).
 * Il dit, critère par critère, ce qui manque pour SORTIR de la phase courante,
 * et produit le message « Pour passer en X, il manque : … ».
 */
import type { ChampProjetExigible, ExigencesGate, Id, Projet } from "./entities";
import { StatutLivrable } from "./enums";
import { LIBELLE_PHASE, phaseSuivante } from "./lifecycle";

export const LIBELLE_CHAMP: Record<ChampProjetExigible, string> = {
  objectifs: "les objectifs",
  perimetre: "le périmètre",
  horsPerimetre: "le hors-périmètre",
  beneficiaires: "les bénéficiaires",
  hypothesesContraintes: "les hypothèses et contraintes",
  dateDebut: "la date de début",
  dateFin: "la date de fin",
  budgetTotal: "le budget total",
};

export type CategorieCritere = "fiche" | "checklist" | "livrable" | "structure";

export interface Critere {
  id: string;
  categorie: CategorieCritere;
  /** Formulé comme une exigence (« Périmètre renseigné »). */
  libelle: string;
  /** Formulé comme un manque (« le périmètre »), pour le message bloquant. */
  manque: string;
  satisfait: boolean;
  /** Onglet du projet où agir. */
  onglet: "" | "/gouvernance" | "/planning" | "/equipe" | "/budget" | "/risques" | "/livrables";
}

/** Faits sur le projet nécessaires à l'évaluation (fournis par le service). */
export interface FaitsGate {
  projet: Pick<Projet, ChampProjetExigible | "checklist" | "phase">;
  livrables: { typeLivrableId: Id; statut: StatutLivrable }[];
  libellesTypes: ReadonlyMap<Id, string>;
  nbLots: number;
  nbJalonsCles: number;
  totalPrevuBudget: number;
  nbRisques: number;
  nbRessourcesActives: number;
  nbActionsOuvertes: number;
  nbTachesNonTerminees: number;
}

const renseigne = (v: unknown) => (typeof v === "string" ? v.trim().length > 0 : v !== null && v !== undefined);

export function evaluerGate(exigences: ExigencesGate, f: FaitsGate): Critere[] {
  const c: Critere[] = [];
  for (const champ of exigences.champsObligatoires) {
    const l = LIBELLE_CHAMP[champ];
    c.push({ id: `champ:${champ}`, categorie: "fiche", libelle: `Fiche : ${l}`, manque: l, satisfait: renseigne(f.projet[champ]), onglet: "/gouvernance" });
  }
  for (const item of exigences.checklist) {
    c.push({ id: `check:${item.id}`, categorie: "checklist", libelle: item.libelle, manque: `« ${item.libelle} » (checklist)`, satisfait: f.projet.checklist[item.id] === true, onglet: "/gouvernance" });
  }
  for (const typeId of exigences.typesLivrablesRequis) {
    const t = f.libellesTypes.get(typeId) ?? typeId;
    const ok = f.livrables.some((l) => l.typeLivrableId === typeId && l.statut === StatutLivrable.VALIDE);
    c.push({ id: `livrable:${typeId}`, categorie: "livrable", libelle: `Livrable validé : ${t}`, manque: `le livrable « ${t} » validé`, satisfait: ok, onglet: "/livrables" });
  }
  const s = (id: string, libelle: string, manque: string, satisfait: boolean, onglet: Critere["onglet"]) =>
    c.push({ id, categorie: "structure", libelle, manque, satisfait, onglet });
  if (exigences.auMoinsUnLot) s("lots", "Au moins un lot", "au moins un lot", f.nbLots > 0, "/planning");
  if (exigences.auMoinsUnJalonCle) s("jalons", "Au moins un jalon clé", "au moins un jalon clé", f.nbJalonsCles > 0, "/planning");
  if (exigences.budgetVentile) {
    const total = f.projet.budgetTotal;
    s("budget", "Budget ventilé (somme des lignes = budget total)", "la ventilation complète du budget", total !== null && total > 0 && f.totalPrevuBudget === total, "/budget");
  }
  if (exigences.risquesIdentifies) s("risques", "Au moins un risque identifié", "au moins un risque identifié", f.nbRisques > 0, "/risques");
  if (exigences.ressourcesAffectees) s("ressources", "Au moins une ressource affectée", "au moins une ressource affectée", f.nbRessourcesActives > 0, "/equipe");
  if (exigences.actionsCloses) s("actions", "Toutes les actions closes", `la clôture des actions ouvertes (${f.nbActionsOuvertes})`, f.nbActionsOuvertes === 0, "/risques");
  if (exigences.toutesTachesTerminees) s("taches", "Toutes les tâches terminées", `l'achèvement des tâches (${f.nbTachesNonTerminees} restante(s))`, f.nbTachesNonTerminees === 0, "/planning");
  return c;
}

/** Libellé de la cible du gate : phase suivante, ou archivage en sortie de Clôture. */
export function libelleCibleGate(phase: Projet["phase"]): string {
  const s = phaseSuivante(phase);
  return s ? LIBELLE_PHASE[s] : "Archivage";
}

/** « Pour passer en Planification, il manque : … » ou null si tout est réuni. */
export function messageBloquant(phase: Projet["phase"], criteres: Critere[]): string | null {
  const manquants = criteres.filter((c) => !c.satisfait).map((c) => c.manque);
  if (manquants.length === 0) return null;
  const cible = phaseSuivante(phase);
  const debut = cible ? `Pour passer en ${LIBELLE_PHASE[cible]}` : "Pour archiver le projet";
  return `${debut}, il manque : ${manquants.join(" ; ")}.`;
}

/** Champs de la référence, figés à la sortie de Cadrage. */
export const CHAMPS_REFERENCE = ["perimetre", "budgetTotal", "dateDebut", "dateFin"] as const;
