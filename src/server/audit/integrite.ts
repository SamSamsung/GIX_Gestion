import { createHash } from "node:crypto";
import type { EvenementAudit } from "@/domain";

/**
 * Chaînage cryptographique du journal d'audit.
 * hash(n) = SHA-256(hash(n-1) + contenu canonique de n).
 * Modifier ou supprimer un événement casse la chaîne à partir de ce point.
 * Indépendant du stockage : réutilisable par l'implémentation BDD interne.
 */

/** JSON à clés triées : même entrée ⇒ même chaîne, quel que soit l'ordre d'insertion. */
function canonique(valeur: unknown): string {
  if (valeur === null || typeof valeur !== "object") return JSON.stringify(valeur) ?? "null";
  if (Array.isArray(valeur)) return `[${valeur.map(canonique).join(",")}]`;
  const entrees = Object.entries(valeur as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entrees.map(([k, v]) => `${JSON.stringify(k)}:${canonique(v)}`).join(",")}}`;
}

export function calculerHashAudit(evt: Omit<EvenementAudit, "hash">): string {
  const { hashPrecedent, ...contenu } = evt;
  return createHash("sha256")
    .update(hashPrecedent ?? "")
    .update(canonique(contenu))
    .digest("hex");
}

export type ResultatIntegrite =
  | { integre: true; nombre: number }
  | { integre: false; nombre: number; premierEvenementCorrompu: string };

/** Recalcule toute la chaîne (événements triés chronologiquement). */
export function verifierChaineAudit(evenements: readonly EvenementAudit[]): ResultatIntegrite {
  let precedent: string | null = null;
  for (const evt of evenements) {
    const { hash, ...reste } = evt;
    if (evt.hashPrecedent !== precedent || calculerHashAudit(reste) !== hash) {
      return { integre: false, nombre: evenements.length, premierEvenementCorrompu: evt.id };
    }
    precedent = hash;
  }
  return { integre: true, nombre: evenements.length };
}
