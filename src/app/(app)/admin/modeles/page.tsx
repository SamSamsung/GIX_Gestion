import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Modèles de projet" };

export default async function Page() {
  await exigerPermission("modele.gerer");
  return (
    <>
      <PageHeader titre="Modèles de projet" description="Modèles standardisés utilisés à la création des projets." />
      <EnPreparation etape={6} contenu={["Lots et jalons par défaut", "Exigences de chaque gate : champs, checklist, livrables"]} />
    </>
  );
}
