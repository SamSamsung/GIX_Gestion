/**
 * Règles de mise en page de la Fiche Descriptive Produit (1 page A4),
 * partagées par l'aperçu web et les exports `.odt` / `.pdf`.
 */

/** Nombre maximal d'éléments ou de caractères affichés par cadre pour tenir sur une page. */
export const LIMITES_FDP = {
  domaines: 6,
  presentation: 520,
  caracteristiques: 14,
  commentaire: 90,
  pointsForts: 7,
  limites: 7,
  conditionsEmploi: 5,
  retourOperateurs: 300,
  avisCellule: 300,
} as const;

export function tronquerTexte(texte: string, max: number): string {
  const propre = texte.replaceAll("\r\n", "\n").trim();
  if (propre.length <= max) return propre;
  return `${propre.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function tronquerListe(elements: string[], max: number): string[] {
  if (elements.length <= max) return elements;
  return [...elements.slice(0, max - 1), `… (+${elements.length - max + 1})`];
}
