/**
 * Données opérationnelles fictives (lots, tâches, temps, blocages, livrables).
 * Les dates sont RELATIVES au jour de démarrage du serveur, pour que la
 * démonstration reste réaliste (tâches en retard, semaine en cours…).
 * TODO: brancher BDD interne — ce fichier disparaît avec la BDD réelle.
 */
import {
  StatutBlocage,
  StatutLivrable,
  StatutTache,
  type Blocage,
  type Livrable,
  type Lot,
  type Phase,
  type SaisieTemps,
  type Tache,
  type VersionLivrable,
} from "@/domain";
import { ajouterJours, aujourdhuiISO, joursDeSemaine, semaineISO, decalerSemaine } from "@/lib/dates";

export function donneesOperationnelles(maintenant = new Date()) {
  const J = aujourdhuiISO(maintenant);
  const j = (n: number) => ajouterJours(J, n);
  const ts = `${J}T08:00:00.000Z`;
  const h = { creeLe: ts, modifieLe: ts };

  // --- Lots -------------------------------------------------------------------
  const lot = (id: string, projetId: string, code: string, nom: string, ordre: number, responsableId: string | null = null): Lot => ({
    id, projetId, code, nom, ordre, responsableId, description: "", dateDebut: null, dateFin: null, url: null, ...h,
  });
  const lots: Lot[] = [
    lot("lot_por_1", "prj_portail", "L1", "Conception", 1),
    lot("lot_por_2", "prj_portail", "L2", "Réalisation", 2, "usr_mbr_dev1"),
    lot("lot_por_3", "prj_portail", "L3", "Recette et déploiement", 3),
    lot("lot_out_1", "prj_outillage", "L1", "Étude", 1),
    lot("lot_clo_1", "prj_cloud", "L1", "Préparation", 1, "usr_mbr_infra"),
    lot("lot_clo_2", "prj_cloud", "L2", "Migration", 2),
    lot("lot_crm_1", "prj_crm", "L1", "Reprise des données", 1, "usr_mbr_data"),
    lot("lot_crm_2", "prj_crm", "L2", "Mise en service", 2),
  ];
  const projetDuLot = new Map(lots.map((l) => [l.id, l.projetId]));

  // --- Tâches -----------------------------------------------------------------
  let ordre = 0;
  const tache = (
    id: string,
    lotId: string,
    titre: string,
    assigneIds: string[],
    statut: StatutTache,
    avancement: number,
    echeance: number | null,
    charge: number | null,
    description = "",
    opts: { budgetAlloue?: number; estJalon?: boolean; decalageDebut?: number } = {},
  ): Tache => ({
    id,
    lotId,
    projetId: projetDuLot.get(lotId)!,
    titre,
    description,
    assigneIds,
    statut,
    avancement,
    chargeEstimeeHeures: charge,
    budgetAlloue: opts.budgetAlloue ?? null,
    dateDebut: j(opts.decalageDebut ?? -20),
    dateEcheance: echeance === null ? null : j(echeance),
    couleur: null,
    url: null,
    estJalon: opts.estJalon ?? false,
    dependances: [],
    ordreKanban: ordre++,
    ...h,
  });
  const { A_FAIRE, EN_COURS, BLOQUEE, EN_REVUE, TERMINEE } = StatutTache;
  const taches: Tache[] = [
    tache("tac_por_maquettes", "lot_por_1", "Maquettes de l'annuaire", ["usr_mbr_dev1"], TERMINEE, 100, -15, 16, "", { budgetAlloue: 4_000_000, decalageDebut: -35 }),
    tache("tac_por_recherche", "lot_por_2", "Développer la recherche dans l'annuaire", ["usr_mbr_dev1"], EN_COURS, 60, 5, 40,
      "Recherche par nom, service et compétence, avec suggestions à la saisie.", { budgetAlloue: 12_000_000 }),
    tache("tac_por_sso", "lot_por_2", "Intégrer l'authentification d'entreprise", ["usr_mbr_dev1"], EN_COURS, 30, -2, 24,
      "Brancher le portail sur le fournisseur d'identité de l'entreprise.", { budgetAlloue: 8_000_000, decalageDebut: -18 }),
    tache("tac_por_actus", "lot_por_2", "Page d'actualités", ["usr_mbr_dev1"], A_FAIRE, 0, 20, 16, "", { budgetAlloue: 5_000_000, decalageDebut: 2 }),
    tache("tac_por_conges", "lot_por_2", "Formulaire de demande de congés", ["usr_mbr_dev1"], EN_REVUE, 100, 1, 12, "", { budgetAlloue: 4_500_000, decalageDebut: -10 }),
    tache("tac_por_api_rh", "lot_por_2", "Connecteur API demandes RH", ["usr_mbr_dev2"], BLOQUEE, 40, 3, 32, "", { budgetAlloue: 6_500_000, decalageDebut: -15 }),
    tache("tac_por_charge", "lot_por_3", "Tests de charge", ["usr_mbr_dev1", "usr_mbr_dev2"], A_FAIRE, 0, 30, 20, "", { budgetAlloue: 2_000_000, decalageDebut: 15 }),
    tache("tac_out_comparatif", "lot_out_1", "Comparatif des outils d'intégration continue", ["usr_suiv_dev"], EN_COURS, 50, 7, 16, "", { decalageDebut: -8 }),
    tache("tac_clo_inventaire", "lot_clo_1", "Inventaire des 40 applications", ["usr_mbr_infra"], EN_COURS, 75, 4, 30, "", { budgetAlloue: 25_000_000, decalageDebut: -14 }),
    tache("tac_clo_dimension", "lot_clo_1", "Dimensionnement des machines virtuelles", ["usr_mbr_infra"], A_FAIRE, 0, 14, 24, "", { budgetAlloue: 35_000_000, decalageDebut: 5 }),
    tache("tac_crm_doublons", "lot_crm_1", "Dédoublonnage des fichiers clients", ["usr_mbr_data"], EN_COURS, 45, -5, 40, "", { budgetAlloue: 16_000_000, decalageDebut: -25 }),
    tache("tac_crm_rgpd", "lot_crm_1", "Contrôles qualité RGPD", ["usr_mbr_data"], A_FAIRE, 0, 10, 16, "", { budgetAlloue: 8_000_000, decalageDebut: 1 }),
    tache("tac_crm_chargement", "lot_crm_2", "Chargement initial du référentiel", ["usr_mbr_data"], A_FAIRE, 0, 25, 24, "", { budgetAlloue: 7_000_000, decalageDebut: 12 }),
  ];
  const projetDeTache = new Map(taches.map((t) => [t.id, t.projetId]));

  // --- Temps passé : semaine précédente complète + semaine courante jusqu'à aujourd'hui
  const saisiesTemps: SaisieTemps[] = [];
  const planning: Record<string, [string, number][]> = {
    usr_mbr_dev1: [["tac_por_recherche", 4], ["tac_por_sso", 3]],
    usr_mbr_dev2: [["tac_por_api_rh", 7]],
    usr_suiv_dev: [["tac_out_comparatif", 2]],
    usr_mbr_infra: [["tac_clo_inventaire", 7]],
    usr_mbr_data: [["tac_crm_doublons", 6.5]],
  };
  const semaine = semaineISO(J);
  const jours = [...joursDeSemaine(decalerSemaine(semaine, -1), 5), ...joursDeSemaine(semaine, 5)].filter((d) => d <= J);
  let n = 0;
  for (const [utilisateurId, lignes] of Object.entries(planning)) {
    for (const date of jours) {
      for (const [tacheId, heures] of lignes) {
        saisiesTemps.push({
          id: `tps_${++n}`, tacheId, projetId: projetDeTache.get(tacheId)!, utilisateurId, date, heures, commentaire: "", ...h,
        });
      }
    }
  }

  // --- Blocages -----------------------------------------------------------------
  const blocages: Blocage[] = [
    {
      id: "blo_api_rh", tacheId: "tac_por_api_rh", projetId: "prj_portail", signaleParId: "usr_mbr_dev2",
      description: "Les accès à l'environnement de test de l'API RH n'ont toujours pas été ouverts (demande faite il y a 8 jours).",
      statut: StatutBlocage.OUVERT, resoluParId: null, resoluLe: null, resolution: null,
      creeLe: `${j(-3)}T09:30:00.000Z`, modifieLe: `${j(-3)}T09:30:00.000Z`,
    },
  ];

  // --- Livrables ----------------------------------------------------------------
  const livrable = (
    id: string, projetId: string, typeLivrableId: string, titre: string, statut: StatutLivrable,
    responsableDepotId: string, opts: { tacheId?: string; requisPourPhase?: Phase; motifRejet?: string } = {},
  ): Livrable => ({
    id, projetId, typeLivrableId, titre, statut, responsableDepotId,
    lotId: null, tacheId: opts.tacheId ?? null, requisPourPhase: opts.requisPourPhase ?? null,
    validateurId: statut === StatutLivrable.VALIDE ? "usr_suiv_dev" : null,
    valideLe: statut === StatutLivrable.VALIDE ? ts : null, motifRejet: opts.motifRejet ?? null, ...h,
  });
  const { ATTENDU, DEPOSE, VALIDE, REJETE } = StatutLivrable;
  const livrables: Livrable[] = [
    livrable("liv_por_cadrage", "prj_portail", "tyl_cadrage", "Note de cadrage", VALIDE, "usr_suiv_dev", { requisPourPhase: "CADRAGE" }),
    livrable("liv_por_spec", "prj_portail", "tyl_technique", "Spécification de la recherche annuaire", ATTENDU, "usr_mbr_dev1", { tacheId: "tac_por_recherche" }),
    livrable("liv_por_archi_sso", "prj_portail", "tyl_technique", "Dossier d'architecture de l'authentification", REJETE, "usr_mbr_dev1", {
      tacheId: "tac_por_sso",
      motifRejet: "Il manque le schéma des flux et la gestion de la déconnexion. Merci de compléter la section 3.",
    }),
    livrable("liv_por_devis", "prj_portail", "tyl_devis", "Devis intégrateur API RH & SSO", DEPOSE, "usr_mbr_dev1"),
    livrable("liv_por_recette", "prj_portail", "tyl_recette", "PV de recette", ATTENDU, "usr_suiv_dev", { requisPourPhase: "EXECUTION" }),
    livrable("liv_out_comparatif", "prj_outillage", "tyl_technique", "Comparatif des outils CI/CD", ATTENDU, "usr_suiv_dev", { tacheId: "tac_out_comparatif" }),
    livrable("liv_out_cadrage", "prj_outillage", "tyl_cadrage", "Note de cadrage", ATTENDU, "usr_mbr_dev2", { requisPourPhase: "CADRAGE" }),
    livrable("liv_clo_inventaire", "prj_cloud", "tyl_technique", "Inventaire applicatif", ATTENDU, "usr_mbr_infra", { tacheId: "tac_clo_inventaire" }),
    livrable("liv_clo_planning", "prj_cloud", "tyl_planning", "Planning de référence", ATTENDU, "usr_suiv_infra", { requisPourPhase: "PLANIFICATION" }),
    livrable("liv_crm_doublons", "prj_crm", "tyl_technique", "Rapport de dédoublonnage", DEPOSE, "usr_mbr_data", { tacheId: "tac_crm_doublons" }),
    livrable("liv_crm_conv", "prj_crm", "tyl_convention", "Validation budgétaire prestataire données", DEPOSE, "usr_mbr_data"),
  ];
  const version = (id: string, livrableId: string, nomFichier: string, deposeParId: string, ilYa: number): VersionLivrable => ({
    id, livrableId, numero: 1, nomFichier, tailleOctets: 245_760, cleStockage: `memoire://${livrableId}/v1/${nomFichier}`,
    commentaire: "", deposeParId, deposeLe: `${j(-ilYa)}T14:00:00.000Z`,
  });
  const versionsLivrable: VersionLivrable[] = [
    version("ver_por_cadrage", "liv_por_cadrage", "note-cadrage-portail.pdf", "usr_suiv_dev", 200),
    version("ver_por_archi", "liv_por_archi_sso", "architecture-authentification-v1.docx", "usr_mbr_dev1", 6),
    version("ver_por_devis", "liv_por_devis", "devis-integrateur-api-rh.pdf", "usr_mbr_dev1", 2),
    version("ver_crm_doublons", "liv_crm_doublons", "rapport-dedoublonnage.xlsx", "usr_mbr_data", 1),
    version("ver_crm_conv", "liv_crm_conv", "convention-budget-dedoublonnage.pdf", "usr_mbr_data", 1),
  ];

  return { lots, taches, saisiesTemps, blocages, livrables, versionsLivrable };
}
