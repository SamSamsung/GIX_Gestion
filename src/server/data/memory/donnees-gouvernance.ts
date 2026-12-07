/**
 * Données fictives de pilotage : jalons, budget, risques et actions, historique
 * des météos, passages de phase, demandes de changement, arbitrages.
 * Dates RELATIVES au démarrage du serveur (démonstration toujours réaliste).
 * TODO: brancher BDD interne — ce fichier disparaît avec la BDD réelle.
 */
import {
  ORDRE_PHASES,
  StatutDemande,
  StatutLivrable,
  type ActionProjet,
  type Arbitrage,
  type DemandeChangement,
  type DemandePassagePhase,
  type Jalon,
  type LigneBudget,
  type Livrable,
  type Meteo,
  type MeteoProjet,
  type Niveau,
  type Phase,
  type Projet,
  type Risque,
  type StatutAction,
  type StatutRisque,
} from "@/domain";
import { ajouterJours, aujourdhuiISO, decalerSemaine, lundiDeSemaine, semaineISO } from "@/lib/dates";

export function donneesGouvernance(maintenant = new Date()) {
  const J = aujourdhuiISO(maintenant);
  const j = (n: number) => ajouterJours(J, n);
  const ts = (n: number) => `${j(n)}T09:00:00.000Z`;
  const h = { creeLe: ts(-1), modifieLe: ts(-1) };

  // --- Jalons ---------------------------------------------------------------------
  const jalon = (id: string, projetId: string, nom: string, prevu: number, estCle: boolean, atteint = false): Jalon => ({
    id, projetId, nom, datePrevue: j(prevu), dateReelle: atteint ? j(prevu) : null, estCle, ...h,
  });
  const jalons: Jalon[] = [
    jalon("jal_por_1", "prj_portail", "Lancement", -300, true, true),
    jalon("jal_por_2", "prj_portail", "Fin de conception", -150, false, true),
    jalon("jal_por_3", "prj_portail", "Ouverture du pilote", -6, true),
    jalon("jal_por_4", "prj_portail", "Mise en production", 110, true),
    jalon("jal_clo_1", "prj_cloud", "Lancement", -180, true, true),
    jalon("jal_clo_2", "prj_cloud", "Inventaire terminé", 20, false),
    jalon("jal_clo_3", "prj_cloud", "Bascule vague 1", 90, true),
    jalon("jal_clo_4", "prj_cloud", "Fin de migration", 200, true),
    jalon("jal_crm_1", "prj_crm", "Lancement", -240, true, true),
    jalon("jal_crm_2", "prj_crm", "Reprise des données terminée", -20, true),
    jalon("jal_crm_3", "prj_crm", "Mise en service", 45, true),
    jalon("jal_out_1", "prj_outillage", "Lancement", -40, true, true),
    jalon("jal_sat_1", "prj_satisfaction", "Lancement", -10, true, true),
  ];

  // --- Budget (centimes) ------------------------------------------------------------
  const ligne = (id: string, projetId: string, categorieId: string, libelle: string, prevu: number, consomme: number): LigneBudget => ({
    id, projetId, categorieId, libelle, prevu: prevu * 100, consomme: consomme * 100, ...h,
  });
  const lignesBudget: LigneBudget[] = [
    ligne("lbu_por_1", "prj_portail", "cat_interne", "Équipe de développement", 200_000, 150_000),
    ligne("lbu_por_2", "prj_portail", "cat_externe", "Intégrateur SSO et API RH", 180_000, 120_000),
    ligne("lbu_por_3", "prj_portail", "cat_licences", "Licences moteur de recherche", 40_000, 30_000),
    ligne("lbu_clo_1", "prj_cloud", "cat_interne", "Équipe infrastructure", 300_000, 110_000),
    ligne("lbu_clo_2", "prj_cloud", "cat_materiel", "Serveurs et stockage", 300_000, 90_000),
    ligne("lbu_crm_1", "prj_crm", "cat_interne", "Analystes données", 160_000, 150_000),
    ligne("lbu_crm_2", "prj_crm", "cat_externe", "Prestation de dédoublonnage", 150_000, 145_000),
  ];

  // --- Risques et actions -----------------------------------------------------------
  const risque = (id: string, projetId: string, titre: string, p: Niveau, i: Niveau, proprietaireId: string, statut: StatutRisque, description = ""): Risque => ({
    id, projetId, titre, description, probabilite: p, impact: i, criticite: p * i, proprietaireId, statut, ...h,
  });
  const risques: Risque[] = [
    risque("rsq_por_api", "prj_portail", "Retard du fournisseur de l'API RH", 3, 4, "usr_suiv_dev", "EN_TRAITEMENT", "La documentation de l'API n'est toujours pas livrée."),
    risque("rsq_por_adoption", "prj_portail", "Faible adoption par les collaborateurs", 2, 2, "usr_suiv_dev", "OUVERT"),
    risque("rsq_clo_legacy", "prj_cloud", "Incompatibilité d'applications anciennes", 3, 3, "usr_suiv_infra", "OUVERT", "Une dizaine d'applications reposent sur des systèmes non supportés."),
    risque("rsq_clo_bascule", "prj_cloud", "Indisponibilité pendant les bascules", 2, 4, "usr_suiv_infra", "EN_TRAITEMENT"),
    risque("rsq_crm_qualite", "prj_crm", "Qualité insuffisante des données sources", 4, 4, "usr_suiv_data", "EN_TRAITEMENT", "35 % de doublons et adresses incomplètes."),
    risque("rsq_crm_rgpd", "prj_crm", "Non-conformité RGPD de la reprise", 2, 4, "usr_suiv_data", "OUVERT"),
  ];
  const action = (id: string, projetId: string, risqueId: string | null, titre: string, responsableId: string, echeance: number, statut: StatutAction): ActionProjet => ({
    id, projetId, risqueId, titre, responsableId, echeance: j(echeance), statut, ...h,
  });
  const actions: ActionProjet[] = [
    action("act_por_1", "prj_portail", "rsq_por_api", "Point hebdomadaire avec le fournisseur", "usr_suiv_dev", 3, "EN_COURS"),
    action("act_por_2", "prj_portail", "rsq_por_api", "Concevoir un mode dégradé sans API", "usr_mbr_dev2", -2, "A_FAIRE"),
    action("act_por_3", "prj_portail", null, "Préparer la communication de lancement", "usr_suiv_dev", 30, "A_FAIRE"),
    action("act_clo_1", "prj_cloud", "rsq_clo_bascule", "Rédiger le plan de retour arrière", "usr_mbr_infra", -15, "FAITE"),
    action("act_crm_1", "prj_crm", "rsq_crm_qualite", "Règles de dédoublonnage validées par le métier", "usr_mbr_data", 7, "EN_COURS"),
    action("act_crm_2", "prj_crm", "rsq_crm_rgpd", "Analyse d'impact avec le DPO", "usr_suiv_data", -5, "A_FAIRE"),
  ];

  // --- Historique des météos ---------------------------------------------------------
  const semaine = semaineISO(J);
  type Axes = [Meteo, Meteo, Meteo, Meteo, Meteo];
  const meteos: MeteoProjet[] = [];
  const serie = (projetId: string, auteurId: string, decalages: [number, Axes, string, string][]) => {
    for (const [d, [globale, delai, cout, perimetre, risques], faits, attention] of decalages) {
      const s = decalerSemaine(semaine, d);
      meteos.push({
        id: `met_${projetId}_${s}`, projetId, semaine: s, globale, delai, cout, perimetre, risques,
        faitsMarquants: faits, pointsAttention: attention, auteurId, publieeLe: `${ajouterJours(lundiDeSemaine(s), 3)}T15:00:00.000Z`,
      });
    }
  };
  const V = "VERT", O = "ORANGE", R = "ROUGE";
  serie("prj_portail", "usr_suiv_dev", [
    [-5, [V, V, V, V, V], "Conception terminée, démarrage des développements.", ""],
    [-4, [V, V, V, V, V], "Annuaire et actualités en recette interne.", ""],
    [-3, [V, V, V, V, O], "Authentification SSO intégrée.", "Documentation API RH toujours attendue."],
    [-2, [O, O, V, V, O], "Recherche annuaire livrée en préproduction.", "API RH : retard du fournisseur, pilote menacé."],
    [-1, [O, O, V, V, O], "Mode dégradé à l'étude.", "Le pilote est décalé tant que l'API RH n'est pas livrée."],
  ]);
  serie("prj_cloud", "usr_suiv_infra", [
    [-3, [V, V, V, V, V], "Socle cloud privé recetté.", ""],
    [-2, [V, V, V, V, O], "Inventaire applicatif à 60 %.", "Applications anciennes à requalifier."],
    [-1, [V, V, V, V, O], "Plan de bascule rédigé.", "Demande de report de la date de fin en cours."],
    [0, [V, O, V, V, O], "Inventaire à 75 %.", "Report de la fin de migration soumis au suiveur."],
  ]);
  serie("prj_crm", "usr_suiv_data", [
    [-5, [V, V, V, V, O], "Reprise des clients particuliers lancée.", "Qualité des données à surveiller."],
    [-4, [O, O, O, V, O], "35 % de doublons détectés.", "Charge de dédoublonnage sous-estimée."],
    [-3, [O, O, R, V, R], "Prestation de dédoublonnage commandée.", "Consommation budgétaire supérieure à l'avancement."],
    [-2, [R, R, R, V, R], "Jalon de reprise manqué.", "Budget quasi consommé, arbitrage demandé."],
  ]);
  serie("prj_outillage", "usr_mbr_dev2", [
    [-3, [V, V, V, V, V], "Comparatif des outils lancé.", ""],
    [-2, [V, V, V, V, V], "Ateliers avec les équipes.", ""],
    [-1, [V, V, V, O, V], "Note de cadrage en rédaction.", "Périmètre à confirmer avec l'infrastructure."],
  ]);

  // --- Livrables complémentaires (baromètre : fiche d'opportunité validée) --------------
  const livrables: Livrable[] = [
    {
      id: "liv_sat_opp", projetId: "prj_satisfaction", lotId: null, tacheId: null, typeLivrableId: "tyl_opportunite",
      titre: "Fiche d'opportunité", requisPourPhase: "INITIALISATION", statut: StatutLivrable.VALIDE,
      responsableDepotId: "usr_mbr_data", validateurId: "usr_suiv_data", valideLe: ts(-3), motifRejet: null, ...h,
    },
  ];

  // --- Passages de phase ------------------------------------------------------------
  const demandesPassagePhase: DemandePassagePhase[] = [];
  const historiquePhases = (projetId: string, jusqua: Phase, demandeurId: string, decideurId: string, debut: number) => {
    const fin = ORDRE_PHASES.indexOf(jusqua);
    ORDRE_PHASES.slice(0, fin).forEach((ph, i) => {
      const d = debut + i * 45;
      demandesPassagePhase.push({
        id: `dpp_${projetId}_${i + 1}`, projetId, phaseDepart: ph, phaseCible: ORDRE_PHASES[i + 1]!, statut: StatutDemande.APPROUVEE,
        instantaneCriteres: [{ libelle: "Conditions du gate réunies", satisfait: true }], commentaireDemandeur: "",
        demandeurId, soumiseLe: ts(d), decideurId, decideeLe: ts(d + 2), commentaireDecision: "Validé lors du point d'étape.",
        creeLe: ts(d), modifieLe: ts(d + 2),
      });
    });
  };
  historiquePhases("prj_portail", "EXECUTION", "usr_mbr_dev1", "usr_suiv_dev", -320);
  historiquePhases("prj_cloud", "PLANIFICATION", "usr_mbr_infra", "usr_suiv_infra", -200);
  historiquePhases("prj_crm", "EXECUTION", "usr_mbr_data", "usr_suiv_data", -260);
  historiquePhases("prj_outillage", "CADRAGE", "usr_mbr_dev1", "usr_mbr_dev2", -45);
  demandesPassagePhase.push({
    id: "dpp_sat_1", projetId: "prj_satisfaction", phaseDepart: "INITIALISATION", phaseCible: "CADRAGE", statut: StatutDemande.SOUMISE,
    instantaneCriteres: [
      { libelle: "Fiche : les objectifs", satisfait: true },
      { libelle: "Fiche : les bénéficiaires", satisfait: true },
      { libelle: "Sponsor identifié", satisfait: true },
      { libelle: "Livrable validé : Fiche d'opportunité", satisfait: true },
    ],
    commentaireDemandeur: "Sponsor : Nadia Benali (direction relation client). Lancement du cadrage souhaité avant la fin du mois.",
    demandeurId: "usr_mbr_data", soumiseLe: ts(-1), decideurId: null, decideeLe: null, commentaireDecision: null, ...h,
  });

  // --- Demandes de changement --------------------------------------------------------
  const demandesChangement: DemandeChangement[] = [
    {
      id: "dch_crm_budget", projetId: "prj_crm", type: "BUDGET", titre: "Financement du dédoublonnage",
      justification: "Le volume de doublons (35 %) impose une prestation externe non prévue au cadrage.",
      impacts: "Coût : +30 000 €. Délai : inchangé. Risque qualité réduit.",
      valeurAvant: { type: "BUDGET", budgetTotal: 28_000_000 }, valeurApres: { type: "BUDGET", budgetTotal: 31_000_000 },
      statut: StatutDemande.APPROUVEE, demandeurId: "usr_mbr_data", soumiseLe: ts(-30), decideurId: "usr_suiv_data", decideeLe: ts(-28),
      commentaireDecision: "Accordé ; aucune autre rallonge possible cette année.", creeLe: ts(-30), modifieLe: ts(-28),
    },
    {
      id: "dch_clo_fin", projetId: "prj_cloud", type: "DATE_CLE", titre: "Report de la fin de migration",
      justification: "Dix applications anciennes doivent être requalifiées avant leur migration.",
      impacts: "Délai : +3 mois. Coût : +40 000 € de main d'œuvre interne, absorbés par la réserve. Risque : réduit sur la bascule.",
      valeurAvant: { type: "DATE_CLE", cible: "DATE_FIN", jalonId: null, date: "2027-06-30" },
      valeurApres: { type: "DATE_CLE", cible: "DATE_FIN", jalonId: null, date: "2027-09-30" },
      statut: StatutDemande.SOUMISE, demandeurId: "usr_mbr_infra", soumiseLe: ts(-2), decideurId: null, decideeLe: null, commentaireDecision: null, ...h,
    },
  ];

  // --- Arbitrages --------------------------------------------------------------------
  const arbitrages: Arbitrage[] = [
    {
      id: "arb_client_1", programmeId: "prg_client", projetIds: ["prj_crm", "prj_satisfaction"],
      sujet: "Priorisation des ressources de la cellule Données",
      options: "1) Mener les deux projets en parallèle. 2) Prioriser le référentiel client et décaler le baromètre.",
      decision: "Option 2 : le référentiel client est prioritaire ; le cadrage du baromètre démarrera avec une ressource à mi-temps.",
      decideurId: "usr_chef_dep", decideLe: ts(-14), creeLe: ts(-14), modifieLe: ts(-14),
    },
  ];

  // --- Mises à jour des projets (dernière météo, checklists) ---------------------------------
  const derniere = (projetId: string) => meteos.filter((m) => m.projetId === projetId).sort((a, b) => (a.semaine < b.semaine ? 1 : -1))[0];
  const majProjets: Record<string, Partial<Projet>> = {
    prj_satisfaction: {
      objectifs: "Mesurer chaque mois la satisfaction des clients sur les parcours clés.",
      beneficiaires: "Direction de la relation client, équipes marketing",
      checklist: { "init-sponsor": true },
    },
  };
  for (const id of ["prj_portail", "prj_cloud", "prj_crm", "prj_outillage", "prj_satisfaction"]) {
    const m = derniere(id);
    majProjets[id] = { ...majProjets[id], derniereMeteo: m?.globale ?? null, derniereMeteoLe: m ? m.publieeLe.slice(0, 10) : null };
  }

  return { jalons, lignesBudget, risques, actions, meteos, livrables, demandesPassagePhase, demandesChangement, arbitrages, majProjets };
}
