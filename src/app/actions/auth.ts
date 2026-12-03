"use server";

import { redirect } from "next/navigation";
import { getAuthProvider } from "@/server/auth";
import { AuthentificationError } from "@/server/auth/auth-provider";
import { ACCUEIL_PAR_ROLE } from "@/config/navigation";

export type EtatConnexion = { erreur: string | null };

export async function seConnecter(_etat: EtatConnexion, formData: FormData): Promise<EtatConnexion> {
  const utilisateurId = formData.get("utilisateurId");
  if (typeof utilisateurId !== "string" || !utilisateurId) {
    return { erreur: "Choisissez un compte pour continuer." };
  }
  let destination: string;
  try {
    const utilisateur = await getAuthProvider().login({ type: "selection", utilisateurId });
    destination = ACCUEIL_PAR_ROLE[utilisateur.role];
  } catch (e) {
    if (e instanceof AuthentificationError) return { erreur: e.message };
    throw e;
  }
  redirect(destination);
}

export async function seDeconnecter(): Promise<void> {
  await getAuthProvider().logout();
  redirect("/connexion");
}
