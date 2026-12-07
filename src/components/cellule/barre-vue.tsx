"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { KanbanSquare, List, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export function BarreVue({
  projets,
  peutVoirCellule = false,
}: {
  projets: { id: string; nom: string }[];
  peutVoirCellule?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const vue = params.get("vue") === "kanban" ? "kanban" : "liste";
  const portee = params.get("portee") === "cellule" && peutVoirCellule ? "cellule" : "moi";
  const projet = params.get("projet") ?? "";

  const lien = (changes: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const q = p.toString();
    return q ? `${pathname}?${q}` : pathname;
  };

  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Mode d'affichage" className="inline-flex w-fit rounded-lg border bg-card p-0.5">
          {[
            { id: "liste", libelle: "Liste", Icone: List },
            { id: "kanban", libelle: "Kanban", Icone: KanbanSquare },
          ].map(({ id, libelle, Icone }) => (
            <Link
              key={id}
              href={lien({ vue: id === "liste" ? null : id })}
              aria-current={vue === id ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm",
                vue === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icone className="size-4" aria-hidden /> {libelle}
            </Link>
          ))}
        </div>
        {peutVoirCellule && (
          <div role="group" aria-label="Périmètre des tâches" className="inline-flex w-fit rounded-lg border bg-card p-0.5">
            {[
              { id: "moi", libelle: "Mes tâches", Icone: User },
              { id: "cellule", libelle: "Toute la cellule", Icone: Users },
            ].map(({ id, libelle, Icone }) => (
              <Link
                key={id}
                href={lien({ portee: id === "moi" ? null : id })}
                aria-current={portee === id ? "true" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm",
                  portee === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icone className="size-4" aria-hidden /> {libelle}
              </Link>
            ))}
          </div>
        )}
      </div>
      {projets.length > 1 && (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Projet</span>
          <select
            value={projet}
            onChange={(e) => router.push(lien({ projet: e.target.value || null }))}
            className="h-9 rounded-md border bg-card px-3 text-sm"
          >
            <option value="">Tous les projets</option>
            {projets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
