import "server-only";
import { Perimetre, perimetresActifs, type EvenementAudit, type Id, type TypeEntite } from "@/domain";
import { filtreProjets } from "@/server/access/perimetre";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { verifierChaineAudit, type ResultatIntegrite } from "@/server/audit/integrite";
import type { Filtre } from "@/server/data/repositories";
import { getRepositories } from "@/server/data";
import { nomComplet } from "./commun";

export interface LigneAudit {
  id: Id;
  horodatage: string;
  acteur: string;
  acteurRole: string;
  action: string;
  entiteType: TypeEntite;
  entiteId: Id;
  projet: { id: Id; code: string; nom: string } | null;
  avant: Record<string, unknown> | null;
  apres: Record<string, unknown> | null;
  hash: string;
}

export interface JournalVue {
  lignes: LigneAudit[];
  total: number;
  integrite: ResultatIntegrite;
  projets: { id: Id; libelle: string }[];
  actions: string[];
}

export const TAILLE_PAGE_AUDIT = 50;

/**
 * Consultation du journal d'audit, restreinte au périmètre :
 * suiveur de projet → ses projets suivis ; chef de cellule → projets de sa cellule ; chef de département → tout
 * (y compris les événements hors projet : utilisateurs, référentiels…).
 * L'intégrité est vérifiée sur la chaîne complète.
 */
export async function consulterJournal(session: Session, f: { projetId?: Id | null; action?: string | null; page?: number }): Promise<JournalVue> {
  const perimetres = perimetresActifs(session.contexte, "audit.lire");
  if (perimetres.length === 0) throw new AccesRefuseError("Votre rôle ne permet pas de consulter le journal d'audit.");
  const estGlobal = perimetres.includes(Perimetre.GLOBAL);
  const repos = getRepositories();
  const projets = await repos.projets.lister(estGlobal ? undefined : filtreProjets(session.contexte, "audit.lire"), { trierPar: "code" });
  const ids = projets.map((p) => p.id);
  if (f.projetId && !ids.includes(f.projetId)) throw new AccesRefuseError("Ce projet est hors de votre périmètre.");

  const filtre: Filtre<EvenementAudit> = {
    ...(f.projetId ? { projetId: f.projetId } : !estGlobal ? { projetId: ids } : {}),
    ...(f.action ? { action: f.action } : {}),
  };

  const [tous, chaine] = await Promise.all([repos.audit.lister(filtre, { trierPar: "horodatage", ordre: "desc" }), repos.audit.listerChronologique()]);
  const page = Math.max(1, f.page ?? 1);
  const extraits = tous.slice((page - 1) * TAILLE_PAGE_AUDIT, page * TAILLE_PAGE_AUDIT);
  const acteurs = new Map((await repos.utilisateurs.lister({ id: [...new Set(extraits.map((e) => e.acteurId))] })).map((u) => [u.id, nomComplet(u)]));
  const pj = new Map(projets.map((p) => [p.id, p]));
  const actionsVisibles = estGlobal ? chaine : chaine.filter((e) => e.projetId && ids.includes(e.projetId));
  return {
    lignes: extraits.map((e) => {
      const p = e.projetId ? pj.get(e.projetId) : undefined;
      return {
        id: e.id,
        horodatage: e.horodatage,
        acteur: acteurs.get(e.acteurId) ?? e.acteurId,
        acteurRole: e.acteurRole,
        action: e.action,
        entiteType: e.entiteType,
        entiteId: e.entiteId,
        projet: p ? { id: p.id, code: p.code, nom: p.nom } : null,
        avant: e.avant as Record<string, unknown> | null,
        apres: e.apres as Record<string, unknown> | null,
        hash: e.hash,
      };
    }),
    total: tous.length,
    integrite: verifierChaineAudit(chaine),
    projets: projets.map((p) => ({ id: p.id, libelle: `${p.code} · ${p.nom}` })),
    actions: [...new Set(actionsVisibles.map((e) => e.action))].sort(),
  };
}
