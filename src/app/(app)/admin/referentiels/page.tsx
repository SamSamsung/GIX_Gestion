import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Référentiels" };

export default async function Page() {
  await exigerPermission("referentiel.gerer");
  return (
    <>
      <PageHeader titre="Référentiels" description="Cellules, types de livrables, catégories budgétaires." />
      <EnPreparation etape={7} contenu={["Création et désactivation des valeurs de référentiel"]} />
    </>
  );
}
