import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Nouveau projet" };

export default async function Page() {
  await exigerPermission("projet.creer");
  return (
    <>
      <PageHeader titre="Nouveau projet" description="Créez un projet à partir d'un modèle standardisé." />
      <EnPreparation etape={4} contenu={["Assistant pas à pas : modèle, programme, informations d'initialisation", "Création limitée à votre cellule (porteur) ou à vos programmes (directeur)"]} />
    </>
  );
}
