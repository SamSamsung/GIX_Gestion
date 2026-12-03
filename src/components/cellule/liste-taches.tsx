import Link from "next/link";
import { OctagonAlert } from "lucide-react";
import type { TacheVue } from "@/server/services/taches";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatutTacheBadge } from "./statut-tache-badge";
import { Echeance } from "./echeance";

export function ListeTaches({ taches }: { taches: TacheVue[] }) {
  return (
    <Card className="gap-0 py-0">
      <ul className="divide-y">
        {taches.map((t) => (
          <li key={t.id}>
            <Link
              href={`/cellule/taches/${t.id}`}
              className="grid gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none sm:grid-cols-[1fr_9rem_10rem] sm:items-center"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{t.titre}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {t.projet.nom} · {t.lot.nom}
                </p>
                {t.blocageOuvert && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-red-700">
                    <OctagonAlert className="size-3.5" aria-hidden /> Blocage en attente de résolution
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Progress valeur={t.avancement} className="w-full" libelle={`Avancement de ${t.titre}`} />
                <span className="w-10 shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">{t.avancement} %</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:gap-1">
                <StatutTacheBadge statut={t.statut} />
                <Echeance date={t.dateEcheance} enRetard={t.enRetard} className="text-xs" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
