"use client";

import { soumettreSans } from "@/lib/soumission";
import { useActionState, useState } from "react";
import { LIBELLE_STATUT_TACHE, type StatutTache } from "@/domain";
import { ETAT_INITIAL } from "@/lib/etat-action";
import { actionMettreAJourTache } from "@/app/(app)/cellule/actions";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/input";
import { RetourAction } from "@/components/retour-action";

export function FormulaireAvancement({
  tacheId,
  statut,
  avancement,
  transitions,
}: {
  tacheId: string;
  statut: StatutTache;
  avancement: number;
  transitions: StatutTache[];
}) {
  const [etat, action, enCours] = useActionState(actionMettreAJourTache, ETAT_INITIAL);
  const [valeur, setValeur] = useState(avancement);
  const [statutChoisi, setStatutChoisi] = useState(statut);
  const termine = statutChoisi === "TERMINEE";
  const bloquee = statut === "BLOQUEE";

  return (
    <form onSubmit={soumettreSans(action)} className="flex flex-col gap-5">
      <input type="hidden" name="tacheId" value={tacheId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="avancement">Avancement</Label>
        <div className="flex items-center gap-4">
          <input
            id="avancement"
            name="avancement"
            type="range"
            min={0}
            max={100}
            step={5}
            value={termine ? 100 : valeur}
            disabled={termine}
            onChange={(e) => setValeur(Number(e.target.value))}
            className="h-2 flex-1 cursor-pointer accent-primary"
            aria-valuetext={`${termine ? 100 : valeur} %`}
          />
          <output htmlFor="avancement" className="w-14 text-right text-lg font-semibold tabular-nums">
            {termine ? 100 : valeur} %
          </output>
        </div>
        {termine && <input type="hidden" name="avancement" value={100} />}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="statut">Statut</Label>
        <Select
          id="statut"
          name="statut"
          value={statutChoisi}
          disabled={bloquee}
          onChange={(e) => setStatutChoisi(e.target.value as StatutTache)}
          className="sm:max-w-xs"
        >
          {[statut, ...transitions].map((s) => (
            <option key={s} value={s}>
              {LIBELLE_STATUT_TACHE[s]}
              {s === statut ? " (actuel)" : ""}
            </option>
          ))}
        </Select>
        <p className="text-xs text-muted-foreground">
          {bloquee
            ? "La tâche reste bloquée tant que le porteur n'a pas résolu le blocage. Vous pouvez toutefois mettre à jour l'avancement."
            : "Passer « Terminée » fixe l'avancement à 100 %. Passez « En revue » si un contrôle est attendu."}
        </p>
      </div>
      <RetourAction etat={etat} />
      <div>
        <Button type="submit" disabled={enCours}>
          {enCours ? "Enregistrement…" : "Enregistrer la mise à jour"}
        </Button>
      </div>
    </form>
  );
}
