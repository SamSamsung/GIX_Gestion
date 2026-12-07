import "server-only";
import { Role, StatutProjet, TypeNotification, type Id } from "@/domain";
import { aujourdhuiISO, semaineISO, versDate } from "@/lib/dates";
import { getRepositories } from "@/server/data";
import { etatsMeteo } from "./projet/meteo";

/** Jour à partir duquel on relance une météo non publiée (4 = jeudi, heure de Paris). */
export const JOUR_RELANCE_METEO = 4;

/**
 * Relances et alertes de la météo hebdomadaire obligatoire :
 *  - à partir du jeudi, relance du suiveur si la météo de la semaine manque ;
 *  - après l'échéance (vendredi 18 h) ou si la semaine précédente manque,
 *    alerte du suiveur ET du chef de département.
 * Idempotent : au plus une relance et une alerte par projet, destinataire et semaine.
 *
 * TODO: brancher ordonnanceur interne — en production, appeler cette fonction
 * depuis un job planifié (ex. toutes les heures) plutôt qu'à la navigation.
 */
export async function executerRelancesMeteo(maintenant = new Date()): Promise<number> {
  const repos = getRepositories();
  const projets = await repos.projets.lister({ statut: StatutProjet.ACTIF, supprimeLe: null });
  const etats = await etatsMeteo(projets, maintenant);
  const jour = aujourdhuiISO(maintenant);
  const semaine = semaineISO(jour);
  const jourSemaine = versDate(jour).getUTCDay() || 7;
  const [programmes, chefsDep] = await Promise.all([
    repos.programmes.lister(),
    repos.utilisateurs.lister({ role: Role.CHEF_DEPARTEMENT, actif: true }),
  ]);
  const chefsParProg = new Map(programmes.map((p) => [p.id, p.chefDepartementId]));
  const chefDefaut = chefsDep[0]?.id ?? null;
  let envoyees = 0;

  const envoyerUneFois = async (destinataireId: Id, type: TypeNotification, titre: string, message: string, lien: string) => {
    const deja = await repos.notifications.lister({ destinataireId, type, lien });
    if (deja.some((n) => n.titre === titre)) return;
    await repos.notifications.creer({ destinataireId, type, titre, message, lien });
    envoyees++;
  };

  for (const p of projets) {
    const etat = etats.get(p.id);
    const lien = `/projets/${p.id}/meteo`;
    if (etat === "A_FAIRE" && jourSemaine >= JOUR_RELANCE_METEO) {
      await envoyerUneFois(p.suiveurId, TypeNotification.RELANCE_METEO, `Météo ${semaine} à publier : ${p.nom}`, "La météo hebdomadaire est attendue avant vendredi 18 h.", lien);
    }
    if (etat === "EN_RETARD") {
      const titre = `Météo ${semaine} en retard : ${p.nom}`;
      await envoyerUneFois(p.suiveurId, TypeNotification.ALERTE_METEO_EN_RETARD, titre, "La météo hebdomadaire obligatoire n'a pas été publiée dans les délais.", lien);
      const chef = (p.programmeId ? chefsParProg.get(p.programmeId) : null) ?? chefDefaut;
      if (chef && chef !== p.suiveurId) {
        await envoyerUneFois(chef, TypeNotification.ALERTE_METEO_EN_RETARD, titre, `Le suiveur du projet ${p.code} n'a pas publié sa météo.`, lien);
      }
    }
  }
  return envoyees;
}

const CLE = Symbol.for("gix.relances.derniere");
const INTERVALLE_MS = 10 * 60 * 1000;

/** Déclenchement opportuniste et limité (au plus toutes les 10 minutes). */
export async function declencherRelancesSiNecessaire(): Promise<void> {
  const g = globalThis as Record<symbol, number | undefined>;
  const maintenant = Date.now();
  if (g[CLE] && maintenant - g[CLE]! < INTERVALLE_MS) return;
  g[CLE] = maintenant;
  await executerRelancesMeteo(new Date(maintenant));
}
