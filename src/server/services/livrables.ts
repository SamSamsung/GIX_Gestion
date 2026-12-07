import "server-only";
import {
  Perimetre,
  Role,
  StatutLivrable,
  TAILLE_MAX_LIVRABLE_OCTETS,
  TypeEntite,
  TypeNotification,
  autoriser,
  perimetresActifs,
  verifierDepotPossible,
  verifierProjetModifiable,
  type Id,
  type Livrable,
  type Phase,
  type Tache,
} from "@/domain";
import { getRepositories } from "@/server/data";
import { projetsVisiblesPour, ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";
import { journaliser } from "./audit";
import { HORS_PERIMETRE, chargerProjet, chargerProjets, exigerProjetModifiable, nomComplet } from "./commun";
import { RegleMetierError } from "./erreurs";
import { notifier } from "./notifications";

export interface LivrableVue {
  id: Id;
  titre: string;
  type: string;
  validationAdministrative: boolean;
  statut: StatutLivrable;
  motifRejet: string | null;
  requisPourPhase: Phase | null;
  projet: { id: Id; nom: string };
  tache: { id: Id; titre: string } | null;
  derniereVersion: { numero: number; nomFichier: string; deposeLe: string; deposePar: string } | null;
  peutDeposer: boolean;
}

/** Propriétaires d'un livrable au sens du périmètre « SOI » : responsable du dépôt + assignés de la tâche liée. */
const proprietaires = (l: Livrable, tache: Tache | undefined) =>
  [l.responsableDepotId, ...(tache?.assigneIds ?? [])].filter((x): x is Id => !!x);

async function versVues(session: Session, livrables: Livrable[]): Promise<LivrableVue[]> {
  if (livrables.length === 0) return [];
  const repos = getRepositories();
  const ids = livrables.map((l) => l.id);
  const tacheIds = livrables.map((l) => l.tacheId).filter((x): x is Id => !!x);
  const [projets, types, taches, versions] = await Promise.all([
    chargerProjets(livrables.map((l) => l.projetId)),
    repos.typesLivrable.lister(),
    tacheIds.length ? repos.taches.lister({ id: tacheIds }) : Promise.resolve([]),
    repos.versionsLivrable.lister({ livrableId: ids }),
  ]);
  const deposants = await repos.utilisateurs.lister({ id: [...new Set(versions.map((v) => v.deposeParId))] });
  const typeParId = new Map(types.map((t) => [t.id, t]));
  const tacheParId = new Map(taches.map((t) => [t.id, t]));
  const userParId = new Map(deposants.map((u) => [u.id, u]));

  return livrables.flatMap((l) => {
    const projet = projets.get(l.projetId);
    if (!projet) return [];
    const tache = l.tacheId ? tacheParId.get(l.tacheId) : undefined;
    const typeObj = typeParId.get(l.typeLivrableId);
    const derniere = versions.filter((v) => v.livrableId === l.id).sort((a, b) => b.numero - a.numero)[0];
    return [
      {
        id: l.id,
        titre: l.titre,
        type: typeObj?.libelle ?? "—",
        validationAdministrative: !!typeObj?.validationAdministrative,
        statut: l.statut,
        motifRejet: l.motifRejet,
        requisPourPhase: l.requisPourPhase,
        projet: { id: projet.id, nom: projet.nom },
        tache: tache ? { id: tache.id, titre: tache.titre } : null,
        derniereVersion: derniere
          ? { numero: derniere.numero, nomFichier: derniere.nomFichier, deposeLe: derniere.deposeLe, deposePar: nomComplet(userParId.get(derniere.deposeParId)) }
          : null,
        peutDeposer:
          autoriser(session.contexte, "livrable.deposer", ressourceProjet(projet, proprietaires(l, tache))).autorise &&
          verifierDepotPossible(l.statut).ok &&
          verifierProjetModifiable(projet).ok,
      },
    ];
  });
}

/**
 * Livrables déposables dans le périmètre : pour les acteurs cellule (`livrable.deposer` sur CELLULE),
 * retourne tous les livrables de la cellule (pour pouvoir avancer même sans le suiveur).
 */
export async function listerMesLivrables(session: Session): Promise<LivrableVue[]> {
  const repos = getRepositories();
  const moi = session.utilisateur.id;
  const projets = await projetsVisiblesPour(repos, session.contexte, "livrable.lire");
  const lisibles = projets.map((p) => p.id);
  if (lisibles.length === 0) return [];

  const perimsDepot = perimetresActifs(session.contexte, "livrable.deposer");
  if (perimsDepot.includes(Perimetre.CELLULE) || perimsDepot.includes(Perimetre.GLOBAL)) {
    const tousCellule = await repos.livrables.lister({ projetId: lisibles });
    tousCellule.sort((a, b) => Number(b.responsableDepotId === moi) - Number(a.responsableDepotId === moi));
    return versVues(session, tousCellule);
  }

  const mesTaches = await repos.taches.lister({ assigneIds: moi, projetId: lisibles });
  const [commeResponsable, surMesTaches] = await Promise.all([
    repos.livrables.lister({ responsableDepotId: moi, projetId: lisibles }),
    mesTaches.length ? repos.livrables.lister({ tacheId: mesTaches.map((t) => t.id), projetId: lisibles }) : Promise.resolve([]),
  ]);
  const uniques = new Map([...commeResponsable, ...surMesTaches].map((l) => [l.id, l]));
  return versVues(session, [...uniques.values()]);
}

async function chargerLivrableDeposable(session: Session, livrableId: Id) {
  const repos = getRepositories();
  const livrable = await repos.livrables.trouverParId(livrableId);
  if (!livrable) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await chargerProjet(livrable.projetId);
  const tache = livrable.tacheId ? ((await repos.taches.trouverParId(livrable.tacheId)) ?? undefined) : undefined;
  verifierAcces(session, "livrable.deposer", ressourceProjet(projet, proprietaires(livrable, tache)));
  return { livrable, projet };
}

export async function obtenirLivrablePourDepot(session: Session, livrableId: Id): Promise<LivrableVue> {
  const { livrable } = await chargerLivrableDeposable(session, livrableId);
  const [vue] = await versVues(session, [livrable]);
  return vue!;
}

/**
 * Dépose une nouvelle version : le livrable passe « En attente de validation »
 * et le suiveur du projet (ou le service administratif si document administratif) est notifié.
 */
export async function deposerLivrable(
  session: Session,
  livrableId: Id,
  fichier: { nom: string; taille: number },
  commentaire: string,
): Promise<void> {
  const repos = getRepositories();
  const { livrable, projet } = await chargerLivrableDeposable(session, livrableId);
  exigerProjetModifiable(projet);
  const possible = verifierDepotPossible(livrable.statut);
  if (!possible.ok) throw new RegleMetierError(possible.erreur);
  if (!fichier.nom || fichier.taille <= 0) throw new RegleMetierError("Choisissez un fichier non vide à déposer.");
  if (fichier.taille > TAILLE_MAX_LIVRABLE_OCTETS) {
    throw new RegleMetierError(`Le fichier dépasse la taille maximale de ${TAILLE_MAX_LIVRABLE_OCTETS / 1024 / 1024} Mo.`);
  }

  const precedentes = await repos.versionsLivrable.compter({ livrableId });
  const numero = precedentes + 1;
  const nomFichier = fichier.nom.replace(/[\\/]/g, "_").slice(0, 200);
  const version = await repos.versionsLivrable.creer({
    livrableId,
    numero,
    nomFichier,
    tailleOctets: fichier.taille,
    // TODO: brancher BDD interne / GED — stocker le contenu et conserver ici sa clé.
    cleStockage: `memoire://${livrableId}/v${numero}/${nomFichier}`,
    commentaire: commentaire.trim().slice(0, 1000),
    deposeParId: session.utilisateur.id,
    deposeLe: new Date().toISOString(),
  });
  await repos.livrables.modifier(livrable.id, { statut: StatutLivrable.DEPOSE, motifRejet: null });

  await journaliser(session, {
    action: "livrable.deposer",
    entiteType: TypeEntite.LIVRABLE,
    entiteId: livrable.id,
    projet,
    avant: { statut: livrable.statut },
    apres: { statut: StatutLivrable.DEPOSE, version: numero, nomFichier, versionId: version.id },
  });

  const type = await repos.typesLivrable.trouverParId(livrable.typeLivrableId);
  if (type?.validationAdministrative) {
    const admins = await repos.utilisateurs.lister({ role: Role.SERVICE_ADMINISTRATIF, actif: true });
    for (const admin of admins) {
      if (admin.id === session.utilisateur.id) continue;
      await notifier({
        destinataireId: admin.id,
        type: TypeNotification.LIVRABLE_A_VALIDER,
        titre: `Document administratif à valider : « ${livrable.titre} »`,
        message: `${nomComplet(session.utilisateur)} a déposé la version ${numero} (${nomFichier}) sur ${projet.nom}.`,
        lien: "/administratif",
      });
    }
  } else if (projet.suiveurId !== session.utilisateur.id) {
    await notifier({
      destinataireId: projet.suiveurId,
      type: TypeNotification.LIVRABLE_A_VALIDER,
      titre: `Livrable à valider : « ${livrable.titre} »`,
      message: `${nomComplet(session.utilisateur)} a déposé la version ${numero} (${nomFichier}) sur ${projet.nom}.`,
      lien: "/projets/validations",
    });
  }
}
