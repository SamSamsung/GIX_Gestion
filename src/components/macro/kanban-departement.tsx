"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Eye, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { StatutTache } from "@/domain";
import { actionDepCreerTache, actionDepDeplacerTacheKanban, actionDepSupprimerTache } from "@/app/(app)/macro/departement-actions";
import type { DonneesDepartement, TacheDep } from "@/server/services/departement";
import { FiltrePortefeuille, LienExterne } from "./filtre-portefeuille";
import { ModaleEditionTache } from "./modale-edition-tache";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("fr-FR");

const COLONNES: { statut: StatutTache; libelle: string }[] = [
  { statut: StatutTache.A_FAIRE, libelle: "À faire" },
  { statut: StatutTache.EN_COURS, libelle: "En cours" },
  { statut: StatutTache.EN_REVUE, libelle: "En revue" },
  { statut: StatutTache.TERMINEE, libelle: "Terminée" },
];

export function KanbanDepartement({ donnees }: { donnees: DonneesDepartement }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [curProject, setCurProject] = useState(sp.get("projet") || "all");
  const [curLot, setCurLot] = useState("all");
  const [masques, setMasques] = useState<Set<string>>(() => new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [tacheEnEdition, setTacheEnEdition] = useState<TacheDep | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Formulaire rapide + Tâche
  const [fProj, setFProj] = useState(sp.get("projet") || donnees.projets[0]?.id || "");
  const [fLot, setFLot] = useState("");
  const [fTitre, setFTitre] = useState("");
  const [fDeb, setFDeb] = useState(() => new Date().toISOString().slice(0, 10));
  const [fFin, setFFin] = useState("");
  const [fEst, setFEst] = useState("");
  const [fBud, setFBud] = useState("");
  const [fCol, setFCol] = useState("#4f6df5");
  const [fJalon, setFJalon] = useState(false);

  if (donnees.projets.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Créez d&apos;abord un projet dans l&apos;onglet Programmes &amp; Projets.
        </CardContent>
      </Card>
    );
  }

  const projMap = new Map(donnees.projets.map((p) => [p.id, p]));
  const progMap = new Map(donnees.programmes.map((g) => [g.id, g]));
  const lotMap = new Map(donnees.lots.map((l) => [l.id, l]));

  const estMasquee = (t: TacheDep) => {
    const p = projMap.get(t.projetId);
    return (
      masques.has(`proj:${t.projetId}`) ||
      (!!t.lotId && masques.has(`lot:${t.lotId}`)) ||
      (!!p?.programmeId && masques.has(`prog:${p.programmeId}`))
    );
  };

  let all = curProject === "all" ? donnees.taches : donnees.taches.filter((t) => t.projetId === curProject);
  if (curLot !== "all") all = all.filter((t) => t.lotId === curLot);
  const visibles = all.filter((t) => !estMasquee(t));
  const nbMasquees = all.length - visibles.length;

  const toggleMasque = (k: string) => {
    setMasques((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const projetPourForm = fProj || (curProject !== "all" ? curProject : donnees.projets[0]?.id || "");
  const lotsForm = donnees.lots.filter((l) => l.projetId === projetPourForm);

  const afficherToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const onSelectProject = (id: string) => {
    setCurProject(id);
    if (id !== "all") {
      setFProj(id);
      const p = projMap.get(id);
      if (p) setFCol(p.couleur);
    }
  };

  const onDropColonne = (statut: StatutTache) => {
    if (!dragId) return;
    const t = donnees.taches.find((x) => x.id === dragId);
    setDragId(null);
    if (!t || t.statut === statut) return;
    startTransition(async () => {
      const res = await actionDepDeplacerTacheKanban(t.id, statut);
      if (res.statut === "succes") {
        afficherToast("Tâche déplacée.");
        router.refresh();
      } else if (res.statut === "erreur") {
        afficherToast(res.message ?? "Déplacement impossible.");
      }
    });
  };

  return (
    <div>
      <FiltrePortefeuille
        programmes={donnees.programmes}
        projets={donnees.projets}
        lots={donnees.lots}
        curProject={curProject}
        curLot={curLot}
        masques={masques}
        onSelectProject={onSelectProject}
        onSelectLot={setCurLot}
        onToggleMasque={toggleMasque}
      />

      {nbMasquees > 0 && (
        <p className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Eye className="size-3.5" /> {nbMasquees} tâche(s) masquée(s) — utilisez les boutons œil ci-dessus pour les réafficher.
        </p>
      )}

      {/* Formulaire d'ajout rapide */}
      {donnees.peutEditer && (
        <Card className="mb-5">
          <CardContent className="pt-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  const res = await actionDepCreerTache({
                    projetId: projetPourForm,
                    lotId: fLot || null,
                    titre: fTitre,
                    dateDebut: fDeb || null,
                    dateEcheance: fFin || null,
                    chargeEstimeeHeures: fEst ? Number(fEst) : null,
                    budgetAlloueEuros: fBud ? Number(fBud) : null,
                    couleur: fCol,
                    estJalon: fJalon,
                  });
                  if (res.statut === "succes") {
                    setFTitre("");
                    setFFin("");
                    setFEst("");
                    setFBud("");
                    setFJalon(false);
                    afficherToast("Tâche ajoutée.");
                    router.refresh();
                  } else if (res.statut === "erreur") {
                    afficherToast(res.message ?? "Création impossible.");
                  }
                });
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <Select
                value={projetPourForm}
                onChange={(e) => {
                  setFProj(e.target.value);
                  setFLot("");
                  const p = projMap.get(e.target.value);
                  if (p) setFCol(p.couleur);
                }}
                className="w-40"
                required
              >
                {donnees.projets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom}
                  </option>
                ))}
              </Select>
              <Select value={fLot} onChange={(e) => setFLot(e.target.value)} className="w-36">
                <option value="">— sans lot —</option>
                {lotsForm.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nom}
                  </option>
                ))}
              </Select>
              <Input
                value={fTitre}
                onChange={(e) => setFTitre(e.target.value)}
                placeholder="Nouvelle tâche"
                required
                className="min-w-36 flex-1"
              />
              <Input type="date" value={fDeb} onChange={(e) => setFDeb(e.target.value)} className="w-32" title="Début" />
              <Input type="date" value={fFin} onChange={(e) => setFFin(e.target.value)} className="w-32" title="Fin" />
              <Input type="number" min={0} step={0.5} value={fEst} onChange={(e) => setFEst(e.target.value)} placeholder="Estim. (h)" className="w-24" />
              <Input type="number" min={0} step={1} value={fBud} onChange={(e) => setFBud(e.target.value)} placeholder="Budget (€)" className="w-24" />
              <input
                type="color"
                value={fCol}
                onChange={(e) => setFCol(e.target.value)}
                title="Couleur de la tâche"
                className="h-9 w-9 cursor-pointer rounded-md border bg-card p-1"
              />
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <input type="checkbox" checked={fJalon} onChange={(e) => setFJalon(e.target.checked)} className="size-3.5 accent-primary" />
                ◆ Jalon
              </label>
              <Button type="submit" size="sm" disabled={enCours}>
                <Plus className="size-3.5" aria-hidden /> Tâche
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Colonnes Kanban drag & drop */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLONNES.map((col) => {
          const items = visibles.filter((t) =>
            col.statut === StatutTache.EN_COURS
              ? t.statut === StatutTache.EN_COURS || t.statut === StatutTache.BLOQUEE
              : t.statut === col.statut,
          );
          return (
            <section
              key={col.statut}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDropColonne(col.statut)}
              className="flex min-h-48 flex-col rounded-xl border bg-card p-3"
            >
              <header className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{col.libelle}</h3>
                <Badge variant="outline">{items.length}</Badge>
              </header>
              <div className="flex flex-col gap-2.5">
                {items.map((t) => {
                  const p = projMap.get(t.projetId);
                  const g = p?.programmeId ? progMap.get(p.programmeId) : null;
                  const l = t.lotId ? lotMap.get(t.lotId) : null;
                  const tc = t.couleur || p?.couleur || "#4f6df5";
                  return (
                    <article
                      key={t.id}
                      draggable={donnees.peutEditer}
                      onDragStart={() => setDragId(t.id)}
                      onDragEnd={() => setDragId(null)}
                      className={cn(
                        "rounded-lg border bg-background p-3 text-sm transition-opacity",
                        donnees.peutEditer && "cursor-grab active:cursor-grabbing",
                        dragId === t.id && "opacity-40",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {curProject === "all" && p && (
                            <p className="mb-1 truncate text-[11px] font-bold" style={{ color: p.couleur }}>
                              ● {g ? `${g.nom} › ` : ""}
                              {p.nom}
                            </p>
                          )}
                          <p className="flex flex-wrap items-center gap-1.5 font-medium">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: tc }} aria-hidden />
                            {t.estJalon && <span title="Jalon">◆</span>}
                            <span>{t.titre}</span>
                            <LienExterne url={t.url} />
                          </p>
                        </div>
                        {donnees.peutEditer && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              title="Modifier"
                              onClick={() => setTacheEnEdition(t)}
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Supprimer"
                              onClick={() => {
                                if (window.confirm(`Supprimer la tâche « ${t.titre} » ?`)) {
                                  startTransition(async () => {
                                    const res = await actionDepSupprimerTache(t.id);
                                    if (res.statut === "succes") {
                                      afficherToast("Tâche supprimée.");
                                      router.refresh();
                                    }
                                  });
                                }
                              }}
                              className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                        {t.statut === StatutTache.BLOQUEE && <Badge variant="danger">Bloquée</Badge>}
                        {t.estJalon && <Badge variant="warning">◆ Jalon{t.dateEcheance ? ` · ${t.dateEcheance}` : ""}</Badge>}
                        {l && (
                          <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-medium text-foreground">
                            <Package className="size-3" /> {l.nom}
                          </span>
                        )}
                        {t.dateEcheance && <span>📅 {t.dateDebut || "?"} → {t.dateEcheance}</span>}
                        {t.chargeEstimeeHeures ? (
                          <span>
                            ⏱ {t.heuresPassees}/{t.chargeEstimeeHeures} h
                          </span>
                        ) : t.heuresPassees > 0 ? (
                          <span>⏱ {t.heuresPassees} h</span>
                        ) : null}
                        {t.budgetAlloueEuros > 0 && <span>💰 {fmt(t.budgetAlloueEuros)} €</span>}
                      </div>
                      {t.chargeEstimeeHeures ? (
                        <Progress
                          valeur={Math.min(100, Math.round((t.heuresPassees / t.chargeEstimeeHeures) * 100))}
                          className="mt-2 h-1.5 w-24"
                        />
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {tacheEnEdition && (
        <ModaleEditionTache
          tache={tacheEnEdition}
          projet={projMap.get(tacheEnEdition.projetId)}
          lots={donnees.lots}
          onFermer={() => setTacheEnEdition(null)}
          onSucces={afficherToast}
        />
      )}

      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-foreground px-4 py-2 text-sm text-background shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
