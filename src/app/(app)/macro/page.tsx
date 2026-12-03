import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function Page() {
  await exigerPermission("tableauBord.lire");
  return (
    <>
      <PageHeader titre="Tableau de bord" description="Vue consolidée de vos programmes." />
      <EnPreparation etape={5} contenu={["Météo de tous les projets (vert / orange / rouge)", "KPI délai, coût, risques", "Projets dont la météo est en retard"]} />
    </>
  );
}
