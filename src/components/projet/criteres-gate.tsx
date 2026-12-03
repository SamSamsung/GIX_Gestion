import Link from "next/link";
import { CheckCircle2, CircleDashed } from "lucide-react";
import type { Critere } from "@/domain";
import { cn } from "@/lib/utils";

const CATEGORIES: { cle: Critere["categorie"]; titre: string }[] = [
  { cle: "fiche", titre: "Fiche projet" },
  { cle: "checklist", titre: "Checklist" },
  { cle: "livrable", titre: "Livrables" },
  { cle: "structure", titre: "Planning, équipe, budget, risques" },
];

/** Liste des critères d'un gate, groupés, avec lien vers l'onglet où agir. */
export function CriteresGate({ criteres, base }: { criteres: Critere[]; base?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {CATEGORIES.map(({ cle, titre }) => {
        const cs = criteres.filter((c) => c.categorie === cle);
        if (cs.length === 0) return null;
        return (
          <div key={cle}>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titre}</p>
            <ul className="flex flex-col gap-1">
              {cs.map((c) => (
                <li key={c.id} className="flex items-start gap-2 text-sm">
                  {c.satisfait ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                  ) : (
                    <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                  )}
                  <span className={cn(c.satisfait && "text-muted-foreground")}>
                    <span className="sr-only">{c.satisfait ? "Satisfait : " : "Manquant : "}</span>
                    {!c.satisfait && base && c.onglet !== "/gouvernance" ? (
                      <Link href={`${base}${c.onglet}`} className="underline-offset-2 hover:underline">{c.libelle}</Link>
                    ) : (
                      c.libelle
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
