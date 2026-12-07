"use client";

import { Eye, EyeOff, ExternalLink, Package } from "lucide-react";
import type { LotDep, ProgrammeDep, ProjetDep } from "@/server/services/departement";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("fr-FR");

export function LienExterne({ url }: { url: string | null | undefined }) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={url}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center text-muted-foreground hover:text-primary"
    >
      <ExternalLink className="size-3.5" aria-hidden />
      <span className="sr-only">Lien externe</span>
    </a>
  );
}

export function FiltrePortefeuille({
  programmes,
  projets,
  lots,
  curProject,
  curLot,
  masques,
  onSelectProject,
  onSelectLot,
  onToggleMasque,
}: {
  programmes: ProgrammeDep[];
  projets: ProjetDep[];
  lots: LotDep[];
  curProject: string;
  curLot: string;
  masques: ReadonlySet<string>;
  onSelectProject: (id: string) => void;
  onSelectLot: (id: string) => void;
  onToggleMasque?: (cle: string) => void;
}) {
  if (projets.length === 0) return null;

  const P = curProject === "all" ? null : projets.find((p) => p.id === curProject) ?? null;
  const G = P?.programmeId ? programmes.find((g) => g.id === P.programmeId) ?? null : null;
  const lotsProjet = P ? lots.filter((l) => l.projetId === P.id) : [];

  const budCol = (alloc: number, budget: number) =>
    !budget ? "" : alloc > budget ? "text-red-700" : alloc / budget >= 0.9 ? "text-amber-700" : "text-muted-foreground";

  return (
    <div className="mb-5 flex flex-col gap-2.5 rounded-xl border bg-card p-3.5">
      {/* Ligne Projets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Projet :</span>
        <button
          type="button"
          onClick={() => {
            onSelectProject("all");
            onSelectLot("all");
          }}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            curProject === "all"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-foreground hover:border-primary/60",
          )}
        >
          Tous ({projets.length})
        </button>
        {projets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              onSelectProject(p.id);
              onSelectLot("all");
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              curProject === p.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-foreground hover:border-primary/60",
            )}
          >
            <span className="size-2.5 rounded-sm" style={{ backgroundColor: p.couleur }} aria-hidden />
            {p.nom}
          </button>
        ))}
        {P && P.dateDebut && (
          <span className="ml-1 text-xs text-muted-foreground">
            📅 {P.dateDebut} → {P.dateFin || "?"}
          </span>
        )}
        {P && (
          <span className={cn("text-xs font-semibold", budCol(P.budgetAlloueEuros, P.budgetEuros))}>
            💰 Alloué : {fmt(P.budgetAlloueEuros)} / {fmt(P.budgetEuros)} €
            {P.budgetEuros > 0 && P.budgetAlloueEuros >= P.budgetEuros ? " ⚠️" : ""}
          </span>
        )}
      </div>

      {/* Chapeau Programme › Projet ou Liste Programmes */}
      {P ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold uppercase tracking-wide text-muted-foreground">Programme :</span>
          {G ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium" style={{ borderColor: G.couleur }}>
                <span className="size-2.5 rounded-sm" style={{ backgroundColor: G.couleur }} aria-hidden />
                {G.nom}
                <LienExterne url={G.url} />
              </span>
              {onToggleMasque && (
                <button
                  type="button"
                  onClick={() => onToggleMasque(`prog:${G.id}`)}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-muted-foreground hover:text-foreground"
                >
                  {masques.has(`prog:${G.id}`) ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                  {masques.has(`prog:${G.id}`) ? "Afficher" : "Masquer"} le programme
                </button>
              )}
            </>
          ) : (
            <span className="text-muted-foreground">hors programme</span>
          )}
          <span className="text-muted-foreground">›</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold">
            {P.nom}
            <LienExterne url={P.url} />
          </span>
          {onToggleMasque && (
            <button
              type="button"
              onClick={() => onToggleMasque(`proj:${P.id}`)}
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-muted-foreground hover:text-foreground"
            >
              {masques.has(`proj:${P.id}`) ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              {masques.has(`proj:${P.id}`) ? "Afficher" : "Masquer"} les tâches
            </button>
          )}
        </div>
      ) : (
        programmes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wide text-muted-foreground">Programmes :</span>
            {programmes.map((g) => (
              <span key={g.id} className="inline-flex items-center gap-1">
                <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 font-medium">
                  <span className="size-2.5 rounded-sm" style={{ backgroundColor: g.couleur }} aria-hidden />
                  {g.nom}
                  <LienExterne url={g.url} />
                </span>
                {onToggleMasque && (
                  <button
                    type="button"
                    onClick={() => onToggleMasque(`prog:${g.id}`)}
                    title="Masquer / afficher les tâches de ce programme"
                    className="inline-flex items-center rounded-full border px-2 py-1 text-muted-foreground hover:text-foreground"
                  >
                    {masques.has(`prog:${g.id}`) ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                  </button>
                )}
              </span>
            ))}
          </div>
        )
      )}

      {/* Ligne Lots */}
      {lotsProjet.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold uppercase tracking-wide text-muted-foreground">Lot :</span>
          <button
            type="button"
            onClick={() => onSelectLot("all")}
            className={cn(
              "rounded-full border border-dashed px-3 py-1 font-medium transition-colors",
              curLot === "all"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background hover:border-primary/60",
            )}
          >
            Tous les lots
          </button>
          {lotsProjet.map((l) => (
            <span key={l.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectLot(l.id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1 font-medium transition-colors",
                  curLot === l.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:border-primary/60",
                )}
              >
                <Package className="size-3" aria-hidden /> {l.nom}
              </button>
              <LienExterne url={l.url} />
              {onToggleMasque && (
                <button
                  type="button"
                  onClick={() => onToggleMasque(`lot:${l.id}`)}
                  title="Masquer / afficher les tâches de ce lot"
                  className="inline-flex items-center rounded-full border px-2 py-1 text-muted-foreground hover:text-foreground"
                >
                  {masques.has(`lot:${l.id}`) ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
