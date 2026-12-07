import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { obtenirDonneesDepartement } from "@/server/services/departement";
import { PageHeader } from "@/components/page-header";
import { TimelineDepartement } from "@/components/macro/timeline-departement";

export const metadata: Metadata = { title: "Timeline département" };

export default async function PageRoadmap() {
  const session = await exigerPermission("roadmap.lire");
  const donnees = await obtenirDonneesDepartement(session);
  return (
    <>
      <PageHeader
        titre="Timeline"
        description="Visualisez et ajustez le calendrier des tâches, jalons et programmes (zoom, replis, glisser-déposer et réorganisation)."
      />
      <TimelineDepartement donnees={donnees} />
    </>
  );
}
