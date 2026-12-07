import type { Metadata } from "next";
import { Suspense } from "react";
import { exigerPermission } from "@/server/access/session";
import { listerMesTaches, type TacheVue } from "@/server/services/taches";
import { PageHeader } from "@/components/page-header";
import { BarreVue } from "@/components/cellule/barre-vue";
import { Kanban } from "@/components/cellule/kanban";
import { ListeTaches } from "@/components/cellule/liste-taches";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes tâches" };

function Indicateurs({ taches }: { taches: TacheVue[] }) {
  const ouvertes = taches.filter((t) => t.statut !== "TERMINEE");
  const items = [
    { libelle: "À traiter", valeur: ouvertes.length, alerte: false },
    { libelle: "En retard", valeur: ouvertes.filter((t) => t.enRetard).length, alerte: true },
    { libelle: "Bloquées", valeur: taches.filter((t) => t.statut === "BLOQUEE").length, alerte: true },
    { libelle: "En revue", valeur: taches.filter((t) => t.statut === "EN_REVUE").length, alerte: false },
  ];
  return (
    <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((i) => (
        <Card key={i.libelle} className="py-4">
          <CardContent>
            <dt className="text-xs font-medium text-muted-foreground">{i.libelle}</dt>
            <dd className={cn("mt-1 text-2xl font-semibold tabular-nums", i.alerte && i.valeur > 0 && "text-red-700")}>
              {i.valeur}
            </dd>
          </CardContent>
        </Card>
      ))}
    </dl>
  );
}

export default async function PageMesTaches({
  searchParams,
}: {
  searchParams: Promise<{ vue?: string; projet?: string; portee?: string }>;
}) {
  const session = await exigerPermission("tache.lire");
  const { vue, projet, portee } = await searchParams;
  const porteeActive = portee === "cellule" ? "cellule" : "moi";
  const { taches, projets, peutVoirCellule } = await listerMesTaches(session, {
    projetId: projet || undefined,
    portee: porteeActive,
  });

  return (
    <>
      <PageHeader
        titre={porteeActive === "cellule" && peutVoirCellule ? "Tâches de la cellule" : "Mes tâches"}
        description={
          porteeActive === "cellule" && peutVoirCellule
            ? "Toutes les tâches des projets de votre cellule. Cliquez sur une tâche pour la mettre à jour."
            : "Les tâches qui vous sont assignées. Cliquez sur une tâche pour la mettre à jour."
        }
      />
      <Indicateurs taches={taches} />
      <Suspense>
        <BarreVue projets={projets} peutVoirCellule={peutVoirCellule} />
      </Suspense>
      {taches.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-center text-sm text-muted-foreground">
            Aucune tâche ne vous est assignée pour le moment.
          </CardContent>
        </Card>
      ) : vue === "kanban" ? (
        <Kanban taches={taches} />
      ) : (
        <ListeTaches taches={taches} />
      )}
    </>
  );
}
