import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";

export const metadata: Metadata = { title: "Roadmap" };

export default async function Page() {
  await exigerPermission("roadmap.lire");
  return (
    <>
      <PageHeader titre="Roadmap" description="Calendrier consolidé des projets et jalons." />
      <EnPreparation etape={5} contenu={["Frise des projets par programme", "Jalons clés"]} />
    </>
  );
}
