import { LIBELLE_NIVEAU, niveauCriticite, type Niveau } from "@/domain";
import { cn } from "@/lib/utils";

const NIVEAUX: Niveau[] = [1, 2, 3, 4];

/** Matrice probabilité × impact : nombre de risques ouverts par case. */
export function MatriceRisques({ risques }: { risques: { probabilite: Niveau; impact: Niveau }[] }) {
  return (
    <table className="w-full max-w-md border-separate border-spacing-1 text-xs">
      <caption className="mb-1 text-left text-xs text-muted-foreground">Risques ouverts : probabilité (lignes) × impact (colonnes)</caption>
      <thead>
        <tr>
          <th scope="col" className="sr-only">Probabilité</th>
          {NIVEAUX.map((i) => <th key={i} scope="col" className="font-medium text-muted-foreground">{LIBELLE_NIVEAU[i]}</th>)}
        </tr>
      </thead>
      <tbody>
        {[...NIVEAUX].reverse().map((p) => (
          <tr key={p}>
            <th scope="row" className="pr-1 text-right font-medium whitespace-nowrap text-muted-foreground">{LIBELLE_NIVEAU[p]}</th>
            {NIVEAUX.map((i) => {
              const n = risques.filter((r) => r.probabilite === p && r.impact === i).length;
              const c = niveauCriticite(p * i);
              return (
                <td
                  key={i}
                  className={cn(
                    "h-10 rounded text-center text-sm font-semibold tabular-nums",
                    c === "elevee" ? "bg-red-100 text-red-900" : c === "moyenne" ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-900",
                  )}
                  aria-label={`Probabilité ${LIBELLE_NIVEAU[p]}, impact ${LIBELLE_NIVEAU[i]} : ${n} risque(s)`}
                >
                  {n || ""}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
