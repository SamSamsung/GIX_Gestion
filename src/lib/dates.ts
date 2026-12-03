/**
 * Utilitaires de dates (pur, sans dépendance). Toutes les dates « jour »
 * sont des chaînes ISO `AAAA-MM-JJ` interprétées en UTC, pour éviter les
 * décalages de fuseau horaire entre serveur et navigateur.
 */

const JOUR_MS = 86_400_000;

export const versDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const versISO = (d: Date) => d.toISOString().slice(0, 10);
/** Fuseau de référence pour « aujourd'hui » (hypothèse : entreprise en France métropolitaine). */
const FUSEAU = "Europe/Paris";
const fmtISO = new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit" });
/** Date du jour dans le fuseau de l'entreprise (et non en UTC). */
export const aujourdhuiISO = (maintenant = new Date()) => fmtISO.format(maintenant);
export const ajouterJours = (iso: string, n: number) => versISO(new Date(versDate(iso).getTime() + n * JOUR_MS));

/** Semaine ISO 8601 d'une date, ex. "2026-W49". */
export function semaineISO(iso: string): string {
  const d = versDate(iso);
  const jour = d.getUTCDay() || 7; // lundi = 1 … dimanche = 7
  d.setUTCDate(d.getUTCDate() + 4 - jour); // jeudi de la même semaine
  const annee = d.getUTCFullYear();
  const debutAnnee = Date.UTC(annee, 0, 1);
  const numero = Math.ceil(((d.getTime() - debutAnnee) / JOUR_MS + 1) / 7);
  return `${annee}-W${String(numero).padStart(2, "0")}`;
}

const MOTIF_SEMAINE = /^(\d{4})-W(\d{2})$/;
export const estSemaineValide = (s: string | undefined | null): s is string =>
  !!s && MOTIF_SEMAINE.test(s) && semaineISO(lundiDeSemaine(s)) === s;

/** Lundi d'une semaine ISO. */
export function lundiDeSemaine(semaine: string): string {
  const m = MOTIF_SEMAINE.exec(semaine);
  if (!m) throw new Error(`Semaine invalide : ${semaine}`);
  const annee = Number(m[1]);
  const numero = Number(m[2]);
  const quatreJanvier = new Date(Date.UTC(annee, 0, 4));
  const jour = quatreJanvier.getUTCDay() || 7;
  const lundiS1 = Date.UTC(annee, 0, 4 - jour + 1);
  return versISO(new Date(lundiS1 + (numero - 1) * 7 * JOUR_MS));
}

export const joursDeSemaine = (semaine: string, nombre = 7) =>
  Array.from({ length: nombre }, (_, i) => ajouterJours(lundiDeSemaine(semaine), i));

export const decalerSemaine = (semaine: string, n: number) => semaineISO(ajouterJours(lundiDeSemaine(semaine), n * 7));

const fmtJour = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", timeZone: "UTC" });
const fmtCourt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
export const libelleJour = (iso: string) => fmtJour.format(versDate(iso));
export const libelleDateCourte = (iso: string) => fmtCourt.format(versDate(iso));

export function libelleSemaine(semaine: string): string {
  const jours = joursDeSemaine(semaine);
  return `Semaine ${semaine.slice(-2)} · du ${libelleDateCourte(jours[0]!)} au ${libelleDateCourte(jours[6]!)}`;
}

/**
 * Heure locale (Paris) décomposée, pour les échéances « vendredi 18 h ».
 * `jourSemaine` : 1 = lundi … 7 = dimanche.
 */
export function heureLocale(maintenant = new Date()): { date: string; jourSemaine: number; heure: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: FUSEAU,
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(maintenant);
  const jours: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return {
    date: aujourdhuiISO(maintenant),
    jourSemaine: jours[parts.find((p) => p.type === "weekday")?.value ?? "Mon"] ?? 1,
    heure: Number(parts.find((p) => p.type === "hour")?.value ?? 0),
  };
}

/** Vrai si on a dépassé vendredi 18 h (heure de Paris) dans la semaine courante. */
export function echeanceMeteoDepassee(maintenant = new Date()): boolean {
  const { jourSemaine, heure } = heureLocale(maintenant);
  return jourSemaine > 5 || (jourSemaine === 5 && heure >= 18);
}
