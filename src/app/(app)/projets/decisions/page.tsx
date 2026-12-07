import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { listerDecisionsEnAttente } from "@/server/services/projet/gouvernance";
import { PageHeader } from "@/components/page-header";
import { DemandesChangement, DemandesPassage } from "@/components/macro/decisions";

export const metadata: Metadata = { title: "Étapes à valider" };

export default async function PageDecisionsSuiveur() {
  const session = await exigerPermission("gate.valider");
  const attente = await listerDecisionsEnAttente(session);

  return (
    <>
      <PageHeader
        titre="Étapes & changements à valider"
        description="Validez ou refusez avec un motif les passages d'étapes et demandes de changement des projets dont vous êtes le suiveur."
      />
      <div className="flex flex-col gap-6">
        <DemandesPassage passages={attente.passages} moi={session.utilisateur.id} />
        <DemandesChangement changements={attente.changements} moi={session.utilisateur.id} />
      </div>
    </>
  );
}
