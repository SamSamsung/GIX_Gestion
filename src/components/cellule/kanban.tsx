"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { GripVertical, OctagonAlert } from "lucide-react";
import { COLONNES_KANBAN, LIBELLE_STATUT_TACHE, TRANSITIONS_STATUT, type StatutTache } from "@/domain";
import type { TacheVue } from "@/server/services/taches";
import { actionChangerStatut } from "@/app/(app)/cellule/actions";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { Echeance } from "./echeance";

/**
 * Kanban : glisser-déposer à la souris, OU liste « Déplacer vers » (clavier,
 * lecteurs d'écran, mobile). Seules les transitions autorisées sont proposées.
 * Le serveur revérifie tout (droits + règles).
 */
export function Kanban({ taches }: { taches: TacheVue[] }) {
  const [optimistes, deplacer] = useOptimistic(taches, (etat, { id, statut }: { id: string; statut: StatutTache }) =>
    etat.map((t) => (t.id === id ? { ...t, statut, avancement: statut === "TERMINEE" ? 100 : t.avancement } : t)),
  );
  const [, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [glissee, setGlissee] = useState<TacheVue | null>(null);

  const changer = (t: TacheVue, statut: StatutTache) => {
    if (t.statut === statut) return;
    setErreur(null);
    demarrer(async () => {
      deplacer({ id: t.id, statut });
      const r = await actionChangerStatut(t.id, statut);
      if (r.statut === "erreur") setErreur(r.message);
    });
  };

  const accepte = (statut: StatutTache) =>
    !!glissee && glissee.modifiable && TRANSITIONS_STATUT[glissee.statut].includes(statut);

  return (
    <div className="flex flex-col gap-3">
      {erreur && (
        <Alert variant="erreur">
          <p>{erreur}</p>
        </Alert>
      )}
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        {COLONNES_KANBAN.map((statut) => {
          const cartes = optimistes.filter((t) => t.statut === statut);
          const cible = accepte(statut);
          return (
            <section
              key={statut}
              aria-label={`Colonne ${LIBELLE_STATUT_TACHE[statut]}`}
              onDragOver={(e) => cible && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (glissee && cible) changer(glissee, statut);
                setGlissee(null);
              }}
              className={cn(
                "flex min-h-40 flex-col gap-2 rounded-xl border bg-muted/40 p-2 transition-colors",
                glissee && (cible ? "border-primary/60 bg-accent" : "opacity-60"),
              )}
            >
              <h2 className="flex items-center justify-between px-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {LIBELLE_STATUT_TACHE[statut]}
                <span className="rounded-full bg-card px-2 py-0.5 tabular-nums">{cartes.length}</span>
              </h2>
              {statut === "BLOQUEE" && (
                <p className="px-1.5 text-[11px] text-muted-foreground">Via « Signaler un blocage » depuis la fiche tâche.</p>
              )}
              {cartes.map((t) => (
                <article
                  key={t.id}
                  draggable={t.modifiable && TRANSITIONS_STATUT[t.statut].length > 0}
                  onDragStart={() => setGlissee(t)}
                  onDragEnd={() => setGlissee(null)}
                  className="group rounded-lg border bg-card p-3 shadow-xs"
                >
                  <div className="flex items-start gap-1.5">
                    {t.modifiable && TRANSITIONS_STATUT[t.statut].length > 0 && (
                      <GripVertical className="mt-0.5 size-4 shrink-0 cursor-grab text-muted-foreground/60" aria-hidden />
                    )}
                    <div className="min-w-0 flex-1">
                      <Link href={`/cellule/taches/${t.id}`} className="text-sm font-medium leading-snug hover:underline">
                        {t.titre}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{t.projet.nom}</p>
                    </div>
                  </div>
                  {t.blocageOuvert && (
                    <p className="mt-2 flex items-center gap-1 text-xs text-red-700">
                      <OctagonAlert className="size-3.5" aria-hidden /> Bloquée
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-2">
                    <Progress valeur={t.avancement} libelle={`Avancement de ${t.titre}`} />
                    <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">{t.avancement} %</span>
                  </div>
                  <Echeance date={t.dateEcheance} enRetard={t.enRetard} className="mt-1.5 block text-xs" />
                  {t.modifiable && TRANSITIONS_STATUT[t.statut].length > 0 && (
                    <label className="mt-2 block">
                      <span className="sr-only">Déplacer « {t.titre} » vers</span>
                      <select
                        value=""
                        onChange={(e) => e.target.value && changer(t, e.target.value as StatutTache)}
                        className="h-7 w-full rounded-md border bg-card px-2 text-xs text-muted-foreground"
                      >
                        <option value="">Déplacer vers…</option>
                        {TRANSITIONS_STATUT[t.statut].map((s) => (
                          <option key={s} value={s}>
                            {LIBELLE_STATUT_TACHE[s]}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
