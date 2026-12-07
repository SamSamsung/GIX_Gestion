"use server";

/**
 * Server Actions de la Vue Projet. Chaque action : session → lecture typée
 * du formulaire (zod) → service (contrôle d'accès + règles) → revalidation.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Meteo, ORDRE_PHASES, StatutAction, StatutRisque } from "@/domain";
import type { EtatAction } from "@/lib/etat-action";
import { analyser, champ } from "@/lib/formulaire";
import { exigerSession } from "@/server/access/session";
import { resoudreBlocage } from "@/server/services/blocages";
import { executer } from "@/server/services/executer-action";
import { ajouterLigneBudget, modifierLigneBudget, supprimerLigneBudget } from "@/server/services/projet/budget";
import { creerProjet } from "@/server/services/projet/creation";
import {
  annulerPassage,
  cocherChecklist,
  modifierFiche,
  soumettreChangement,
  soumettrePassage,
  type DonneesChangement,
} from "@/server/services/projet/gouvernance";
import { affecterRessource, changerSuiveurProjet, modifierAffectation, retirerRessource } from "@/server/services/projet/equipe";
import { creerLivrableAttendu, rejeterLivrable, validerLivrable } from "@/server/services/projet/livrables-projet";
import { publierMeteo } from "@/server/services/projet/meteo";
import {
  creerJalon,
  creerLot,
  creerTache,
  modifierJalon,
  modifierTache,
  supprimerJalon,
  supprimerTache,
} from "@/server/services/projet/planning";
import { changerStatutAction, creerAction, creerRisque, modifierRisque } from "@/server/services/projet/risques";
import { validerPassageDirect } from "@/server/services/projet/gouvernance";

const rafraichir = (projetId: string) => revalidatePath(`/projets/${projetId}`, "layout");

/** Squelette commun : lecture + exécution + revalidation. */
async function traiter<S extends z.ZodType>(
  f: FormData,
  schema: S,
  fn: (d: z.infer<S>, session: Awaited<ReturnType<typeof exigerSession>>) => Promise<string | void>,
  multiples: string[] = [],
): Promise<EtatAction> {
  const session = await exigerSession();
  const lu = analyser(schema, f, multiples);
  if (!lu.ok) return lu.etat;
  const r = await executer(() => fn(lu.donnees, session));
  const projetId = (lu.donnees as { projetId?: string }).projetId;
  if (r.statut === "succes" && projetId) rafraichir(projetId);
  return r;
}

const niveau = z.coerce.number().int().min(1).max(4) as unknown as z.ZodType<1 | 2 | 3 | 4>;
const meteo = z.enum(Object.values(Meteo) as [Meteo, ...Meteo[]], { error: "Choisissez une météo pour chaque axe." });
const phaseOptionnelle = z.preprocess((v) => (v === "" ? null : v), z.enum(ORDRE_PHASES as [string, ...string[]]).nullable());

// --- Planning -----------------------------------------------------------------------

export async function actionCreerLot(_: EtatAction, f: FormData) {
  return traiter(f, z.object({ projetId: champ.id(), nom: champ.texte(2, 120, "Nommez le lot."), responsableId: champ.idOptionnel() }), async (d, s) => {
    await creerLot(s, d.projetId, d);
    return "Lot ajouté.";
  });
}

const schemaTache = z.object({
  projetId: champ.id(),
  lotId: champ.idOptionnel(),
  titre: champ.texte(3, 200, "Donnez un titre à la tâche (3 caractères minimum)."),
  description: champ.texteOptionnel(),
  dateDebut: champ.dateOptionnelle(),
  dateEcheance: champ.dateOptionnelle(),
  chargeEstimeeHeures: champ.nombreOptionnel(0, 10000),
  assigneIds: champ.liste(),
});

export async function actionCreerTache(_: EtatAction, f: FormData) {
  return traiter(f, schemaTache, async ({ projetId, ...d }, s) => {
    await creerTache(s, projetId, d);
    return "Tâche créée.";
  }, ["assigneIds"]);
}

export async function actionModifierTache(_: EtatAction, f: FormData) {
  const r = await traiter(f, schemaTache.extend({ tacheId: champ.id() }), async ({ projetId: _p, tacheId, ...d }, s) => {
    await modifierTache(s, tacheId, d);
  }, ["assigneIds"]);
  if (r.statut === "succes") redirect(`/projets/${f.get("projetId")}/planning`);
  return r;
}

export async function actionSupprimerTache(_: EtatAction, f: FormData) {
  const r = await traiter(f, z.object({ projetId: champ.id(), tacheId: champ.id() }), async (d, s) => {
    await supprimerTache(s, d.tacheId);
  });
  if (r.statut === "succes") redirect(`/projets/${f.get("projetId")}/planning`);
  return r;
}

export async function actionCreerJalon(_: EtatAction, f: FormData) {
  return traiter(f, z.object({ projetId: champ.id(), nom: champ.texte(2, 120, "Nommez le jalon."), datePrevue: champ.date(), estCle: champ.case() }), async ({ projetId, ...d }, s) => {
    await creerJalon(s, projetId, d);
    return "Jalon ajouté.";
  });
}

export async function actionModifierJalon(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({ projetId: champ.id(), jalonId: champ.id(), nom: champ.texte(2, 120), datePrevue: champ.date(), dateReelle: champ.dateOptionnelle(), estCle: champ.case() }),
    async ({ jalonId, projetId: _p, ...d }, s) => {
      await modifierJalon(s, jalonId, d);
      return "Jalon mis à jour.";
    },
  );
}

export async function actionSupprimerJalon(_: EtatAction, f: FormData) {
  return traiter(f, z.object({ projetId: champ.id(), jalonId: champ.id() }), async (d, s) => supprimerJalon(s, d.jalonId));
}

// --- Équipe -------------------------------------------------------------------------

export async function actionAffecter(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({ projetId: champ.id(), utilisateurId: champ.id(), fonction: champ.texte(2, 80, "Précisez la fonction sur le projet."), tauxAllocation: champ.entier(5, 100, "Taux entre 5 et 100 %.") }),
    ({ projetId, ...d }, s) => affecterRessource(s, projetId, d),
  );
}

export async function actionModifierAffectation(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({ projetId: champ.id(), affectationId: champ.id(), fonction: champ.texte(2, 80), tauxAllocation: champ.entier(5, 100, "Taux entre 5 et 100 %.") }),
    ({ affectationId, fonction, tauxAllocation }, s) => modifierAffectation(s, affectationId, { fonction, tauxAllocation }),
  );
}

export async function actionRetirer(_: EtatAction, f: FormData) {
  return traiter(f, z.object({ projetId: champ.id(), affectationId: champ.id() }), (d, s) => retirerRessource(s, d.affectationId));
}

export async function actionChangerSuiveur(_: EtatAction, f: FormData) {
  const r = await traiter(
    f,
    z.object({ projetId: champ.id(), suiveurId: champ.id() }),
    (d, s) => changerSuiveurProjet(s, d.projetId, d.suiveurId),
  );
  if (r.statut === "succes") {
    revalidatePath("/projets");
    revalidatePath("/cellule/suiveurs");
  }
  return r;
}

// --- Budget -------------------------------------------------------------------------

export async function actionAjouterLigne(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({ projetId: champ.id(), categorieId: champ.id(), libelle: champ.texte(2, 120, "Libellé obligatoire."), prevu: champ.euros(), consomme: champ.euros() }),
    async ({ projetId, ...d }, s) => {
      await ajouterLigneBudget(s, projetId, d);
      return "Ligne ajoutée.";
    },
  );
}

export async function actionModifierLigne(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({ projetId: champ.id(), ligneId: champ.id(), libelle: champ.texte(2, 120), prevu: champ.euros(), consomme: champ.euros() }),
    async ({ ligneId, projetId: _p, ...d }, s) => {
      await modifierLigneBudget(s, ligneId, d);
      return "Ligne mise à jour.";
    },
  );
}

export async function actionSupprimerLigne(_: EtatAction, f: FormData) {
  return traiter(f, z.object({ projetId: champ.id(), ligneId: champ.id() }), (d, s) => supprimerLigneBudget(s, d.ligneId));
}

// --- Risques & actions --------------------------------------------------------------

const schemaRisque = z.object({
  projetId: champ.id(),
  titre: champ.texte(3, 200, "Donnez un titre au risque."),
  description: champ.texteOptionnel(),
  probabilite: niveau,
  impact: niveau,
  proprietaireId: champ.id(),
});

export async function actionCreerRisque(_: EtatAction, f: FormData) {
  return traiter(f, schemaRisque, async ({ projetId, ...d }, s) => {
    await creerRisque(s, projetId, d);
    return "Risque ajouté au registre.";
  });
}

export async function actionModifierRisque(_: EtatAction, f: FormData) {
  return traiter(
    f,
    schemaRisque.extend({ risqueId: champ.id(), statut: z.enum(Object.values(StatutRisque) as [StatutRisque, ...StatutRisque[]]) }),
    async ({ risqueId, projetId: _p, ...d }, s) => {
      await modifierRisque(s, risqueId, d);
      return "Risque mis à jour.";
    },
  );
}

export async function actionCreerAction(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({ projetId: champ.id(), risqueId: champ.idOptionnel(), titre: champ.texte(3, 200, "Décrivez l'action."), responsableId: champ.id(), echeance: champ.date("Échéance obligatoire.") }),
    async ({ projetId, ...d }, s) => {
      await creerAction(s, projetId, d);
      return "Action ajoutée.";
    },
  );
}

export async function actionStatutAction(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({ projetId: champ.id(), actionId: champ.id(), statut: z.enum(Object.values(StatutAction) as [StatutAction, ...StatutAction[]]) }),
    (d, s) => changerStatutAction(s, d.actionId, d.statut),
  );
}

// --- Livrables ----------------------------------------------------------------------

export async function actionValiderLivrable(_: EtatAction, f: FormData) {
  const r = await traiter(f, z.object({ projetId: champ.id(), livrableId: champ.id() }), (d, s) => validerLivrable(s, d.livrableId));
  revalidatePath("/projets/validations");
  revalidatePath("/administratif");
  return r;
}

export async function actionRejeterLivrable(_: EtatAction, f: FormData) {
  const r = await traiter(f, z.object({ projetId: champ.id(), livrableId: champ.id(), motif: champ.texte(10, 2000, "Expliquez ce qui doit être corrigé (10 caractères minimum).") }), async (d, s) => {
    await rejeterLivrable(s, d.livrableId, d.motif);
    return "Livrable rejeté ; l'auteur a été prévenu.";
  });
  revalidatePath("/projets/validations");
  revalidatePath("/administratif");
  return r;
}

export async function actionCreerLivrable(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({ projetId: champ.id(), titre: champ.texte(3, 200, "Titre obligatoire."), typeLivrableId: champ.id(), tacheId: champ.idOptionnel(), responsableDepotId: champ.id(), requisPourPhase: phaseOptionnelle }),
    async ({ projetId, ...d }, s) => {
      await creerLivrableAttendu(s, projetId, { ...d, requisPourPhase: d.requisPourPhase as never });
      return "Livrable attendu ajouté.";
    },
  );
}

// --- Météo & blocages ---------------------------------------------------------------

export async function actionPublierMeteo(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({
      projetId: champ.id(),
      globale: meteo,
      delai: meteo,
      cout: meteo,
      perimetre: meteo,
      risques: meteo,
      faitsMarquants: champ.texte(5, 3000, "Résumez les faits marquants de la semaine."),
      pointsAttention: champ.texteOptionnel(3000),
    }),
    async ({ projetId, ...d }, s) => {
      await publierMeteo(s, projetId, d);
      return "Météo publiée pour cette semaine.";
    },
  );
}

export async function actionResoudreBlocage(_: EtatAction, f: FormData) {
  return traiter(f, z.object({ projetId: champ.id(), blocageId: champ.id(), resolution: champ.texte(5, 2000, "Indiquez comment le blocage a été levé.") }), async (d, s) => {
    await resoudreBlocage(s, d.blocageId, d.resolution);
    return "Blocage résolu ; la tâche est repassée « En cours ».";
  });
}

// --- Création de projet -------------------------------------------------------------

export async function actionCreerProjet(_: EtatAction, f: FormData): Promise<EtatAction> {
  const session = await exigerSession();
  const lu = analyser(
    z.object({
      modeleId: champ.id(),
      programmeId: champ.idOptionnel(),
      celluleId: champ.idOptionnel(),
      suiveurId: champ.idOptionnel(),
      porteurId: champ.idOptionnel(),
      nom: champ.texte(3, 120, "Nommez le projet (3 caractères minimum)."),
      description: champ.texteOptionnel(1000),
      objectifs: champ.texte(10, 3000, "Décrivez les objectifs (10 caractères minimum)."),
      beneficiaires: champ.texte(3, 500, "Indiquez les bénéficiaires."),
    }),
    f,
  );
  if (!lu.ok) return lu.etat;
  let id = "";
  const r = await executer(async () => {
    id = await creerProjet(session, lu.donnees);
  });
  if (r.statut === "erreur") return r;
  revalidatePath("/projets");
  revalidatePath("/macro", "layout");
  redirect(`/projets/${id}?cree=1`);
}

// --- Gouvernance : fiche, checklist, gates, changements ------------------------------

export async function actionModifierFiche(_: EtatAction, f: FormData) {
  return traiter(
    f,
    z.object({
      projetId: champ.id(),
      nom: champ.texte(3, 120, "Nommez le projet (3 caractères minimum)."),
      description: champ.texteOptionnel(1000),
      objectifs: champ.texteOptionnel(3000),
      perimetre: champ.texteOptionnel(3000),
      horsPerimetre: champ.texteOptionnel(3000),
      beneficiaires: champ.texteOptionnel(500),
      hypothesesContraintes: champ.texteOptionnel(3000),
      dateDebut: champ.dateOptionnelle(),
      dateFin: champ.dateOptionnelle(),
      budgetTotal: z.preprocess((v) => (v === "" || v === undefined ? null : v), champ.euros().nullable()),
    }),
    (d, s) => modifierFiche(s, d.projetId, d),
  );
}

export async function actionCocher(_: EtatAction, f: FormData) {
  return traiter(f, z.object({ projetId: champ.id(), itemId: champ.id(), coche: z.enum(["oui", "non"]) }), async (d, s) => {
    await cocherChecklist(s, d.projetId, d.itemId, d.coche === "oui");
  });
}

export async function actionSoumettrePassage(_: EtatAction, f: FormData) {
  const r = await traiter(f, z.object({ projetId: champ.id(), commentaire: champ.texteOptionnel(2000) }), async (d, s) => {
    await soumettrePassage(s, d.projetId, d.commentaire);
    return "Demande soumise au suiveur de projet. Vous serez notifié de sa décision.";
  });
  revalidatePath("/projets/decisions");
  return r;
}

export async function actionValiderPassageDirect(_: EtatAction, f: FormData) {
  const r = await traiter(f, z.object({ projetId: champ.id(), commentaire: champ.texteOptionnel(2000) }), async (d, s) => {
    await validerPassageDirect(s, d.projetId, d.commentaire);
    return "Passage d'étape validé.";
  });
  revalidatePath("/projets/decisions");
  revalidatePath("/macro", "layout");
  return r;
}

export async function actionAnnulerPassage(_: EtatAction, f: FormData) {
  const r = await traiter(f, z.object({ projetId: champ.id(), demandeId: champ.id() }), async (d, s) => {
    await annulerPassage(s, d.demandeId);
    return "Demande annulée.";
  });
  revalidatePath("/projets/decisions");
  return r;
}

export async function actionSoumettreChangement(_: EtatAction, f: FormData) {
  const base = {
    projetId: champ.id(),
    titre: champ.texte(5, 200, "Donnez un titre à la demande (5 caractères minimum)."),
    justification: champ.texte(15, 3000, "Justifiez la demande (15 caractères minimum)."),
    impacts: champ.texte(10, 3000, "Décrivez les impacts sur le délai, le coût et les risques (10 caractères minimum)."),
  };
  const schema = z.discriminatedUnion("type", [
    z.object({ ...base, type: z.literal("PERIMETRE"), perimetre: champ.texte(10, 3000, "Décrivez le nouveau périmètre (10 caractères minimum).") }),
    z.object({ ...base, type: z.literal("BUDGET"), budgetTotal: champ.euros() }),
    z.object({ ...base, type: z.literal("DATE_CLE"), cible: z.enum(["DATE_DEBUT", "DATE_FIN", "JALON"]), jalonId: champ.idOptionnel(), date: champ.date() }),
  ]);
  const r = await traiter(f, schema, async (d, s) => {
    const valeur: DonneesChangement =
      d.type === "PERIMETRE"
        ? { type: "PERIMETRE", perimetre: d.perimetre }
        : d.type === "BUDGET"
          ? { type: "BUDGET", budgetTotal: d.budgetTotal }
          : { type: "DATE_CLE", cible: d.cible, jalonId: d.jalonId, date: d.date };
    await soumettreChangement(s, d.projetId, { titre: d.titre, justification: d.justification, impacts: d.impacts, valeur });
    return "Demande de changement soumise au suiveur de projet.";
  });
  revalidatePath("/projets/decisions");
  return r;
}
