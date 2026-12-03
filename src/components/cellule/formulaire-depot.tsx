"use client";

import { soumettreSans } from "@/lib/soumission";
import { useActionState, useState } from "react";
import Link from "next/link";
import { ETAT_INITIAL } from "@/lib/etat-action";
import { actionDeposerLivrable } from "@/app/(app)/cellule/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { RetourAction } from "@/components/retour-action";

export function FormulaireDepot({ livrableId, tailleMaxOctets }: { livrableId: string; tailleMaxOctets: number }) {
  const [etat, action, enCours] = useActionState(actionDeposerLivrable, ETAT_INITIAL);
  const [erreurFichier, setErreurFichier] = useState<string | null>(null);
  const [fichierOk, setFichierOk] = useState(false);
  const maxMo = tailleMaxOctets / 1024 / 1024;

  return (
    <form onSubmit={soumettreSans(action)} className="flex flex-col gap-5">
      <input type="hidden" name="livrableId" value={livrableId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="fichier">Fichier</Label>
        <Input
          id="fichier"
          name="fichier"
          type="file"
          required
          aria-describedby="aide-fichier"
          aria-invalid={!!erreurFichier}
          onChange={(e) => {
            const f = e.target.files?.[0];
            const tropGros = !!f && f.size > tailleMaxOctets;
            setErreurFichier(tropGros ? `Ce fichier dépasse ${maxMo} Mo.` : f && f.size === 0 ? "Ce fichier est vide." : null);
            setFichierOk(!!f && !tropGros && f.size > 0);
          }}
        />
        <p id="aide-fichier" className={erreurFichier ? "text-xs text-red-700" : "text-xs text-muted-foreground"}>
          {erreurFichier ?? `Taille maximale : ${maxMo} Mo. Le dépôt crée une nouvelle version, les précédentes sont conservées.`}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="commentaire">
          Commentaire <span className="font-normal text-muted-foreground">(facultatif)</span>
        </Label>
        <Textarea id="commentaire" name="commentaire" maxLength={1000} placeholder="Ce qui a changé depuis la version précédente…" />
      </div>
      <RetourAction etat={etat} />
      <div className="flex gap-2">
        <Button type="submit" disabled={enCours || !fichierOk}>
          {enCours ? "Dépôt en cours…" : "Déposer le livrable"}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/cellule/livrables">Annuler</Link>
        </Button>
      </div>
    </form>
  );
}
