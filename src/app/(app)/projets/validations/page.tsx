import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "À valider" };

export default async function Page() {
  await exigerPermission("livrable.valider");
  return (
    <>
      <PageHeader titre="À valider" description="Livrables déposés en attente de votre validation." />
      <EnPreparation etape={4} contenu={["Livrables à valider ou rejeter (avec motif)"]} />
    </>
  );
}
