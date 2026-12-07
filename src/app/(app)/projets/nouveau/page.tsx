import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { optionsCreation } from "@/server/services/projet/creation";
import { PageHeader } from "@/components/page-header";
import { AssistantCreation } from "@/components/projet/assistant-creation";
import { actionCreerProjet } from "../actions";

export const metadata: Metadata = { title: "Nouveau projet" };

export default async function Page() {
  const session = await exigerPermission("projet.creer");
  const options = await optionsCreation(session);
  return (
    <>
      <PageHeader
        titre="Nouveau projet"
        description="Créez un projet à partir d'un modèle standardisé : vous en devenez le porteur de projet pour sa STB (sauf si vous désignez un opérateur demandeur)."
      />
      <AssistantCreation options={options} action={actionCreerProjet} />
    </>
  );
}
