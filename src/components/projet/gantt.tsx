import Link from "next/link";
import { LIBELLE_STATUT_TACHE } from "@/domain";
import { ajouterJours, aujourdhuiISO, versDate } from "@/lib/dates";
import type { PlanningVue } from "@/server/services/projet/planning";
import { cn, formaterDate } from "@/lib/utils";

const fmtMois = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });
const fmtMoisAn = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" });

/**
 * Diagramme de Gantt (rendu serveur, sans dépendance) : une ligne par lot et par
 * tâche, losanges pour les jalons, trait vertical pour aujourd'hui.
 * Chaque barre a un libellé accessible ; la liste des tâches reste lisible au clavier.
 */
export function Gantt({ planning, lienTache }: { planning: PlanningVue; lienTache?: (id: string) => string }) {
  const aujourdhui = aujourdhuiISO();
  const dates = [
    planning.dateDebut,
    planning.dateFin,
    aujourdhui,
    ...planning.lots.flatMap((l) => l.taches.flatMap((t) => [t.dateDebut, t.dateEcheance])),
    ...planning.jalons.map((j) => j.datePrevue),
  ].filter((d): d is string => !!d).sort();
  const debut = ajouterJours(dates[0]!, -7);
  const fin = ajouterJours(dates.at(-1)!, 14);
  const t0 = versDate(debut).getTime();
  const duree = versDate(fin).getTime() - t0;
  const pos = (d: string) => ((versDate(d).getTime() - t0) / duree) * 100;

  const mois: { libelle: string; gauche: number }[] = [];
  const m = versDate(debut);
  m.setUTCDate(1);
  m.setUTCMonth(m.getUTCMonth() + 1);
  while (m.getTime() < t0 + duree) {
    mois.push({ libelle: (m.getUTCMonth() === 0 || mois.length === 0 ? fmtMoisAn : fmtMois).format(m).replace(".", ""), gauche: ((m.getTime() - t0) / duree) * 100 });
    m.setUTCMonth(m.getUTCMonth() + 1);
  }

  const grille = (
    <>
      {mois.map((x) => (
        <span key={x.libelle} className="absolute inset-y-0 w-px bg-border/70" style={{ left: `${x.gauche}%` }} aria-hidden />
      ))}
      <span className="absolute inset-y-0 w-0.5 bg-red-500/70" style={{ left: `${pos(aujourdhui)}%` }} aria-hidden />
    </>
  );

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <div className="min-w-[52rem]">
        {/* En-tête : mois */}
        <div className="grid grid-cols-[16rem_1fr] border-b text-xs text-muted-foreground">
          <div className="px-3 py-2 font-medium">Lot / tâche</div>
          <div className="relative h-8">
            {mois.map((x) => (
              <span key={x.libelle} className="absolute top-2 -translate-x-1/2 capitalize" style={{ left: `${x.gauche}%` }}>
                {x.libelle}
              </span>
            ))}
            <span className="absolute -top-0 -translate-x-1/2 rounded bg-red-600 px-1 text-[10px] text-white" style={{ left: `${pos(aujourdhui)}%` }}>
              Auj.
            </span>
          </div>
        </div>

        {/* Jalons */}
        <div className="grid grid-cols-[16rem_1fr] border-b bg-muted/30">
          <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Jalons</div>
          <div className="relative h-10">
            {grille}
            {planning.jalons.map((j) => (
              <span
                key={j.id}
                className="group absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${pos(j.dateReelle ?? j.datePrevue)}%` }}
                title={`${j.nom} — ${formaterDate(j.datePrevue)}${j.estCle ? " (clé)" : ""}${j.dateReelle ? ` · atteint le ${formaterDate(j.dateReelle)}` : ""}`}
              >
                <span
                  className={cn(
                    "block size-3.5 rotate-45 border-2",
                    j.dateReelle ? "border-emerald-600 bg-emerald-500" : j.estCle ? "border-primary bg-primary" : "border-primary bg-card",
                  )}
                />
                <span className="sr-only">
                  Jalon {j.nom}, prévu le {formaterDate(j.datePrevue)}
                </span>
              </span>
            ))}
          </div>
        </div>

        {planning.lots.map((lot) => (
          <div key={lot.id}>
            <div className="grid grid-cols-[16rem_1fr] border-b bg-muted/50">
              <div className="truncate px-3 py-2 text-sm font-semibold">
                {lot.code} · {lot.nom}
              </div>
              <div className="relative">
                {grille}
              </div>
            </div>
            {lot.taches.length === 0 && (
              <div className="grid grid-cols-[16rem_1fr] border-b">
                <div className="px-3 py-2 text-xs text-muted-foreground">Aucune tâche</div>
                <div className="relative">{grille}</div>
              </div>
            )}
            {lot.taches.map((t) => {
              const d = t.dateDebut ?? t.dateEcheance;
              const f = t.dateEcheance ?? t.dateDebut;
              const gauche = d ? pos(d) : null;
              const largeur = d && f ? Math.max(pos(ajouterJours(f, 1)) - pos(d), 0.8) : null;
              const libelle = `${t.titre} : ${LIBELLE_STATUT_TACHE[t.statut]}, ${t.avancement} %${d ? `, du ${formaterDate(d)} au ${formaterDate(f)}` : ", non planifiée"}`;
              return (
                <div key={t.id} className="grid grid-cols-[16rem_1fr] border-b last:border-b-0 hover:bg-muted/30">
                  <div className="min-w-0 px-3 py-2 pl-6 text-sm">
                    {lienTache ? (
                      <Link href={lienTache(t.id)} className="block truncate hover:underline" aria-label={libelle}>
                        {t.titre}
                      </Link>
                    ) : (
                      <span className="block truncate">{t.titre}</span>
                    )}
                    <span className="block truncate text-xs text-muted-foreground">
                      {t.assignes.map((a) => a.nom).join(", ") || "Non assignée"}
                    </span>
                  </div>
                  <div className="relative">
                    {grille}
                    {gauche !== null && largeur !== null ? (
                      <div
                        className={cn(
                          "absolute top-1/2 h-5 -translate-y-1/2 overflow-hidden rounded",
                          t.statut === "BLOQUEE" ? "bg-red-200" : t.enRetard ? "bg-amber-200" : "bg-primary/20",
                        )}
                        style={{ left: `${gauche}%`, width: `${largeur}%` }}
                        title={libelle}
                      >
                        <div
                          className={cn("h-full", t.statut === "TERMINEE" ? "bg-emerald-600" : t.statut === "BLOQUEE" ? "bg-red-600" : t.enRetard ? "bg-amber-500" : "bg-primary")}
                          style={{ width: `${t.avancement}%` }}
                        />
                      </div>
                    ) : (
                      <span className="absolute top-1/2 left-2 -translate-y-1/2 text-xs text-muted-foreground">Non planifiée</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 border-t px-3 py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-primary" /> Réalisé</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-amber-500" /> En retard</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-red-600" /> Bloquée</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-emerald-600" /> Terminée</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 bg-primary" /> Jalon clé</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-red-500" /> Aujourd&apos;hui</span>
      </div>
    </div>
  );
}
