"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LIBELLE_STATUT_TACHE, StatutTache } from "@/domain";
import { actionDepModifierTache } from "@/app/(app)/macro/departement-actions";
import type { LotDep, ProjetDep, TacheDep } from "@/server/services/departement";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";

export function ModaleEditionTache({
  tache,
  projet,
  lots,
  onFermer,
  onSucces,
}: {
  tache: TacheDep;
  projet: ProjetDep | undefined;
  lots: LotDep[];
  onFermer: () => void;
  onSucces?: (msg: string) => void;
}) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [titre, setTitre] = useState(tache.titre);
  const [dateDebut, setDateDebut] = useState(tache.dateDebut ?? "");
  const [dateEcheance, setDateEcheance] = useState(tache.dateEcheance ?? "");
  const [estimate, setEstimate] = useState(String(tache.chargeEstimeeHeures ?? 0));
  const [budget, setBudget] = useState(tache.budgetAlloueEuros ? String(tache.budgetAlloueEuros) : "");
  const [url, setUrl] = useState(tache.url ?? "");
  const [couleur, setCouleur] = useState(tache.couleur || projet?.couleur || "#4f6df5");
  const [lotId, setLotId] = useState(tache.lotId ?? "");
  const [estJalon, setEstJalon] = useState(tache.estJalon);
  const [statut, setStatut] = useState<StatutTache>(tache.statut);

  const lotsProjet = lots.filter((l) => l.projetId === tache.projetId);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    startTransition(async () => {
      const res = await actionDepModifierTache(tache.id, {
        titre,
        dateDebut: dateDebut || null,
        dateEcheance: dateEcheance || null,
        chargeEstimeeHeures: estimate === "" ? null : Number(estimate),
        budgetAlloueEuros: budget === "" ? null : Number(budget),
        url: url.trim() || null,
        couleur: couleur || null,
        lotId: lotId || null,
        estJalon,
        statut,
      });
      if (res.statut === "erreur") {
        setErreur(res.message);
        return;
      }
      onSucces?.(res.message ?? "Tâche modifiée.");
      router.refresh();
      onFermer();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFermer();
      }}
    >
      <div className="max-h-[95vh] w-full max-w-md overflow-y-auto rounded-xl border bg-card p-5 shadow-lg">
        <h3 className="mb-4 text-base font-semibold">Modifier la tâche</h3>
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="ed-titre">Titre</Label>
            <Input id="ed-titre" value={titre} onChange={(e) => setTitre(e.target.value)} required maxLength={160} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="ed-deb">Début</Label>
              <Input id="ed-deb" type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="ed-fin">Fin (échéance)</Label>
              <Input id="ed-fin" type="date" value={dateEcheance} onChange={(e) => setDateEcheance(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="ed-est">Estimation (heures)</Label>
              <Input id="ed-est" type="number" min={0} step={0.5} value={estimate} onChange={(e) => setEstimate(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="ed-bud">Budget alloué (€)</Label>
              <Input
                id="ed-bud"
                type="number"
                min={0}
                step={1}
                placeholder="Concourt au budget du projet"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="ed-url">Lien vers la bibliothèque externe (https://…)</Label>
            <Input id="ed-url" type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <div className="grid grid-cols-[auto_1fr] items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="ed-col">Couleur</Label>
              <input
                id="ed-col"
                type="color"
                value={couleur}
                onChange={(e) => setCouleur(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded-md border bg-card p-1"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="ed-lot">Lot de tâches</Label>
              <Select id="ed-lot" value={lotId} onChange={(e) => setLotId(e.target.value)}>
                <option value="">— sans lot —</option>
                {lotsProjet.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nom}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={estJalon} onChange={(e) => setEstJalon(e.target.checked)} className="size-4 accent-primary" />
            <span>◆ Jalon / condition décisive (date sans durée)</span>
          </label>
          <div className="flex flex-col gap-1">
            <Label htmlFor="ed-st">Statut</Label>
            <Select id="ed-st" value={statut} onChange={(e) => setStatut(e.target.value as StatutTache)}>
              {(Object.keys(LIBELLE_STATUT_TACHE) as StatutTache[]).map((k) => (
                <option key={k} value={k}>
                  {LIBELLE_STATUT_TACHE[k]}
                </option>
              ))}
            </Select>
          </div>
          {erreur && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
              {erreur}
            </p>
          )}
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onFermer}>
              Annuler
            </Button>
            <Button type="submit" disabled={enCours}>
              {enCours ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
