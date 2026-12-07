import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { obtenirDonneesDepartement } from "@/server/services/departement";
import { PageHeader } from "@/components/page-header";
import { GestionPortefeuille } from "@/components/macro/gestion-portefeuille";

export const metadata: Metadata = { title: "Programmes & Projets" };

export default async function PagePortefeuille() {
  const session = await exigerPermission("programme.gerer");
  const donnees = await obtenirDonneesDepartement(session);
  return (
    <>
      <PageHeader
        titre="Programmes, lots & projets"
        description="Organisez vos programmes, réaffectez les lots entre projets, ajustez couleurs, liens externes, dates et budgets."
      />
      <GestionPortefeuille donnees={donnees} />
    </>
  );
}
