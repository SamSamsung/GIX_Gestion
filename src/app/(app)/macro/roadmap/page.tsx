import type { Metadata } from "next";
import Link from "next/link";
import { LIBELLE_PHASE } from "@/domain";
import { ajouterJours, aujourdhuiISO } from "@/lib/dates";
import { echelle } from "@/lib/frise";
import { EnteteFrise } from "@/components/entete-frise";
import { exigerPermission } from "@/server/access/session";
import { obtenirRoadmap } from "@/server/services/macro";
import { PageHeader } from "@/components/page-header";
import { cn, formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Roadmap" };

const COULEUR = { VERT: "bg-emerald-500", ORANGE: "bg-amber-400", ROUGE: "bg-red-600" } as const;

export default async function PageRoadmap() {
  const session = await exigerPermission("roadmap.lire");
  const { programmes } = await obtenirRoadmap(session);
  const aujourdhui = aujourdhuiISO();
  const dates = [
    aujourdhui,
    ...programmes.flatMap((pg) => [pg.dateDebut, pg.dateFin, ...pg.projets.flatMap((p) => [p.dateDebut, p.dateFin, ...p.jalons.map((j) => j.datePrevue)])]),
  ].filter((d): d is string => !!d).sort();
  const debut = ajouterJours(dates[0]!, -15);
  const fin = ajouterJours(dates.at(-1)!, 30);
  const { pos, graduations: mois } = echelle(debut, fin);
  const grille = (
    <>
      {mois.map((x) => (
        <span key={x.cle} className={cn("absolute inset-y-0 w-px", x.annee ? "bg-border" : "bg-border/50")} style={{ left: `${x.gauche}%` }} aria-hidden />
      ))}
      <span className="absolute inset-y-0 w-0.5 bg-red-500/70" style={{ left: `${pos(aujourdhui)}%` }} aria-hidden />
    </>
  );

  return (
    <>
      <PageHeader titre="Roadmap" description="Calendrier de référence des projets et de leurs jalons clés, par programme." />
      {programmes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun projet dans votre périmètre.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <div className="min-w-[56rem]">
            <div className="grid grid-cols-[16rem_1fr] border-b text-xs text-muted-foreground">
              <div className="px-3 py-2 font-medium">Programme / projet</div>
              <EnteteFrise graduations={mois} aujourdhui={pos(aujourdhui)} />
            </div>
            {programmes.map((pg) => (
              <div key={pg.id}>
                <div className="grid grid-cols-[16rem_1fr] border-b bg-muted/50">
                  <div className="truncate px-3 py-2 text-sm font-semibold">{pg.nom}</div>
                  <div className="relative">
                    {grille}
                    <span
                      className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-slate-400/60"
                      style={{ left: `${pos(pg.dateDebut)}%`, width: `${pos(pg.dateFin) - pos(pg.dateDebut)}%` }}
                      title={`Programme du ${formaterDate(pg.dateDebut)} au ${formaterDate(pg.dateFin)}`}
                    />
                  </div>
                </div>
                {pg.projets.map((p) => {
                  const libelle = `${p.nom} : ${LIBELLE_PHASE[p.phase]}${p.dateDebut && p.dateFin ? `, du ${formaterDate(p.dateDebut)} au ${formaterDate(p.dateFin)}` : ", dates non définies"}`;
                  return (
                    <div key={p.id} className="grid grid-cols-[16rem_1fr] border-b last:border-b-0 hover:bg-muted/30">
                      <div className="min-w-0 px-3 py-2 pl-6 text-sm">
                        <Link href={`/projets/${p.id}`} className="block truncate hover:underline" aria-label={libelle}>
                          {p.nom}
                        </Link>
                        <span className="block truncate text-xs text-muted-foreground">
                          {p.code} · {LIBELLE_PHASE[p.phase]}
                          {p.statut === "SUSPENDU" && " · suspendu"}
                        </span>
                      </div>
                      <div className="relative h-12">
                        {grille}
                        {p.dateDebut && p.dateFin ? (
                          <div
                            className={cn(
                              "absolute top-1/2 flex h-5 -translate-y-1/2 items-center overflow-hidden rounded px-2 text-[11px] font-medium text-white",
                              p.statut === "SUSPENDU" ? "bg-slate-400 bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(255,255,255,.35)_4px,rgba(255,255,255,.35)_8px)]" : p.meteo ? COULEUR[p.meteo] : "bg-slate-500",
                              p.meteo === "ORANGE" && "text-amber-950",
                            )}
                            style={{ left: `${pos(p.dateDebut)}%`, width: `${Math.max(pos(p.dateFin) - pos(p.dateDebut), 1)}%` }}
                            title={libelle}
                          >
                            <span className="truncate">{LIBELLE_PHASE[p.phase]}</span>
                          </div>
                        ) : (
                          <span className="absolute top-1/2 left-2 -translate-y-1/2 text-xs text-muted-foreground">Dates fixées à la Planification</span>
                        )}
                        {p.jalons.map((j) => (
                          <span
                            key={j.id}
                            className="absolute top-1 -translate-x-1/2"
                            style={{ left: `${pos(j.datePrevue)}%` }}
                            title={`${j.nom} — ${formaterDate(j.datePrevue)}${j.atteint ? " (atteint)" : ""}`}
                          >
                            <span className={cn("block size-2.5 rotate-45 border", j.atteint ? "border-emerald-700 bg-emerald-500" : j.datePrevue < aujourdhui ? "border-red-700 bg-red-500" : "border-slate-800 bg-white")} />
                            <span className="sr-only">Jalon clé {j.nom}, {formaterDate(j.datePrevue)}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-4 border-t px-3 py-2 text-xs text-muted-foreground">
            <span>Couleur de barre = dernière météo :</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-emerald-500" /> Vert</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-amber-400" /> Orange</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-red-600" /> Rouge</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-slate-500" /> Non renseignée</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 border border-slate-800 bg-white" /> Jalon clé</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 bg-red-500" /> Jalon en retard</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-red-500" /> Aujourd&apos;hui</span>
          </div>
        </div>
      )}
    </>
  );
}
