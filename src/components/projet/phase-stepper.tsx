import { Check } from "lucide-react";
import { LIBELLE_PHASE, ORDRE_PHASES, type Phase } from "@/domain";
import { cn } from "@/lib/utils";

/** Cycle de vie : où en est le projet et quelle est la prochaine étape. */
export function PhaseStepper({ phase }: { phase: Phase }) {
  const courant = ORDRE_PHASES.indexOf(phase);
  return (
    <ol className="flex w-full flex-wrap items-center gap-y-2" aria-label="Cycle de vie du projet">
      {ORDRE_PHASES.map((p, i) => {
        const etat = i < courant ? "fait" : i === courant ? "courant" : "avenir";
        return (
          <li key={p} className="flex items-center" aria-current={etat === "courant" ? "step" : undefined}>
            <span
              className={cn(
                "flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium",
                etat === "fait" && "text-emerald-700",
                etat === "courant" && "bg-primary text-primary-foreground",
                etat === "avenir" && "text-muted-foreground",
              )}
            >
              {etat === "fait" ? <Check className="size-3.5" aria-hidden /> : <span aria-hidden>{i + 1}.</span>}
              {LIBELLE_PHASE[p]}
              <span className="sr-only">
                {etat === "fait" ? " (terminée)" : etat === "courant" ? " (phase actuelle)" : " (à venir)"}
              </span>
            </span>
            {i < ORDRE_PHASES.length - 1 && <span className="mx-1 h-px w-4 bg-border" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}
