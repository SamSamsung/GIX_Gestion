import "server-only";
import { TypeEntite, referenceFigee, type Centimes, type Id } from "@/domain";
import { getRepositories } from "@/server/data";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { difference, journaliser } from "../audit";
import { HORS_PERIMETRE } from "../commun";
import { RegleMetierError } from "../erreurs";
import { projetAutorise, projetModifiable } from "./acces";

export interface BudgetVue {
  budgetTotal: Centimes | null;
  budgetReference: Centimes | null;
  lignes: { id: Id; categorieId: Id; categorie: string; libelle: string; prevu: Centimes; consomme: Centimes }[];
  totalPrevu: Centimes;
  totalConsomme: Centimes;
  /** La somme des lignes prévues égale le budget total. */
  ventile: boolean;
  heuresSaisies: number;
  categories: { id: Id; libelle: string }[];
  referenceFigee: boolean;
}

export async function obtenirBudget(session: Session, projetId: Id): Promise<BudgetVue> {
  const projet = await projetAutorise(session, projetId, "budget.lire");
  const repos = getRepositories();
  const [lignes, categories, temps] = await Promise.all([
    repos.lignesBudget.lister({ projetId }),
    repos.categoriesBudget.lister(undefined, { trierPar: "libelle" }),
    repos.saisiesTemps.lister({ projetId }),
  ]);
  const cat = new Map(categories.map((c) => [c.id, c.libelle]));
  const totalPrevu = lignes.reduce((s, l) => s + l.prevu, 0);
  return {
    budgetTotal: projet.budgetTotal,
    budgetReference: projet.reference?.budgetTotal ?? null,
    lignes: lignes
      .map((l) => ({ id: l.id, categorieId: l.categorieId, categorie: cat.get(l.categorieId) ?? "—", libelle: l.libelle, prevu: l.prevu, consomme: l.consomme }))
      .sort((a, b) => a.categorie.localeCompare(b.categorie)),
    totalPrevu,
    totalConsomme: lignes.reduce((s, l) => s + l.consomme, 0),
    ventile: projet.budgetTotal !== null && totalPrevu === projet.budgetTotal,
    heuresSaisies: temps.reduce((s, t) => s + t.heures, 0),
    categories: categories.filter((c) => c.actif).map((c) => ({ id: c.id, libelle: c.libelle })),
    referenceFigee: referenceFigee(projet),
  };
}

/** Après la référence, la somme prévue ne peut excéder le budget de référence. */
async function verifierPlafond(projetId: Id, reference: Centimes | null, nouveauTotalPrevu: Centimes) {
  if (reference !== null && nouveauTotalPrevu > reference) {
    throw new RegleMetierError(
      "Le total prévu dépasserait le budget de référence validé. Pour l'augmenter, soumettez une demande de changement « Budget » (onglet Gouvernance).",
    );
  }
}

export async function ajouterLigneBudget(
  session: Session,
  projetId: Id,
  d: { categorieId: Id; libelle: string; prevu: Centimes; consomme: Centimes },
) {
  const projet = await projetModifiable(session, projetId, "budget.modifier");
  const repos = getRepositories();
  if (!(await repos.categoriesBudget.trouverParId(d.categorieId))) throw new RegleMetierError("Catégorie inconnue.");
  const lignes = await repos.lignesBudget.lister({ projetId });
  await verifierPlafond(projetId, projet.reference?.budgetTotal ?? null, lignes.reduce((s, l) => s + l.prevu, 0) + d.prevu);
  const l = await repos.lignesBudget.creer({ projetId, ...d });
  await journaliser(session, { action: "budget.ajouterLigne", entiteType: TypeEntite.LIGNE_BUDGET, entiteId: l.id, projet, apres: d });
}

export async function modifierLigneBudget(session: Session, ligneId: Id, d: { libelle: string; prevu: Centimes; consomme: Centimes }) {
  const repos = getRepositories();
  const ligne = await repos.lignesBudget.trouverParId(ligneId);
  if (!ligne) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, ligne.projetId, "budget.modifier");
  const lignes = await repos.lignesBudget.lister({ projetId: projet.id });
  await verifierPlafond(projet.id, projet.reference?.budgetTotal ?? null, lignes.reduce((s, l) => s + (l.id === ligneId ? d.prevu : l.prevu), 0));
  const diff = difference(ligne, d);
  if (!diff.change) return;
  await repos.lignesBudget.modifier(ligneId, d);
  await journaliser(session, { action: "budget.modifierLigne", entiteType: TypeEntite.LIGNE_BUDGET, entiteId: ligneId, projet, avant: diff.avant, apres: diff.apres });
}

export async function supprimerLigneBudget(session: Session, ligneId: Id) {
  const repos = getRepositories();
  const ligne = await repos.lignesBudget.trouverParId(ligneId);
  if (!ligne) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, ligne.projetId, "budget.modifier");
  if (ligne.consomme > 0) throw new RegleMetierError("Une ligne déjà consommée ne peut pas être supprimée.");
  await repos.lignesBudget.supprimer(ligneId);
  await journaliser(session, { action: "budget.supprimerLigne", entiteType: TypeEntite.LIGNE_BUDGET, entiteId: ligneId, projet, avant: { ...ligne }, apres: null });
}
