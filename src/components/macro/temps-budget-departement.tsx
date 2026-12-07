"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { TAUX_HORAIRE_DEFAUT_EUROS } from "@/domain";
import { actionDepSaisirTemps, actionDepSupprimerTemps } from "@/app/(app)/macro/departement-actions";
import type { DonneesDepartement } from "@/server/services/departement";
import { FiltrePortefeuille, LienExterne } from "./filtre-portefeuille";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("fr-FR");

export function TempsBudgetDepartement({ donnees }: { donnees: DonneesDepartement }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [curProject, setCurProject] = useState("all");
  const [curLot, setCurLot] = useState("all");
  const [masques, setMasques] = useState<Set<string>>(() => new Set());
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);

  let tasks = curProject === "all" ? donnees.taches : donnees.taches.filter((t) => t.projetId === curProject);
  if (curLot !== "all") tasks = tasks.filter((t) => t.lotId === curLot);
  const taskIds = new Set(tasks.map((t) => t.id));
  const entries = donnees.saisiesTemps.filter((s) => taskIds.has(s.tacheId));
  const pList = curProject === "all" ? donnees.projets : donnees.projets.filter((p) => p.id === curProject);
  const projMap = new Map(donnees.projets.map((p) => [p.id, p]));

  const [tacheId, setTacheId] = useState(tasks[0]?.id ?? "");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [heures, setHeures] = useState("");
  const [note, setNote] = useState("");

  const totalH = entries.reduce((s, e) => s + e.heures, 0);
  const effectiveTacheId = tasks.some((t) => t.id === tacheId) ? tacheId : (tasks[0]?.id ?? "");

  const toggleMasque = (k: string) => {
    setMasques((prev) => {
      const n = new Set(prev);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <FiltrePortefeuille
        programmes={donnees.programmes}
        projets={donnees.projets}
        lots={donnees.lots}
        curProject={curProject}
        curLot={curLot}
        masques={masques}
        onSelectProject={setCurProject}
        onSelectLot={setCurLot}
        onToggleMasque={toggleMasque}
      />

      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          className={cn(
            "rounded-md border px-3 py-2 text-sm",
            notice.type === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900",
          )}
        >
          {notice.texte}
        </p>
      )}

      {/* Formulaire de saisie rapide */}
      {donnees.peutEditer && (
        <Card>
          <CardContent className="pt-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!effectiveTacheId) return;
                startTransition(async () => {
                  const res = await actionDepSaisirTemps({
                    tacheId: effectiveTacheId,
                    date,
                    heures: Number(heures),
                    commentaire: note,
                  });
                  if (res.statut === "succes") {
                    setHeures("");
                    setNote("");
                    setNotice({ type: "ok", texte: res.message ?? "Temps enregistré." });
                    router.refresh();
                  } else if (res.statut === "erreur") {
                    setNotice({ type: "err", texte: res.message ?? "Saisie impossible." });
                  }
                });
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <Select
                value={effectiveTacheId}
                onChange={(e) => setTacheId(e.target.value)}
                required
                className="min-w-52 flex-1"
              >
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.titre} — {projMap.get(t.projetId)?.nom}
                  </option>
                ))}
              </Select>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="w-36" />
              <Input
                type="number"
                min={0.25}
                step={0.25}
                max={24}
                placeholder="Heures"
                value={heures}
                onChange={(e) => setHeures(e.target.value)}
                required
                className="w-28"
              />
              <Input
                placeholder="Note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="min-w-36 flex-1"
              />
              <Button type="submit" disabled={enCours || tasks.length === 0}>
                <Plus className="size-4" aria-hidden /> Saisir
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* 2 cartes : Budget vs consommé + Heures par projet */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Budget vs consommé ({TAUX_HORAIRE_DEFAUT_EUROS} €/h)</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {pList.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun projet</p>
            ) : (
              pList.map((p) => {
                const bu = Math.round(p.heuresPassees * TAUX_HORAIRE_DEFAUT_EUROS);
                const bpc = p.budgetEuros ? (bu / p.budgetEuros) * 100 : 0;
                const al = p.budgetAlloueEuros;
                const overAlloc = p.budgetEuros > 0 && al > p.budgetEuros;
                const warnAlloc = p.budgetEuros > 0 && !overAlloc && al / p.budgetEuros >= 0.9;
                return (
                  <div key={p.id}>
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-1.5 font-medium">
                        <span className="size-2.5 rounded-sm" style={{ backgroundColor: p.couleur }} />
                        {p.nom}
                      </span>
                      <span className="text-muted-foreground">
                        {fmt(bu)} / {fmt(p.budgetEuros)} €
                      </span>
                    </div>
                    <Progress valeur={Math.min(100, Math.round(bpc))} className="mt-1.5" />
                    <p
                      className={cn(
                        "mt-1 text-xs",
                        overAlloc ? "font-semibold text-red-700" : warnAlloc ? "font-semibold text-amber-700" : "text-muted-foreground",
                      )}
                    >
                      💰 Alloué (tâches) : {fmt(al)} / {fmt(p.budgetEuros)} €{p.budgetEuros > 0 && al >= p.budgetEuros ? " ⚠️ dépassé" : ""}
                    </p>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Heures par projet</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {pList.length === 0 ? (
              <p className="text-sm text-muted-foreground">—</p>
            ) : (
              pList.map((p) => {
                const h = p.heuresPassees;
                const pct = totalH ? Math.round((h / totalH) * 100) : 0;
                return (
                  <div key={p.id}>
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-1.5 font-medium">
                        <span className="size-2.5 rounded-sm" style={{ backgroundColor: p.couleur }} />
                        {p.nom}
                      </span>
                      <span className="text-muted-foreground">{fmt(h)} h</span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: p.couleur }} />
                    </div>
                  </div>
                );
              })
            )}
            <p className="border-t pt-3 text-sm font-semibold">
              Total : {fmt(totalH)} h ≈ {fmt(Math.round(totalH * TAUX_HORAIRE_DEFAUT_EUROS))} €
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Historique des saisies */}
      <Card className="py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="text-base">Saisies de temps ({entries.length})</CardTitle>
        </CardHeader>
        {entries.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Aucune saisie.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead>Tâche</TableHead>
                <TableHead>Lot</TableHead>
                <TableHead>Projet</TableHead>
                <TableHead>Auteur</TableHead>
                <TableHead>Heures</TableHead>
                <TableHead>Note</TableHead>
                {donnees.peutEditer && <TableHead></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap text-xs">{e.date}</TableCell>
                  <TableCell className="font-medium">
                    <span className="inline-flex items-center gap-1">
                      {e.tacheTitre}
                      <LienExterne url={e.tacheUrl} />
                    </span>
                  </TableCell>
                  <TableCell>
                    {e.lotNom ? (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-800">{e.lotNom}</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{e.projetNom}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{e.utilisateurNom}</TableCell>
                  <TableCell className="tabular-nums font-medium">{e.heures} h</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{e.commentaire || "—"}</TableCell>
                  {donnees.peutEditer && (
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        title="Supprimer cette saisie"
                        onClick={() => {
                          startTransition(async () => {
                            const res = await actionDepSupprimerTemps(e.id);
                            if (res.statut === "succes") {
                              setNotice({ type: "ok", texte: "Saisie supprimée." });
                              router.refresh();
                            }
                          });
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
