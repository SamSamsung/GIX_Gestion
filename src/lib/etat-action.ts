/** Côté client : forme de l'état des Server Actions (miroir de executer-action.ts). */
export type EtatAction = { statut: "inactif" | "succes" | "erreur"; message: string | null };
export const ETAT_INITIAL: EtatAction = { statut: "inactif", message: null };
