import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { obtenirDonneesDepartement } from "@/server/services/departement";
import { PageHeader } from "@/components/page-header";
import { TempsBudgetDepartement } from "@/components/macro/temps-budget-departement";

export const metadata: Metadata = { title: "Temps & Budget" };

export default async function PageTempsBudget() {
  const session = await exigerPermission("programme.gerer");
  const donnees = await obtenirDonneesDepartement(session);
  return (
    <>
      <PageHeader
        titre="Temps & Budget"
        description="Suivez les heures passées par projet, le budget alloué aux tâches et le taux de consommation (45 €/h)."
      />
      <TempsBudgetDepartement donnees={donnees} />
    </>
  );
}
