import "server-only";
import {
  StatutLivrable,
  TypeEntite,
  TypeNotification,
  autoriser,
  type Id,
  type Livrable,
  type Phase,
  type VersionLivrable,
} from "@/domain";
import { getRepositories } from "@/server/data";
import { filtreProjets, ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { journaliser } from "../audit";
import { HORS_PERIMETRE, chargerProjets, nomComplet } from "../commun";
import { RegleMetierError } from "../erreurs";
import { notifier } from "../notifications";
import { projetAutorise, projetModifiable } from "./acces";

export interface LivrableProjetVue {
  id: Id;
  titre: string;
  type: string;
  statut: StatutLivrable;
  requisPourPhase: Phase | null;
  tache: string | null;
  responsable: string;
  motifRejet: string | null;
  versions: (VersionLivrable & { deposePar: string })[];
  projet: { id: Id; nom: string };
  /** Validable par l'utilisateur : droit + déposé + il n'est pas l'auteur du dernier dépôt. */
  validable: boolean;
  raisonNonValidable: string | null;
}

async function versVues(session: Session, livrables: Livrable[]): Promise<LivrableProjetVue[]> {
  if (livrables.length === 0) return [];
  const repos = getRepositories();
  const [projets, types, versions, taches] = await Promise.all([
    chargerProjets(livrables.map((l) => l.projetId)),
    repos.typesLivrable.lister(),
    repos.versionsLivrable.lister({ livrableId: livrables.map((l) => l.id) }, { trierPar: "numero", ordre: "desc" }),
    repos.taches.lister({ id: livrables.map((l) => l.tacheId).filter((x): x is Id => !!x) }),
  ]);
  const userIds = [...new Set([...versions.map((v) => v.deposeParId), ...livrables.map((l) => l.responsableDepotId).filter((x): x is Id => !!x)])];
  const users = new Map((await repos.utilisateurs.lister({ id: userIds })).map((u) => [u.id, nomComplet(u)]));
  const type = new Map(types.map((t) => [t.id, t.libelle]));
  const tache = new Map(taches.map((t) => [t.id, t.titre]));

  return livrables.flatMap((l) => {
    const projet = projets.get(l.projetId);
    if (!projet) return [];
    const vs = versions.filter((v) => v.livrableId === l.id).map((v) => ({ ...v, deposePar: users.get(v.deposeParId) ?? "—" }));
    const droit = autoriser(session.contexte, "livrable.valider", ressourceProjet(projet)).autorise;
    const auteur = vs[0]?.deposeParId === session.utilisateur.id;
    const raison = !droit
      ? null
      : l.statut !== StatutLivrable.DEPOSE
        ? null
        : auteur
          ? "Vous avez déposé cette version : un autre valideur est nécessaire (séparation des pouvoirs)."
          : null;
    return [
      {
        id: l.id,
        titre: l.titre,
        type: type.get(l.typeLivrableId) ?? "—",
        statut: l.statut,
        requisPourPhase: l.requisPourPhase,
        tache: l.tacheId ? (tache.get(l.tacheId) ?? null) : null,
        responsable: l.responsableDepotId ? (users.get(l.responsableDepotId) ?? "—") : "—",
        motifRejet: l.motifRejet,
        versions: vs,
        projet: { id: projet.id, nom: projet.nom },
        validable: droit && l.statut === StatutLivrable.DEPOSE && !auteur,
        raisonNonValidable: raison,
      },
    ];
  });
}

export async function obtenirLivrablesProjet(session: Session, projetId: Id) {
  const projet = await projetAutorise(session, projetId, "livrable.lire");
  const repos = getRepositories();
  const [livrables, types, taches, affectations] = await Promise.all([
    repos.livrables.lister({ projetId }),
    repos.typesLivrable.lister({ actif: true }, { trierPar: "libelle" }),
    repos.taches.lister({ projetId }, { trierPar: "titre" }),
    repos.affectations.lister({ projetId }),
  ]);
  const personnes = await repos.utilisateurs.lister({ id: [projet.porteurId, ...affectations.map((a) => a.utilisateurId)], actif: true }, { trierPar: "nom" });
  const ordre: Record<StatutLivrable, number> = { DEPOSE: 0, REJETE: 1, ATTENDU: 2, VALIDE: 3 };
  const vues = (await versVues(session, livrables)).sort((a, b) => ordre[a.statut] - ordre[b.statut] || a.titre.localeCompare(b.titre));
  return {
    livrables: vues,
    types: types.map((t) => ({ id: t.id, libelle: t.libelle })),
    taches: taches.map((t) => ({ id: t.id, titre: t.titre })),
    personnes: personnes.map((u) => ({ id: u.id, nom: nomComplet(u) })),
  };
}

/** Tous les livrables en attente de MA validation (tous mes projets). */
export async function listerLivrablesAValider(session: Session): Promise<LivrableProjetVue[]> {
  const repos = getRepositories();
  const projets = await repos.projets.lister(filtreProjets(session.contexte, "livrable.valider"));
  if (projets.length === 0) return [];
  const livrables = await repos.livrables.lister({ projetId: projets.map((p) => p.id), statut: StatutLivrable.DEPOSE });
  return versVues(session, livrables);
}

async function chargerPourValidation(session: Session, livrableId: Id) {
  const repos = getRepositories();
  const livrable = await repos.livrables.trouverParId(livrableId);
  if (!livrable) throw new AccesRefuseError(HORS_PERIMETRE);
  const projet = await projetModifiable(session, livrable.projetId, "livrable.valider");
  if (livrable.statut !== StatutLivrable.DEPOSE) throw new RegleMetierError("Seul un livrable déposé (en attente) peut être validé ou rejeté.");
  const [derniere] = await repos.versionsLivrable.lister({ livrableId }, { trierPar: "numero", ordre: "desc", limite: 1 });
  if (derniere?.deposeParId === session.utilisateur.id) {
    throw new RegleMetierError("Vous ne pouvez pas valider un livrable que vous avez vous-même déposé (séparation des pouvoirs).");
  }
  return { livrable, projet, derniere };
}

export async function validerLivrable(session: Session, livrableId: Id) {
  const { livrable, projet, derniere } = await chargerPourValidation(session, livrableId);
  const maintenant = new Date().toISOString();
  await getRepositories().livrables.modifier(livrableId, { statut: StatutLivrable.VALIDE, validateurId: session.utilisateur.id, valideLe: maintenant, motifRejet: null });
  await journaliser(session, { action: "livrable.valider", entiteType: TypeEntite.LIVRABLE, entiteId: livrableId, projet, avant: { statut: livrable.statut }, apres: { statut: StatutLivrable.VALIDE, version: derniere?.numero } });
  if (derniere) {
    await notifier({
      destinataireId: derniere.deposeParId,
      type: TypeNotification.LIVRABLE_A_VALIDER,
      titre: `Livrable validé : « ${livrable.titre} »`,
      message: `${nomComplet(session.utilisateur)} a validé la version ${derniere.numero} (${projet.nom}).`,
      lien: "/cellule/livrables",
    });
  }
}

export const LONGUEUR_MIN_MOTIF = 10;

export async function rejeterLivrable(session: Session, livrableId: Id, motif: string) {
  const texte = motif.trim();
  if (texte.length < LONGUEUR_MIN_MOTIF) throw new RegleMetierError("Expliquez ce qui doit être corrigé (au moins 10 caractères).");
  const { livrable, projet, derniere } = await chargerPourValidation(session, livrableId);
  await getRepositories().livrables.modifier(livrableId, { statut: StatutLivrable.REJETE, motifRejet: texte });
  await journaliser(session, { action: "livrable.rejeter", entiteType: TypeEntite.LIVRABLE, entiteId: livrableId, projet, avant: { statut: livrable.statut }, apres: { statut: StatutLivrable.REJETE, motifRejet: texte } });
  const destinataire = derniere?.deposeParId ?? livrable.responsableDepotId;
  if (destinataire) {
    await notifier({
      destinataireId: destinataire,
      type: TypeNotification.LIVRABLE_REJETE,
      titre: `Livrable à corriger : « ${livrable.titre} »`,
      message: texte,
      lien: "/cellule/livrables",
    });
  }
}

export async function creerLivrableAttendu(
  session: Session,
  projetId: Id,
  d: { titre: string; typeLivrableId: Id; tacheId: Id | null; responsableDepotId: Id; requisPourPhase: Phase | null },
) {
  const projet = await projetModifiable(session, projetId, "projet.modifier");
  const repos = getRepositories();
  if (!(await repos.typesLivrable.trouverParId(d.typeLivrableId))) throw new RegleMetierError("Type de livrable inconnu.");
  if (d.tacheId) {
    const t = await repos.taches.trouverParId(d.tacheId);
    if (!t || t.projetId !== projetId) throw new RegleMetierError("Tâche inconnue.");
  }
  const l = await repos.livrables.creer({
    projetId, lotId: null, ...d, statut: StatutLivrable.ATTENDU, validateurId: null, valideLe: null, motifRejet: null,
  });
  await journaliser(session, { action: "livrable.creer", entiteType: TypeEntite.LIVRABLE, entiteId: l.id, projet, apres: d });
}
