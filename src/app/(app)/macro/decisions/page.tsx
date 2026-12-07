import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { listerArbitrages, optionsArbitrage } from "@/server/services/macro";
import { PageHeader } from "@/components/page-header";
import { FormulairesArbitrage, HistoriqueArbitrages } from "@/components/macro/arbitrages";

export const metadata: Metadata = { title: "Arbitrages" };

export default async function PageArbitrages() {
  const session = await exigerPermission("arbitrage.decider");
  const [arbitrages, options] = await Promise.all([listerArbitrages(session), optionsArbitrage(session)]);
  return (
    <>
      <PageHeader
        titre="Arbitrages de département"
        description="Décisions de priorisation, suspension ou réactivation de projets sur l'ensemble des programmes."
      />
      <section className="flex flex-col gap-4" aria-labelledby="t-arbitrages">
        <h2 id="t-arbitrages" className="text-lg font-semibold">Arbitrages</h2>
        {options.length > 0 && <FormulairesArbitrage options={options} />}
        <HistoriqueArbitrages arbitrages={arbitrages} />
      </section>
    </>
  );
}
