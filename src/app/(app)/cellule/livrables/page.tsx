import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Mes livrables" };

export default async function Page() {
  await exigerPermission("livrable.deposer");
  return (
    <>
      <PageHeader titre="Mes livrables" description="Déposez les livrables attendus sur vos tâches." />
      <EnPreparation etape={3} contenu={["Livrables attendus et leur statut", "Dépôt d'une nouvelle version", "Motif en cas de rejet"]} />
    </>
  );
}
