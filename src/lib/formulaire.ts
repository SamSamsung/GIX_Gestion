/**
 * Lecture typée des FormData (Server Actions) avec zod.
 * Les champs vides deviennent `undefined` / `null` selon le schéma.
 */
import { z } from "zod";
import type { EtatAction } from "./etat-action";

const vide = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

export const champ = {
  texte: (min = 1, max = 2000, message = "Ce champ est obligatoire.") =>
    z.preprocess((v) => (typeof v === "string" ? v.trim() : v), z.string({ error: message }).min(min, message).max(max, `Maximum ${max} caractères.`)),
  texteOptionnel: (max = 2000) =>
    z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.string().max(max, `Maximum ${max} caractères.`)),
  id: () => z.string({ error: "Sélection obligatoire." }).min(1, "Sélection obligatoire."),
  idOptionnel: () => z.preprocess(vide, z.string().min(1).nullable().default(null)),
  date: (message = "Date obligatoire.") =>
    z.preprocess(vide, z.string({ error: message }).regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.")),
  dateOptionnelle: () => z.preprocess(vide, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.").nullable().default(null)),
  entier: (min: number, max: number, message = "Nombre invalide.") =>
    z.preprocess(vide, z.coerce.number({ error: message }).int(message).min(min, message).max(max, message)),
  nombreOptionnel: (min: number, max: number) =>
    z.preprocess((v) => (vide(v) === undefined ? null : String(v).replace(",", ".")), z.coerce.number().min(min).max(max).nullable()),
  /** Montant saisi en euros (« 12 500,50 ») → centimes. */
  euros: (message = "Montant invalide.") =>
    z.preprocess(
      (v) => (typeof v === "string" ? v.replace(/[\s €]/g, "").replace(",", ".") : v),
      z.coerce.number({ error: message }).min(0, "Le montant doit être positif.").max(1e11, message),
    ).transform((e) => Math.round(e * 100)),
  case: () => z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  liste: () => z.array(z.string().min(1)).default([]),
};

/** Convertit un FormData en objet (les clés répétées deviennent des tableaux si `multiples` les liste). */
export function lireFormulaire(f: FormData, multiples: string[] = []): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of new Set(f.keys())) {
    if (k.startsWith("$ACTION")) continue;
    o[k] = multiples.includes(k) ? f.getAll(k).filter((v) => typeof v === "string") : f.get(k);
  }
  for (const k of multiples) o[k] ??= [];
  return o;
}

export type Lecture<T> = { ok: true; donnees: T } | { ok: false; etat: EtatAction };

export function analyser<S extends z.ZodType>(schema: S, f: FormData, multiples: string[] = []): Lecture<z.infer<S>> {
  const r = schema.safeParse(lireFormulaire(f, multiples));
  if (r.success) return { ok: true, donnees: r.data };
  const premier = r.error.issues[0];
  return { ok: false, etat: { statut: "erreur", message: premier?.message ?? "Formulaire invalide." } };
}
