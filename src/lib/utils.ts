import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initiales(prenom: string, nom: string): string {
  return `${prenom.charAt(0)}${nom.charAt(0)}`.toUpperCase();
}

/** Fuseau d'affichage des dates et heures (hypothèse : entreprise en France métropolitaine). */
export const FUSEAU_HORAIRE = "Europe/Paris";

export function formaterDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: FUSEAU_HORAIRE }).format(new Date(iso));
}

export function formaterMontant(centimes: number | null | undefined): string {
  if (centimes === null || centimes === undefined) return "—";
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(centimes / 100);
}
