import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirParcoursProjet, type ParcoursProjetVue } from "@/server/services/parcours";
import { EditeurParcours } from "@/components/parcours/editeur-parcours";

export const metadata: Metadata = { title: "Parcours & Frise chronologique" };

export default async function PageProjetParcours({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("projet.lire");
  const { id } = await params;
  let vue: ParcoursProjetVue;
  try {
    vue = await obtenirParcoursProjet(session, id);
  } catch (err) {
    if (err instanceof AccesRefuseError) redirect("/acces-refuse");
    throw err;
  }

  return <EditeurParcours vue={vue} />;
}
