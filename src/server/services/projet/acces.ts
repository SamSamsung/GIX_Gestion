import "server-only";
import { autoriser, verifierProjetModifiable, type Id, type Permission, type Projet } from "@/domain";
import { ressourceProjet } from "@/server/access/perimetre";
import { verifierAcces, type Session } from "@/server/access/session";
import { chargerProjet, exigerProjetModifiable } from "../commun";

/** Charge un projet et vérifie la permission (rôle + périmètre). */
export async function projetAutorise(session: Session, projetId: Id, permission: Permission): Promise<Projet> {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, permission, ressourceProjet(projet));
  return projet;
}

/** Idem + projet actif (écriture). */
export async function projetModifiable(session: Session, projetId: Id, permission: Permission): Promise<Projet> {
  const projet = await projetAutorise(session, projetId, permission);
  exigerProjetModifiable(projet);
  return projet;
}

const PERMISSIONS_UI = [
  "projet.modifier",
  "projet.changerSuiveur",
  "planning.lire",
  "planning.modifier",
  "tache.creer",
  "tache.affecter",
  "ressource.lire",
  "ressource.affecter",
  "budget.lire",
  "budget.modifier",
  "risque.lire",
  "risque.gerer",
  "livrable.lire",
  "livrable.valider",
  "livrable.validerAdmin",
  "livrable.deposer",
  "meteo.lire",
  "meteo.publier",
  "blocage.lire",
  "blocage.resoudre",
  "gate.soumettre",
  "gate.valider",
  "changement.lire",
  "changement.soumettre",
  "changement.approuver",
  "projet.suspendre",
  "projet.supprimer",
  "audit.lire",
] as const satisfies readonly Permission[];
export type DroitsProjet = Record<(typeof PERMISSIONS_UI)[number], boolean> & { actif: boolean };

/**
 * Droits de l'utilisateur sur un projet, pour l'AFFICHAGE (boutons, onglets).
 * Les écritures sont toujours revérifiées par les services.
 */
export function droitsSurProjet(session: Session, projet: Projet): DroitsProjet {
  const r = ressourceProjet(projet);
  const actif = verifierProjetModifiable(projet).ok;
  const droits = Object.fromEntries(
    PERMISSIONS_UI.map((p) => {
      const lecture = p.endsWith(".lire");
      const ok = autoriser(session.contexte, p, r).autorise;
      return [p, ok && (lecture || actif || p === "projet.suspendre" || p === "projet.supprimer")];
    }),
  ) as Record<(typeof PERMISSIONS_UI)[number], boolean>;
  return { ...droits, actif };
}
