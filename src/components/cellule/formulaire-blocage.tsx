"use client";

import { soumettreSans } from "@/lib/soumission";
import { useActionState, useState } from "react";
import Link from "next/link";
import { ETAT_INITIAL } from "@/lib/etat-action";
import { actionSignalerBlocage } from "@/app/(app)/cellule/actions";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { RetourAction } from "@/components/retour-action";

export function FormulaireBlocage({ tacheId, longueurMin }: { tacheId: string; longueurMin: number }) {
  const [etat, action, enCours] = useActionState(actionSignalerBlocage, ETAT_INITIAL);
  const [texte, setTexte] = useState("");
  const manque = Math.max(0, longueurMin - texte.trim().length);

  return (
    <form onSubmit={soumettreSans(action)} className="flex flex-col gap-4">
      <input type="hidden" name="tacheId" value={tacheId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="description">Qu&apos;est-ce qui vous bloque ?</Label>
        <Textarea
          id="description"
          name="description"
          required
          minLength={longueurMin}
          maxLength={2000}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Ex. : les accès à l'environnement de test ne sont pas ouverts ; demande faite le 12/11 auprès de l'équipe réseau, sans réponse."
          aria-describedby="aide-blocage"
        />
        <p id="aide-blocage" className="text-xs text-muted-foreground">
          Précisez ce qui bloque, depuis quand, et ce dont vous avez besoin pour avancer.
          {manque > 0 && ` Encore ${manque} caractère${manque > 1 ? "s" : ""} au minimum.`}
        </p>
      </div>
      <RetourAction etat={etat} />
      <div className="flex gap-2">
        <Button type="submit" variant="destructive" disabled={enCours || manque > 0}>
          {enCours ? "Envoi…" : "Signaler le blocage"}
        </Button>
        <Button asChild variant="ghost">
          <Link href={`/cellule/taches/${tacheId}`}>Annuler</Link>
        </Button>
      </div>
    </form>
  );
}
