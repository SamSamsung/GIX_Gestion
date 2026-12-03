import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Temps passé" };

export default async function Page() {
  await exigerPermission("temps.saisir");
  return (
    <>
      <PageHeader titre="Temps passé" description="Saisissez le temps passé sur vos tâches." />
      <EnPreparation etape={3} contenu={["Saisie hebdomadaire du temps par tâche", "Historique de vos saisies"]} />
    </>
  );
}
