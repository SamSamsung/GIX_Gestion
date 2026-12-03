import type { Metadata } from "next";
import { aLaPermission } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerArbitrages, optionsArbitrage } from "@/server/services/macro";
import { listerDecisionsEnAttente } from "@/server/services/projet/gouvernance";
import { PageHeader } from "@/components/page-header";
import { FormulairesArbitrage, HistoriqueArbitrages } from "@/components/macro/arbitrages";
import { DemandesChangement, DemandesPassage } from "@/components/macro/decisions";

export const metadata: Metadata = { title: "Décisions" };

export default async function PageDecisions() {
  const session = await exigerPermission("arbitrage.lire");
  const decideur = aLaPermission(session.utilisateur.role, "gate.valider");
  const [arbitrages, options, attente] = await Promise.all([
    listerArbitrages(session),
    optionsArbitrage(session),
    decideur ? listerDecisionsEnAttente(session) : Promise.resolve(null),
  ]);
  return (
    <>
      <PageHeader titre="Décisions" description="Passages de phase, demandes de changement et arbitrages de vos programmes." />
      <div className="flex flex-col gap-8">
        {attente && (
          <section className="flex flex-col gap-4" aria-labelledby="t-attente">
            <h2 id="t-attente" className="text-lg font-semibold">En attente de votre décision</h2>
            <DemandesPassage passages={attente.passages} moi={session.utilisateur.id} />
            <DemandesChangement changements={attente.changements} moi={session.utilisateur.id} />
          </section>
        )}
        <section className="flex flex-col gap-4" aria-labelledby="t-arbitrages">
          <h2 id="t-arbitrages" className="text-lg font-semibold">Arbitrages</h2>
          {options.length > 0 && <FormulairesArbitrage options={options} />}
          <HistoriqueArbitrages arbitrages={arbitrages} />
        </section>
      </div>
    </>
  );
}
