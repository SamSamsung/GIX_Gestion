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
import { donneesParcours } from "./donnees-parcours";

const T0 = "2026-09-01T08:00:00.000Z";
const h = { creeLe: T0, modifieLe: T0 };

// --- Référentiels -------------------------------------------------------------
const cellules = [
  { id: "cel_dev", code: "DEV", libelle: "Cellule Développement", actif: true, ...h },
  { id: "cel_infra", code: "INFRA", libelle: "Cellule Infrastructure", actif: true, ...h },
  { id: "cel_data", code: "DATA", libelle: "Cellule Métier & Données", actif: true, ...h },
];

const typesLivrable = [
  ["tyl_opportunite", "OPP", "Fiche d'opportunité", "Justifie l'intérêt du projet.", false],
  ["tyl_cadrage", "CAD", "Note de cadrage", "Objectifs, périmètre, budget, risques.", false],
  ["tyl_planning", "PLA", "Planning de référence", "Planning validé servant de base au suivi.", false],
  ["tyl_recette", "REC", "PV de recette", "Procès-verbal de recette signé.", true],
  ["tyl_devis", "DEV", "Devis / Bon de commande", "Pièce contractuelle ou devis validé par le service administratif.", true],
  ["tyl_convention", "CONV", "Convention / Validation budgétaire", "Document administratif ou convention interne à viser.", true],
  ["tyl_bilan", "BIL", "Bilan de projet", "Retour d'expérience et bilan final.", false],
  ["tyl_technique", "TEC", "Document technique", "Spécification, dossier d'architecture…", false],
].map(([id, code, libelle, description, validationAdministrative]) => ({
  id: id as string,
  code: code as string,
  libelle: libelle as string,
  description: description as string,
  validationAdministrative: validationAdministrative as boolean,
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

// --- Utilisateurs (les 6 rôles représentés) -------------------------------------
const u = (
  id: string,
  prenom: string,
  nom: string,
  role: Role,
  celluleId: string | null,
  idExterne: string,
): Utilisateur => ({
  id,
  idExterne,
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
  u("usr_chef_dep", "Philippe", "Durand", Role.CHEF_DEPARTEMENT, null, "E1001"),
  u("usr_chef_dev", "Marc", "Laurent", Role.CHEF_CELLULE, "cel_dev", "E1014"),
  u("usr_chef_infra", "Élodie", "Bernard", Role.CHEF_CELLULE, "cel_infra", "E1015"),
  u("usr_suiv_dev", "Julien", "Moreau", Role.SUIVEUR_PROJET, "cel_dev", "E1004"),
  u("usr_suiv_infra", "Sophie", "Lefèvre", Role.SUIVEUR_PROJET, "cel_infra", "E1005"),
  u("usr_suiv_data", "Karim", "Haddad", Role.SUIVEUR_PROJET, "cel_data", "E1006"),
  u("usr_mbr_dev1", "Léa", "Garnier", Role.MEMBRE_CELLULE, "cel_dev", "E1007"),
  u("usr_mbr_dev2", "Thomas", "Roux", Role.MEMBRE_CELLULE, "cel_dev", "E1008"),
  u("usr_mbr_infra", "Inès", "Fontaine", Role.MEMBRE_CELLULE, "cel_infra", "E1009"),
  u("usr_mbr_data", "Hugo", "Lambert", Role.MEMBRE_CELLULE, "cel_data", "E1010"),
  u("usr_porteur_op1", "Antoine", "Mercier", Role.PORTEUR_PROJET, null, "E1003"),
  u("usr_porteur_op2", "Nadia", "Benali", Role.PORTEUR_PROJET, null, "E1013"),
  u("usr_admin_srv", "Claire", "Martin", Role.SERVICE_ADMINISTRATIF, null, "E1002"),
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
    chefDepartementId: "usr_chef_dep",
    couleur: "#4f6df5",
    url: null,
    ordre: 1,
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
    chefDepartementId: "usr_chef_dep",
    couleur: "#8b5cf6",
    url: null,
    ordre: 2,
    dateDebut: "2026-03-01",
    dateFin: "2027-09-30",
    ...h,
  },
];

const projet = (
  p: Partial<Projet> &
    Pick<Projet, "id" | "code" | "nom" | "programmeId" | "suiveurId" | "porteurId" | "celluleId" | "phase" | "couleur" | "ordre">,
): Projet => ({
  modeleId: "mod_standard",
  description: "",
  statut: StatutProjet.ACTIF,
  url: null,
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
    suiveurId: "usr_suiv_dev",
    porteurId: "usr_porteur_op1",
    celluleId: "cel_dev",
    phase: Phase.EXECUTION,
    couleur: "#4f6df5",
    ordre: 1,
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
    suiveurId: "usr_suiv_infra",
    porteurId: "usr_suiv_infra", // Créé par le suiveur Infra : il est aussi porteur de ce projet
    celluleId: "cel_infra",
    phase: Phase.PLANIFICATION,
    couleur: "#10b981",
    ordre: 2,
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
    suiveurId: "usr_mbr_dev2", // Membre désigné suiveur par le chef de cellule !
    porteurId: "usr_porteur_op1",
    celluleId: "cel_dev",
    phase: Phase.CADRAGE,
    couleur: "#f59e0b",
    ordre: 3,
    objectifs: "Livrer plus souvent et plus sûrement.",
    beneficiaires: "Équipes de développement",
  }),
  projet({
    id: "prj_crm",
    code: "PRJ-004",
    nom: "Référentiel client unique",
    description: "Consolidation des données clients dans un référentiel unique.",
    programmeId: "prg_client",
    suiveurId: "usr_suiv_data",
    porteurId: "usr_porteur_op2",
    celluleId: "cel_data",
    phase: Phase.EXECUTION,
    couleur: "#8b5cf6",
    ordre: 4,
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
    suiveurId: "usr_suiv_data",
    porteurId: "usr_porteur_op2",
    celluleId: "cel_data",
    phase: Phase.INITIALISATION,
    couleur: "#06b6d4",
    ordre: 5,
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
  affectation("aff_3", "prj_outillage", "usr_suiv_dev", "Référent technique", 30),
  affectation("aff_4", "prj_cloud", "usr_mbr_infra", "Ingénieure système", 100),
  affectation("aff_5", "prj_crm", "usr_mbr_data", "Analyste données", 100),
];

export function donneesFictives(maintenant = new Date()): JeuDeDonnees {
  const ope = donneesOperationnelles(maintenant);
  const gouv = donneesGouvernance(maintenant);
  const parc = donneesParcours(maintenant);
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
    parcours: parc.parcours,
    reponsesTestSubjectif: parc.reponsesTestSubjectif,
    arbitrages: gouv.arbitrages,
    audit: [],
    notifications: [],
  });
}
