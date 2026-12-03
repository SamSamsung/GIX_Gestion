import { versDate } from "./dates";

const fmtMois = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });

export interface Graduation {
  cle: string;
  /** Libellé du mois (vide si masqué faute de place). */
  libelle: string;
  /** Année affichée sur la 1re graduation et en janvier. */
  annee: string | null;
  gauche: number;
}

/**
 * Échelle de temps d'une frise (Gantt, roadmap) : position en % et
 * graduations mensuelles. Au-delà de 14 mois, un mois sur deux est libellé
 * pour éviter les chevauchements ; les années sont sur une ligne à part.
 */
export function echelle(debut: string, fin: string) {
  const t0 = versDate(debut).getTime();
  const duree = versDate(fin).getTime() - t0;
  const pos = (d: string) => ((versDate(d).getTime() - t0) / duree) * 100;
  const graduations: Graduation[] = [];
  const m = versDate(debut);
  m.setUTCDate(1);
  m.setUTCMonth(m.getUTCMonth() + 1);
  const total = Math.round(duree / (30.4 * 864e5));
  const pas = total > 14 ? 2 : 1;
  let i = 0;
  while (m.getTime() < t0 + duree) {
    const iso = m.toISOString().slice(0, 10);
    graduations.push({
      cle: iso,
      libelle: i % pas === 0 ? fmtMois.format(m).replace(".", "") : "",
      annee: m.getUTCMonth() === 0 || i === 0 ? String(m.getUTCFullYear()) : null,
      gauche: pos(iso),
    });
    m.setUTCMonth(m.getUTCMonth() + 1);
    i++;
  }
  return { pos, graduations };
}
