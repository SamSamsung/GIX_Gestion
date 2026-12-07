/**
 * Implémentation EN MÉMOIRE des repositories (données fictives).
 * État perdu au redémarrage du serveur — c'est voulu (démonstration).
 * TODO: brancher BDD interne — remplacer cette implémentation, pas l'interface.
 */
import type {
  ActionProjet,
  AffectationProjet,
  Arbitrage,
  Blocage,
  CategorieBudget,
  Cellule,
  DemandeChangement,
  DemandePassagePhase,
  DossierParcours,
  EvenementAudit,
  Jalon,
  LigneBudget,
  Livrable,
  Lot,
  MeteoProjet,
  ModeleProjet,
  Notification,
  Portefeuille,
  Programme,
  Projet,
  ReponseTestSubjectif,
  Risque,
  SaisieTemps,
  Tache,
  TypeLivrable,
  Utilisateur,
  VersionLivrable,
} from "@/domain";
import { calculerHashAudit } from "@/server/audit/integrite";
import type { AuditRepository, Creation, Modification, Repositories } from "../repositories";
import { CollectionMemoire, correspond, maintenant, nouvelId, trier } from "./collection";

/** Jeu de données initial, une liste par entité. */
export interface JeuDeDonnees {
  utilisateurs: Utilisateur[];
  cellules: Cellule[];
  typesLivrable: TypeLivrable[];
  categoriesBudget: CategorieBudget[];
  modelesProjet: ModeleProjet[];
  portefeuilles: Portefeuille[];
  programmes: Programme[];
  projets: Projet[];
  lots: Lot[];
  taches: Tache[];
  affectations: AffectationProjet[];
  saisiesTemps: SaisieTemps[];
  blocages: Blocage[];
  livrables: Livrable[];
  versionsLivrable: VersionLivrable[];
  jalons: Jalon[];
  lignesBudget: LigneBudget[];
  risques: Risque[];
  actions: ActionProjet[];
  meteos: MeteoProjet[];
  demandesPassagePhase: DemandePassagePhase[];
  demandesChangement: DemandeChangement[];
  parcours: DossierParcours[];
  reponsesTestSubjectif: ReponseTestSubjectif[];
  arbitrages: Arbitrage[];
  audit: EvenementAudit[];
  notifications: Notification[];
}

/** Repository CRUD standard (entités horodatées). */
function crud<T extends { id: string; creeLe: string; modifieLe: string }>(c: CollectionMemoire<T>) {
  return {
    trouverParId: c.trouverParId.bind(c),
    lister: c.lister.bind(c),
    compter: c.compter.bind(c),
    creer: (d: Creation<T>) => c.inserer(d as Omit<T, "id">),
    modifier: (id: string, m: Modification<T>) => c.modifier(id, m as Partial<T>),
  };
}

function lecture<T extends { id: string }>(c: CollectionMemoire<T>) {
  return {
    trouverParId: c.trouverParId.bind(c),
    lister: c.lister.bind(c),
    compter: c.compter.bind(c),
  };
}

function auditMemoire(initial: EvenementAudit[]): AuditRepository {
  // Tableau append-only : aucune opération ne réécrit un élément existant.
  const journal: EvenementAudit[] = initial.map((e) => Object.freeze(structuredClone(e)));
  return {
    async ajouter(evenement) {
      const precedent = journal.at(-1) ?? null;
      const sansHash = {
        ...structuredClone(evenement),
        id: nouvelId("aud"),
        horodatage: maintenant(),
        hashPrecedent: precedent?.hash ?? null,
      };
      const evt: EvenementAudit = Object.freeze({ ...sansHash, hash: calculerHashAudit(sansHash) });
      journal.push(evt);
      return structuredClone(evt);
    },
    async lister(filtre, options) {
      const res = journal.filter((e) => correspond(e, filtre));
      return trier(res, options ?? { trierPar: "horodatage", ordre: "desc" }).map((e) =>
        structuredClone(e),
      );
    },
    async listerChronologique() {
      return journal.map((e) => structuredClone(e));
    },
  };
}

export function creerRepositoriesMemoire(d: JeuDeDonnees): Repositories {
  const col = <T extends { id: string }>(nom: string, prefixe: string, items: T[]) =>
    new CollectionMemoire<T>(nom, prefixe, items);

  const utilisateurs = col("Utilisateur", "usr", d.utilisateurs);
  const programmes = col("Programme", "prg", d.programmes);
  const lots = col("Lot", "lot", d.lots);
  const taches = col("Tâche", "tac", d.taches);
  const affectations = col("Affectation", "aff", d.affectations);
  const saisies = col("Saisie de temps", "tps", d.saisiesTemps);
  const versions = col("Version de livrable", "ver", d.versionsLivrable);
  const jalons = col("Jalon", "jal", d.jalons);
  const lignes = col("Ligne de budget", "bud", d.lignesBudget);
  const meteos = col("Météo", "met", d.meteos);
  const demandesPassagePhase = col("Demande de passage de phase", "gat", d.demandesPassagePhase);
  const demandesChangement = col("Demande de changement", "chg", d.demandesChangement);
  const parcours = col("Dossier de parcours", "par", d.parcours ?? []);
  const reponsesTestSubjectif = col("Réponse test subjectif", "rep", d.reponsesTestSubjectif ?? []);
  const arbitrages = col("Arbitrage", "arb", d.arbitrages);
  const notifications = col("Notification", "not", d.notifications);

  return {
    utilisateurs: {
      ...crud(utilisateurs),
      trouverParEmail: (email) =>
        utilisateurs.trouverUn((u) => u.email.toLowerCase() === email.toLowerCase()),
      trouverParIdExterne: (idExterne) => utilisateurs.trouverUn((u) => u.idExterne === idExterne),
    },
    cellules: crud(col("Cellule", "cel", d.cellules)),
    typesLivrable: crud(col("Type de livrable", "tyl", d.typesLivrable)),
    categoriesBudget: crud(col("Catégorie budgétaire", "cat", d.categoriesBudget)),
    modelesProjet: crud(col("Modèle de projet", "mod", d.modelesProjet)),
    portefeuilles: crud(col("Portefeuille", "ptf", d.portefeuilles)),
    programmes: { ...crud(programmes), supprimer: programmes.supprimer.bind(programmes) },
    projets: crud(col("Projet", "prj", d.projets)),
    lots: { ...crud(lots), supprimer: lots.supprimer.bind(lots) },
    taches: { ...crud(taches), supprimer: taches.supprimer.bind(taches) },
    affectations: { ...crud(affectations), supprimer: affectations.supprimer.bind(affectations) },
    saisiesTemps: { ...crud(saisies), supprimer: saisies.supprimer.bind(saisies) },
    blocages: crud(col("Blocage", "blo", d.blocages)),
    livrables: crud(col("Livrable", "liv", d.livrables)),
    versionsLivrable: { ...lecture(versions), creer: (v) => versions.inserer(v, false) },
    jalons: { ...crud(jalons), supprimer: jalons.supprimer.bind(jalons) },
    lignesBudget: { ...crud(lignes), supprimer: lignes.supprimer.bind(lignes) },
    risques: crud(col("Risque", "rsq", d.risques)),
    actions: crud(col("Action", "act", d.actions)),
    meteos: {
      ...lecture(meteos),
      creer: (m) => meteos.inserer(m, false),
      trouverParSemaine: (projetId, semaine) =>
        meteos.trouverUn((m) => m.projetId === projetId && m.semaine === semaine),
    },
    demandesPassagePhase: crud(demandesPassagePhase),
    demandesChangement: crud(demandesChangement),
    parcours: crud(parcours),
    reponsesTestSubjectif: {
      ...crud(reponsesTestSubjectif),
      supprimer: reponsesTestSubjectif.supprimer.bind(reponsesTestSubjectif),
    },
    arbitrages: { ...lecture(arbitrages), creer: (a) => arbitrages.inserer(a as Omit<Arbitrage, "id">) },
    audit: auditMemoire(d.audit),
    notifications: {
      ...lecture(notifications),
      creer: (n) => notifications.inserer({ ...n, lue: false, creeLe: maintenant() }, false),
      marquerLue: async (id) => {
        await notifications.modifier(id, { lue: true }, false);
      },
    },
  };
}
