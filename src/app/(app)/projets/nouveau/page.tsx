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
      <PageHeader titre="Nouveau projet" description="Tout projet est créé à partir d'un modèle standardisé et démarre en Initialisation." />
      <AssistantCreation options={options} action={actionCreerProjet} />
    </>
  );
}
