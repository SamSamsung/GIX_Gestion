import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SEMAINES_SAISIE_MODIFIABLES } from "@/domain";
import { aujourdhuiISO, decalerSemaine, estSemaineValide, libelleSemaine, semaineISO } from "@/lib/dates";
import { exigerPermission } from "@/server/access/session";
import { obtenirFeuilleDeTemps } from "@/server/services/temps";
import { PageHeader } from "@/components/page-header";
import { FeuilleTemps } from "@/components/cellule/feuille-temps";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Temps passé" };

export default async function PageTemps({ searchParams }: { searchParams: Promise<{ semaine?: string }> }) {
  const session = await exigerPermission("temps.saisir");
  const courante = semaineISO(aujourdhuiISO());
  const demandee = (await searchParams).semaine;
  const semaine = estSemaineValide(demandee) && demandee <= courante ? demandee : courante;
  const feuille = await obtenirFeuilleDeTemps(session, semaine);
  const precedente = decalerSemaine(semaine, -1);
  const suivante = decalerSemaine(semaine, 1);

  return (
    <>
      <PageHeader
        titre="Temps passé"
        description={`Saisissez vos heures par tâche. Modifiable sur la semaine en cours et les ${SEMAINES_SAISIE_MODIFIABLES} précédentes.`}
      />
      <nav aria-label="Choix de la semaine" className="mb-4 flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon" aria-label="Semaine précédente">
          <Link href={`/cellule/temps?semaine=${precedente}`}>
            <ChevronLeft />
          </Link>
        </Button>
        <p className="min-w-56 text-center text-sm font-medium" aria-live="polite">
          {libelleSemaine(semaine)}
        </p>
        {semaine < courante ? (
          <Button asChild variant="outline" size="icon" aria-label="Semaine suivante">
            <Link href={`/cellule/temps?semaine=${suivante}`}>
              <ChevronRight />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="icon" disabled aria-label="Semaine suivante (indisponible)">
            <ChevronRight />
          </Button>
        )}
        {semaine !== courante && (
          <Button asChild variant="ghost" size="sm">
            <Link href="/cellule/temps">Cette semaine</Link>
          </Button>
        )}
      </nav>
      <FeuilleTemps key={semaine} feuille={feuille} />
    </>
  );
}
