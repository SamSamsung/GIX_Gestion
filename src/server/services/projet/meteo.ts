import "server-only";
import {
  Meteo,
  TypeEntite,
  TypeNotification,
  etatMeteo,
  type EtatMeteo,
  type Id,
  type MeteoProjet,
  type Projet,
} from "@/domain";
import { aujourdhuiISO, decalerSemaine, echeanceMeteoDepassee, semaineISO } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import type { Session } from "@/server/access/session";
import { journaliser } from "../audit";
import { nomComplet } from "../commun";
import { RegleMetierError } from "../erreurs";
import { notifier } from "../notifications";
import { projetAutorise, projetModifiable } from "./acces";

/** État météo d'un ensemble de projets (une requête). */
export async function etatsMeteo(projets: Projet[], maintenant = new Date()): Promise<Map<Id, EtatMeteo>> {
  if (projets.length === 0) return new Map();
  const jour = aujourdhuiISO(maintenant);
  const semaineCourante = semaineISO(jour);
  const semainePrecedente = decalerSemaine(semaineCourante, -1);
  const meteos = await getRepositories().meteos.lister({ projetId: projets.map((p) => p.id), semaine: [semaineCourante, semainePrecedente] });
  const echeanceDepassee = echeanceMeteoDepassee(maintenant);
  return new Map(
    projets.map((p) => [
      p.id,
      etatMeteo({
        statut: p.statut,
        semainesPubliees: new Set(meteos.filter((m) => m.projetId === p.id).map((m) => m.semaine)),
        semaineCourante,
        semainePrecedente,
        echeanceDepassee,
        projetDemarreAvant: semaineISO(p.creeLe.slice(0, 10)) < semaineCourante,
      }),
    ]),
  );
}

export async function obtenirMeteo(session: Session, projetId: Id) {
  const projet = await projetAutorise(session, projetId, "meteo.lire");
  const repos = getRepositories();
  const historique = await repos.meteos.lister({ projetId }, { trierPar: "semaine", ordre: "desc", limite: 12 });
  const auteurs = new Map((await repos.utilisateurs.lister({ id: [...new Set(historique.map((m) => m.auteurId))] })).map((u) => [u.id, nomComplet(u)]));
  const semaine = semaineISO(aujourdhuiISO());
  return {
    semaine,
    etat: (await etatsMeteo([projet])).get(projet.id)!,
    dejaPubliee: historique.some((m) => m.semaine === semaine),
    historique: historique.map((m) => ({ ...m, auteur: auteurs.get(m.auteurId) ?? "—" })),
  };
}

export type DonneesMeteo = Pick<MeteoProjet, "globale" | "delai" | "cout" | "perimetre" | "risques" | "faitsMarquants" | "pointsAttention">;

export async function publierMeteo(session: Session, projetId: Id, d: DonneesMeteo) {
  const projet = await projetModifiable(session, projetId, "meteo.publier");
  const repos = getRepositories();
  const jour = aujourdhuiISO();
  const semaine = semaineISO(jour);
  if (await repos.meteos.trouverParSemaine(projetId, semaine)) {
    throw new RegleMetierError("La météo de cette semaine est déjà publiée. Elle n'est plus modifiable ; vous publierez la suivante la semaine prochaine.");
  }
  const axes = [d.delai, d.cout, d.perimetre, d.risques];
  if (d.globale === Meteo.VERT && axes.includes(Meteo.ROUGE)) {
    throw new RegleMetierError("La météo globale ne peut pas être verte si un axe est rouge.");
  }
  if (d.globale !== Meteo.VERT && !d.pointsAttention.trim()) {
    throw new RegleMetierError("Une météo orange ou rouge doit expliquer les points d'attention.");
  }
  const m = await repos.meteos.creer({ ...d, projetId, semaine, auteurId: session.utilisateur.id, publieeLe: new Date().toISOString() });
  await repos.projets.modifier(projetId, { derniereMeteo: d.globale, derniereMeteoLe: jour });
  await journaliser(session, { action: "meteo.publier", entiteType: TypeEntite.METEO, entiteId: m.id, projet, avant: { meteo: projet.derniereMeteo }, apres: { semaine, ...d } });

  if (d.globale === Meteo.ROUGE) {
    const programme = projet.programmeId ? await repos.programmes.trouverParId(projet.programmeId) : null;
    const destinataires = programme
      ? [programme.chefDepartementId]
      : (await repos.utilisateurs.lister({ role: "CHEF_DEPARTEMENT", actif: true })).map((u) => u.id);
    for (const dest of destinataires) {
      await notifier({
        destinataireId: dest,
        type: TypeNotification.ALERTE_METEO_EN_RETARD,
        titre: `Météo rouge : ${projet.nom}`,
        message: `${nomComplet(session.utilisateur)} : ${d.pointsAttention}`,
        lien: `/projets/${projet.id}/meteo`,
      });
    }
  }
}
