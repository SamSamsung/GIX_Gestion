import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Journal d'audit" };

export default async function Page() {
  await exigerPermission("audit.lire");
  return (
    <>
      <PageHeader titre="Journal d'audit" description="Historique immuable des actions : qui, quoi, quand, avant / après." />
      <EnPreparation etape={6} contenu={["Consultation filtrée selon votre périmètre", "Vérification de l'intégrité du journal"]} />
    </>
  );
}
