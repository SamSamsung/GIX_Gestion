import { redirect } from "next/navigation";
import { ACCUEIL_PAR_ROLE } from "@/config/navigation";
import { getSession } from "@/server/access/session";

export default async function Accueil() {
  const session = await getSession();
  redirect(session ? ACCUEIL_PAR_ROLE[session.utilisateur.role] : "/connexion");
}
