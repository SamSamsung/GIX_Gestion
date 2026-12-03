"use client";

import { soumettreSans } from "@/lib/soumission";
import { useActionState, useMemo, useState } from "react";
import { ETAT_INITIAL } from "@/lib/etat-action";
import { libelleJour } from "@/lib/dates";
import type { FeuilleDeTemps } from "@/server/services/temps";
import { actionEnregistrerTemps } from "@/app/(app)/cellule/actions";
import { Button } from "@/components/ui/button";
import { RetourAction } from "@/components/retour-action";
import { cn } from "@/lib/utils";

const fmt = (n: number) => (n === 0 ? "—" : `${n.toLocaleString("fr-FR")} h`);
const cle = (tacheId: string, date: string) => `h|${tacheId}|${date}`;

export function FeuilleTemps({ feuille }: { feuille: FeuilleDeTemps }) {
  const [etat, action, enCours] = useActionState(actionEnregistrerTemps, ETAT_INITIAL);
  const initial = useMemo(() => {
    const v: Record<string, string> = {};
    for (const l of feuille.lignes) for (const d of feuille.jours) v[cle(l.tacheId, d)] = l.heures[d] ? String(l.heures[d]) : "";
    return v;
  }, [feuille]);
  const [valeurs, setValeurs] = useState(initial);
  const num = (s: string | undefined) => {
    const n = Number((s ?? "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };
  const modifiables = new Set(feuille.joursModifiables);
  const totalJour = (d: string) => feuille.lignes.reduce((s, l) => s + num(valeurs[cle(l.tacheId, d)]), 0);
  const totalLigne = (t: string) => feuille.jours.reduce((s, d) => s + num(valeurs[cle(t, d)]), 0);
  const total = feuille.jours.reduce((s, d) => s + totalJour(d), 0);
  const modifie = Object.keys(valeurs).some((k) => num(valeurs[k]) !== num(initial[k]));

  if (feuille.lignes.length === 0) {
    return <p className="p-6 text-center text-sm text-muted-foreground">Aucune tâche en cours sur laquelle saisir du temps.</p>;
  }

  return (
    <form onSubmit={soumettreSans(action)} className="flex flex-col gap-4">
      <input type="hidden" name="semaine" value={feuille.semaine} />
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[46rem] text-sm">
          <caption className="sr-only">Temps passé par tâche et par jour, en heures</caption>
          <thead>
            <tr className="border-b text-xs text-muted-foreground">
              <th scope="col" className="px-3 py-2 text-left font-medium">Tâche</th>
              {feuille.jours.map((d, i) => (
                <th key={d} scope="col" className={cn("w-20 px-1 py-2 text-center font-medium capitalize", i >= 5 && "bg-muted/50")}>
                  {libelleJour(d)}
                </th>
              ))}
              <th scope="col" className="w-20 px-3 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {feuille.lignes.map((l) => (
              <tr key={l.tacheId}>
                <th scope="row" className="max-w-0 px-3 py-2 text-left font-normal">
                  <p className="truncate font-medium">{l.titre}</p>
                  <p className="truncate text-xs text-muted-foreground">{l.projet}{!l.modifiable && " · lecture seule"}</p>
                </th>
                {feuille.jours.map((d, i) => {
                  const k = cle(l.tacheId, d);
                  const actif = l.modifiable && modifiables.has(d);
                  return (
                    <td key={d} className={cn("px-1 py-1.5 text-center", i >= 5 && "bg-muted/50")}>
                      <input
                        name={k}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={24}
                        step={0.25}
                        disabled={!actif}
                        value={valeurs[k] ?? ""}
                        onChange={(e) => setValeurs((v) => ({ ...v, [k]: e.target.value }))}
                        aria-label={`${l.titre}, ${libelleJour(d)}, heures`}
                        className="h-8 w-16 rounded-md border border-input bg-card px-1.5 text-center tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:border-transparent disabled:bg-transparent disabled:text-muted-foreground"
                      />
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right tabular-nums">{fmt(totalLigne(l.tacheId))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t bg-muted/30 font-medium">
              <th scope="row" className="px-3 py-2 text-left">Total</th>
              {feuille.jours.map((d, i) => {
                const t = totalJour(d);
                return (
                  <td key={d} className={cn("px-1 py-2 text-center tabular-nums", i >= 5 && "bg-muted/50", t > 10 && "text-amber-700")}>
                    {fmt(t)}
                  </td>
                );
              })}
              <td className="px-3 py-2 text-right tabular-nums">{fmt(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <RetourAction etat={etat} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enCours || !modifie}>
          {enCours ? "Enregistrement…" : "Enregistrer la semaine"}
        </Button>
        <p className="text-xs text-muted-foreground">
          {modifie ? "Modifications non enregistrées." : "Saisie par quart d'heure (0,25). Les jours grisés ne sont pas modifiables."}
        </p>
      </div>
    </form>
  );
}
