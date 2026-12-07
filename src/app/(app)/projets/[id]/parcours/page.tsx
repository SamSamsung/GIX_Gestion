import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirParcoursProjet, type ParcoursProjetVue } from "@/server/services/parcours";
import { EditeurParcours } from "@/components/parcours/editeur-parcours";
import { FriseParallele } from "@/components/parcours/frise-parallele";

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

  return (
    <div className="flex flex-col gap-6">
      <FriseParallele
        projetId={id}
        parcours={{
          stbSoumis: vue.parcours.stb.soumis,
          cdcStatut: vue.parcours.cdc.statut,
          statutAdmin: vue.parcours.statutAdmin,
          statutEssais: vue.parcours.statutEssais,
          acteEngagementSigne: vue.pointNonRetour,
          campagneSubjectiveOuverte: vue.parcours.programmeEssai.campagneSubjectiveStatut === "OUVERTE",
        }}
      />
      <EditeurParcours vue={vue} />
    </div>
  );
}
