import type { Metadata } from "next";
import { Suspense } from "react";
import { exigerPermission } from "@/server/access/session";
import { obtenirDonneesDepartement } from "@/server/services/departement";
import { PageHeader } from "@/components/page-header";
import { KanbanDepartement } from "@/components/macro/kanban-departement";

export const metadata: Metadata = { title: "Kanban département" };

export default async function PageKanbanDepartement() {
  const session = await exigerPermission("tache.mettreAJour");
  const donnees = await obtenirDonneesDepartement(session);
  return (
    <>
      <PageHeader
        titre="Kanban global"
        description="Glissez-déposez les tâches entre colonnes, créez de nouvelles tâches, ouvrez l'édition complète ou masquez des programmes et lots."
      />
      <Suspense>
        <KanbanDepartement donnees={donnees} />
      </Suspense>
    </>
  );
}
