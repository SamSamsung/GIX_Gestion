"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import type { SyntheseFE } from "@/domain";
import type { DocumentModele } from "@/lib/documents/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { ApercuDocument } from "./apercu-document";
import { PyramideRadar } from "./pyramide-radar";

interface SyntheseFeProps {
  projetId: string;
  syntheseFE: SyntheseFE;
  docFE: DocumentModele;
  afficherApercuFe?: boolean;
}

/**
 * Synthèse automatique de la Fiche d'Évaluation (FE) :
 * - Moyenne générale + taux de recommandation
 * - Pyramide des statistiques (Ergonomie, Performance, Robustesse)
 * - Moyennes par catégorie et matrice complète (sans colonne ITEM)
 * - Observations / remarques consolidées et exports LibreOffice Calc (.ods) & PDF
 */
export function SyntheseFePanel({
  projetId,
  syntheseFE,
  docFE,
  afficherApercuFe = false,
}: SyntheseFeProps) {
  const fe = docFE.feOfficiel;
  const evaluateurs = fe?.evaluateurs ?? [];
  const categories = fe?.categories ?? [];

  const remarques: string[] = [];
  for (const cat of categories) {
    for (const c of cat.criteres) {
      c.observationsParEvaluateur.forEach((obs, ei) => {
        if (!obs.trim()) return;
        const ev = evaluateurs[ei];
        remarques.push(`[${cat.titreFe} · ${c.intitule}] ${ev ? ev.nom : `Testeur ${ei}`} : ${obs.trim()}`);
      });
    }
  }
  for (const ev of evaluateurs) {
    for (const cat of categories) {
      const rem = (ev.remarquesParCategorie?.[cat.categorie] ?? "").trim();
      if (rem) {
        remarques.push(`[Remarque ${cat.titreFe}] ${ev.nom} : ${rem}`);
      }
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Synthèse automatique — Fiche d&apos;Évaluation (FE)</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Agrège automatiquement les notes de la cellule et les réponses des opérateurs sans double saisie.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <a href={`/api/projets/${projetId}/documents/FICHE_EVALUATION?format=ods`}>
                  <FileSpreadsheet className="size-3.5" aria-hidden /> Fiche d&apos;Évaluation (.ods)
                </a>
              </Button>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/projets/${projetId}/documents/FICHE_EVALUATION?format=pdf`}>
                  <Download className="size-3.5" aria-hidden /> Fiche d&apos;Évaluation (PDF)
                </a>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-5 lg:grid-cols-[310px_1fr]">
          {/* Pyramide des statistiques + Moyenne générale */}
          <div className="flex flex-col items-center justify-between gap-3 rounded-lg border bg-slate-50/70 p-4">
            <div className="w-full rounded-md border bg-white px-3 py-2 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Moyenne générale
              </p>
              <p className="text-2xl font-bold text-slate-900">
                {syntheseFE.moyenneGenerale !== null ? `${syntheseFE.moyenneGenerale.toFixed(2)} / 5` : "— / 5"}
              </p>
            </div>

            <PyramideRadar
              ergonomie={syntheseFE.pyramide.ergonomie}
              performance={syntheseFE.pyramide.performance}
              robustesse={syntheseFE.pyramide.robustesse}
            />

            <div className="flex flex-wrap justify-center gap-2 text-xs">
              <Badge variant="outline">{syntheseFE.nbRepondantsOperateurs} avis opérateur(s)</Badge>
              {syntheseFE.tauxRecommandation !== null && (
                <Badge variant={syntheseFE.tauxRecommandation >= 70 ? "success" : "warning"}>
                  {syntheseFE.tauxRecommandation} % recommandent
                </Badge>
              )}
            </div>
          </div>

          {/* 4 catégories + matrice des critères */}
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {syntheseFE.categories.map((cat) => (
                <div key={cat.categorie} className="rounded-lg border p-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{cat.titreFe}</span>
                    <span className="font-bold text-primary">
                      {cat.moyenne !== null ? `${cat.moyenne.toFixed(2)} / 5` : "—"}
                    </span>
                  </div>
                  <Progress valeur={cat.moyenne !== null ? Math.round((cat.moyenne / 5) * 100) : 0} />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {cat.criteres.filter((c) => c.moyenne !== null).length} / {cat.criteres.length} critère(s) noté(s)
                  </p>
                </div>
              ))}
            </div>

            {/* Matrice détaillée par catégorie (SANS colonne ITEM) */}
            {syntheseFE.nbCriteresTotal === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                Définissez les critères dans le Programme d&apos;Évaluation (PE) pour générer la matrice de synthèse FE.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {categories.map((cat) => {
                  if (cat.criteres.length === 0) return null;
                  return (
                    <div key={cat.categorie} className="overflow-hidden rounded-lg border">
                      <div className="flex items-center justify-between bg-[#35586c] px-3 py-1.5 text-xs font-semibold text-white">
                        <span>{cat.titreFe}</span>
                        <span>Moyenne : {cat.moyenne !== null ? `${cat.moyenne.toFixed(2)} / 5` : "—"}</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-slate-700">
                              <th className="border-t border-r px-3 py-1.5 text-left font-medium">Critère</th>
                              {evaluateurs.map((ev, ei) => (
                                <th
                                  key={ei}
                                  className="w-20 border-t border-r px-2 py-1.5 text-center font-medium"
                                  title={ev.nom}
                                >
                                  {ev.estCellule ? "CELLULE" : ev.trigramme || ev.onglet}
                                </th>
                              ))}
                              <th className="w-20 border-t px-2 py-1.5 text-center font-semibold">Moyenne</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cat.criteres.map((crit) => (
                              <tr key={crit.id} className="hover:bg-slate-50/70">
                                <td className="border-t border-r px-3 py-1.5 font-medium text-slate-900">
                                  {crit.intitule}
                                </td>
                                {evaluateurs.map((ev, ei) => {
                                  const n = crit.notesParEvaluateur[ei] ?? null;
                                  const obs = crit.observationsParEvaluateur[ei] ?? "";
                                  return (
                                    <td
                                      key={ei}
                                      title={obs || undefined}
                                      className={cn(
                                        "border-t border-r px-2 py-1.5 text-center",
                                        ev.estCellule && n !== null && "bg-sky-50 font-semibold text-sky-900",
                                      )}
                                    >
                                      {n !== null ? n : "—"}
                                    </td>
                                  );
                                })}
                                <td className="border-t bg-slate-50 px-2 py-1.5 text-center font-bold text-slate-900">
                                  {crit.moyenne !== null ? crit.moyenne.toFixed(2) : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {remarques.length > 0 && (
              <div className="rounded-lg border bg-slate-50/70 p-3">
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Observations et remarques par catégorie
                </p>
                <ul className="space-y-1 text-xs text-slate-700">
                  {remarques.map((txt, idx) => (
                    <li key={idx}>• {txt}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {afficherApercuFe && (
        <ApercuDocument document={docFE} urlEnregistreBase={`/api/projets/${projetId}/documents/FICHE_EVALUATION`} />
      )}
    </div>
  );
}
