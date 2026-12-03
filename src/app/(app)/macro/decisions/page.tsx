import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Décisions" };

export default async function Page() {
  await exigerPermission("gate.valider");
  return (
    <>
      <PageHeader titre="Décisions" description="Demandes en attente de votre décision." />
      <EnPreparation etape={5} contenu={["Passages de phase à valider", "Demandes de changement à approuver", "Arbitrages"]} />
    </>
  );
}
