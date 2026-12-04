/**
 * Données fictives de démonstration.
 * Structure et référentiels ici ; données opérationnelles dans
 * `donnees-operationnelles.ts` (tâches, temps, livrables) et `donnees-gouvernance.ts`
 * (jalons, budget, risques, météos, gates, changements, arbitrages).
 * TODO: brancher BDD interne — ce fichier disparaît avec la BDD réelle.
 */
import {
  Phase,
  Role,
  StatutProjet,
  type AffectationProjet,
  type ExigencesGate,
  type ModeleProjet,
  type Projet,
  type Utilisateur,
} from "@/domain";
import type { JeuDeDonnees } from "./repositories-memoire";
import { donneesOperationnelles } from "./donnees-operationnelles";
import { donneesGouvernance } from "./donnees-gouvernance";

const T0 = "2026-09-01T08:00:00.000Z";
const h = { creeLe: T0, modifieLe: T0 };

// --- Référentiels -------------------------------------------------------------
const cellules = [
  { id: "cel_dev", code: "DEV", libelle: "Cellule Développement", actif: true, ...h },
  { id: "cel_infra", code: "INFRA", libelle: "Cellule Infrastructure", actif: true, ...h },
  { id: "cel_data", code: "DATA", libelle: "Cellule Métier & Données", actif: true, ...h },
];

const typesLivrable = [
  ["tyl_opportunite", "OPP", "Fiche d'opportunité", "Justifie l'intérêt du projet."],
  ["tyl_cadrage", "CAD", "Note de cadrage", "Objectifs, périmètre, budget, risques."],
  ["tyl_planning", "PLA", "Planning de référence", "Planning validé servant de base au suivi."],
  ["tyl_recette", "REC", "PV de recette", "Procès-verbal de recette signé."],
  ["tyl_bilan", "BIL", "Bilan de projet", "Retour d'expérience et bilan final."],
  ["tyl_technique", "TEC", "Document technique", "Spécification, dossier d'architecture…"],
].map(([id, code, libelle, description]) => ({
  id: id!,
  code: code!,
  libelle: libelle!,
  description: description!,
  actif: true,
  ...h,
}));

const categoriesBudget = [
  ["cat_interne", "INT", "Main d'œuvre interne"],
  ["cat_externe", "EXT", "Prestations externes"],
  ["cat_licences", "LIC", "Licences et abonnements"],
  ["cat_materiel", "MAT", "Matériel"],
].map(([id, code, libelle]) => ({ id: id!, code: code!, libelle: libelle!, actif: true, ...h }));

// --- Modèle standard ------------------------------------------------------------
const gate = (g: Partial<ExigencesGate>): ExigencesGate => ({
  champsObligatoires: [],
  checklist: [],
  typesLivrablesRequis: [],
  ...g,
});

const modeleStandard: ModeleProjet = {
  id: "mod_standard",
  code: "STD",
  nom: "Projet standard",
  description: "Modèle par défaut : cinq phases, gates complets.",
  actif: true,
  lotsParDefaut: [
    { code: "L1", nom: "Conception" },
    { code: "L2", nom: "Réalisation" },
    { code: "L3", nom: "Recette et déploiement" },
  ],
  jalonsParDefaut: [
    { nom: "Lancement", estCle: true, decalageJours: 0 },
    { nom: "Fin de conception", estCle: false, decalageJours: 45 },
    { nom: "Mise en production", estCle: true, decalageJours: 150 },
  ],
  gates: {
    INITIALISATION: gate({
      champsObligatoires: ["objectifs", "beneficiaires"],
      typesLivrablesRequis: ["tyl_opportunite"],
      checklist: [
        { id: "init-sponsor", libelle: "Sponsor identifié", aide: "Qui porte le besoin côté métier ?" },
      ],
    }),
    CADRAGE: gate({
      champsObligatoires: ["perimetre", "horsPerimetre", "hypothesesContraintes", "dateDebut", "dateFin", "budgetTotal"],
      typesLivrablesRequis: ["tyl_cadrage"],
      risquesIdentifies: true,
      checklist: [
        { id: "cad-parties", libelle: "Parties prenantes consultées", aide: "Les équipes impactées ont-elles été rencontrées ?" },
      ],
    }),
    PLANIFICATION: gate({
      typesLivrablesRequis: ["tyl_planning"],
      auMoinsUnLot: true,
      auMoinsUnJalonCle: true,
      budgetVentile: true,
      ressourcesAffectees: true,
      checklist: [
        { id: "pla-dispo", libelle: "Disponibilité des ressources confirmée", aide: "Les managers ont-ils confirmé les affectations ?" },
      ],
    }),
    EXECUTION: gate({
      typesLivrablesRequis: ["tyl_recette"],
      toutesTachesTerminees: true,
      checklist: [
        { id: "exe-transfert", libelle: "Transfert en exploitation réalisé", aide: "Le support est-il formé et outillé ?" },
      ],
    }),
    CLOTURE: gate({
      typesLivrablesRequis: ["tyl_bilan"],
      actionsCloses: true,
      checklist: [
        { id: "clo-rex", libelle: "Retour d'expérience partagé", aide: "Le REX a-t-il été présenté à l'équipe ?" },
      ],
    }),
  },
  ...h,
};

// --- Utilisateurs (un compte de démonstration par rôle, au minimum) -------------
const u = (
  id: string,
  prenom: string,
  nom: string,
  role: Role,
  celluleId: string | null,
  idExterne: string,
): Utilisateur => ({
  id,
  idExterne, // identifiant dans l'annuaire d'entreprise (cf. src/server/auth/annuaire-fictif.ts)
  email: `${prenom}.${nom}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, "-") + "@gix.example",
  prenom,
  nom,
  role,
  celluleId,
  actif: true,
  ...h,
});

const utilisateurs: Utilisateur[] = [
  u("usr_admin", "Claire", "Martin", Role.ADMIN, null, "E1001"),
  u("usr_dir_si", "Philippe", "Durand", Role.DIRECTEUR_PROGRAMME, null, "E1002"),
  u("usr_dir_client", "Nadia", "Benali", Role.DIRECTEUR_PROGRAMME, null, "E1003"),
  u("usr_port_dev", "Julien", "Moreau", Role.PORTEUR_PROJET, "cel_dev", "E1004"),
  u("usr_port_infra", "Sophie", "Lefèvre", Role.PORTEUR_PROJET, "cel_infra", "E1005"),
  u("usr_port_data", "Karim", "Haddad", Role.PORTEUR_PROJET, "cel_data", "E1006"),
  u("usr_mbr_dev1", "Léa", "Garnier", Role.MEMBRE_CELLULE, "cel_dev", "E1007"),
  u("usr_mbr_dev2", "Thomas", "Roux", Role.MEMBRE_CELLULE, "cel_dev", "E1008"),
  u("usr_mbr_infra", "Inès", "Fontaine", Role.MEMBRE_CELLULE, "cel_infra", "E1009"),
  u("usr_mbr_data", "Hugo", "Lambert", Role.MEMBRE_CELLULE, "cel_data", "E1010"),
];

// --- Structure -----------------------------------------------------------------
const portefeuilles = [
  {
    id: "ptf_transfo",
    code: "TRANSFO-27",
    nom: "Transformation 2027",
    description: "Portefeuille des projets de transformation de l'entreprise.",
    ...h,
  },
];

const programmes = [
  {
    id: "prg_si",
    portefeuilleId: "ptf_transfo",
    code: "MODSI",
    nom: "Modernisation du SI",
    description: "Refonte des outils internes et de l'infrastructure.",
    directeurId: "usr_dir_si",
    dateDebut: "2026-01-01",
    dateFin: "2027-12-31",
    ...h,
  },
  {
    id: "prg_client",
    portefeuilleId: "ptf_transfo",
    code: "EXPCLI",
    nom: "Expérience client",
    description: "Amélioration des parcours et de la connaissance client.",
    directeurId: "usr_dir_client",
    dateDebut: "2026-03-01",
    dateFin: "2027-09-30",
    ...h,
  },
];

const projet = (p: Partial<Projet> & Pick<Projet, "id" | "code" | "nom" | "programmeId" | "porteurId" | "celluleId" | "phase">): Projet => ({
  modeleId: "mod_standard",
  description: "",
  statut: StatutProjet.ACTIF,
  objectifs: "",
  perimetre: "",
  horsPerimetre: "",
  beneficiaires: "",
  hypothesesContraintes: "",
  dateDebut: null,
  dateFin: null,
  budgetTotal: null,
  reference: null,
  checklist: {},
  derniereMeteo: null,
  derniereMeteoLe: null,
  supprimeLe: null,
  supprimeParId: null,
  ...h,
  ...p,
});

const projets: Projet[] = [
  projet({
    id: "prj_portail",
    code: "PRJ-001",
    nom: "Portail collaborateurs",
    description: "Nouveau portail intranet unifié.",
    programmeId: "prg_si",
    porteurId: "usr_port_dev",
    celluleId: "cel_dev",
    phase: Phase.EXECUTION,
    objectifs: "Centraliser les services RH et IT dans un portail unique.",
    beneficiaires: "Tous les collaborateurs",
    perimetre: "Authentification, annuaire, demandes RH, actualités.",
    horsPerimetre: "Paie, notes de frais.",
    hypothesesContraintes: "Hébergement interne obligatoire.",
    dateDebut: "2026-02-01",
    dateFin: "2027-03-31",
    budgetTotal: 42_000_000,
    reference: { perimetre: "Authentification, annuaire, demandes RH, actualités.", budgetTotal: 42_000_000, dateDebut: "2026-02-01", dateFin: "2027-03-31" },
    derniereMeteo: "ORANGE",
    derniereMeteoLe: "2026-11-27",
  }),
  projet({
    id: "prj_cloud",
    code: "PRJ-002",
    nom: "Migration cloud privé",
    description: "Migration des serveurs applicatifs vers le cloud privé.",
    programmeId: "prg_si",
    porteurId: "usr_port_infra",
    celluleId: "cel_infra",
    phase: Phase.PLANIFICATION,
    objectifs: "Réduire de 30 % les coûts d'hébergement.",
    beneficiaires: "DSI, équipes applicatives",
    perimetre: "40 applications de gestion.",
    horsPerimetre: "Postes de travail.",
    hypothesesContraintes: "Fenêtres de bascule le week-end uniquement.",
    dateDebut: "2026-06-01",
    dateFin: "2027-06-30",
    budgetTotal: 85_000_000,
    reference: { perimetre: "40 applications de gestion.", budgetTotal: 85_000_000, dateDebut: "2026-06-01", dateFin: "2027-06-30" },
    derniereMeteo: "VERT",
    derniereMeteoLe: "2026-11-27",
  }),
  projet({
    id: "prj_outillage",
    code: "PRJ-003",
    nom: "Outillage DevOps",
    description: "Chaîne d'intégration et de déploiement continus.",
    programmeId: "prg_si",
    porteurId: "usr_port_dev",
    celluleId: "cel_dev",
    phase: Phase.CADRAGE,
    objectifs: "Livrer plus souvent et plus sûrement.",
    beneficiaires: "Équipes de développement",
  }),
  projet({
    id: "prj_crm",
    code: "PRJ-004",
    nom: "Référentiel client unique",
    description: "Consolidation des données clients dans un référentiel unique.",
    programmeId: "prg_client",
    porteurId: "usr_port_data",
    celluleId: "cel_data",
    phase: Phase.EXECUTION,
    objectifs: "Une vision client à 360°.",
    beneficiaires: "Commerciaux, service client",
    perimetre: "Clients particuliers et professionnels.",
    horsPerimetre: "Prospects.",
    hypothesesContraintes: "Conformité RGPD.",
    dateDebut: "2026-04-01",
    dateFin: "2027-01-31",
    budgetTotal: 31_000_000,
    reference: { perimetre: "Clients particuliers et professionnels.", budgetTotal: 31_000_000, dateDebut: "2026-04-01", dateFin: "2027-01-31" },
    derniereMeteo: "ROUGE",
    derniereMeteoLe: "2026-11-20",
  }),
  projet({
    id: "prj_satisfaction",
    code: "PRJ-005",
    nom: "Baromètre satisfaction",
    description: "Mesure continue de la satisfaction client.",
    programmeId: "prg_client",
    porteurId: "usr_port_data",
    celluleId: "cel_data",
    phase: Phase.INITIALISATION,
  }),
];

const affectation = (id: string, projetId: string, utilisateurId: string, fonction: string, taux: number): AffectationProjet => ({
  id,
  projetId,
  utilisateurId,
  fonction,
  tauxAllocation: taux,
  dateDebut: "2026-09-01",
  dateFin: null,
  ...h,
});

const affectations: AffectationProjet[] = [
  affectation("aff_1", "prj_portail", "usr_mbr_dev1", "Développeuse", 80),
  affectation("aff_2", "prj_portail", "usr_mbr_dev2", "Développeur", 50),
  affectation("aff_3", "prj_outillage", "usr_mbr_dev2", "Développeur DevOps", 50),
  affectation("aff_4", "prj_cloud", "usr_mbr_infra", "Ingénieure système", 100),
  affectation("aff_5", "prj_crm", "usr_mbr_data", "Analyste données", 100),
];

export function donneesFictives(maintenant = new Date()): JeuDeDonnees {
  const ope = donneesOperationnelles(maintenant);
  const gouv = donneesGouvernance(maintenant);
  return structuredClone({
    utilisateurs,
    cellules,
    typesLivrable,
    categoriesBudget,
    modelesProjet: [modeleStandard],
    portefeuilles,
    programmes,
    projets: projets.map((p) => ({ ...p, ...gouv.majProjets[p.id] })),
    lots: ope.lots,
    taches: ope.taches,
    affectations,
    saisiesTemps: ope.saisiesTemps,
    blocages: ope.blocages,
    livrables: [...ope.livrables, ...gouv.livrables],
    versionsLivrable: ope.versionsLivrable,
    jalons: gouv.jalons,
    lignesBudget: gouv.lignesBudget,
    risques: gouv.risques,
    actions: gouv.actions,
    meteos: gouv.meteos,
    demandesPassagePhase: gouv.demandesPassagePhase,
    demandesChangement: gouv.demandesChangement,
    arbitrages: gouv.arbitrages,
    audit: [],
    notifications: [],
  });
}
