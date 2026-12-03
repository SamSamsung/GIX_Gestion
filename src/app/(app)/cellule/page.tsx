import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Mes tâches" };

export default async function Page() {
  await exigerPermission("tache.lire");
  return (
    <>
      <PageHeader titre="Mes tâches" description="Vos tâches sur les projets auxquels vous êtes affecté." />
      <EnPreparation etape={3} contenu={["Liste et kanban de vos tâches", "Mise à jour de l'avancement (%)", "Signalement d'un blocage"]} />
    </>
  );
}
