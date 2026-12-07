"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, FolderTree, ListTodo, Package, Pencil } from "lucide-react";
import { LIBELLE_STATUT_TACHE, StatutTache } from "@/domain";
import {
  actionDepDecalerTacheTimeline,
  actionDepReordonnerProgramme,
  actionDepReordonnerProjet,
} from "@/app/(app)/macro/departement-actions";
import type { DonneesDepartement, LotDep, ProgrammeDep, ProjetDep, TacheDep } from "@/server/services/departement";
import { FiltrePortefeuille, LienExterne } from "./filtre-portefeuille";
import { ModaleEditionTache } from "./modale-edition-tache";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Zoom = "fit" | "semaine" | "mois" | "trimestre" | "annee";
type Mode = "tasks" | "portfolio";

const ZL: Record<Exclude<Zoom, "fit">, number> = { semaine: 42, mois: 182, trimestre: 546, annee: 1095 };
const JOURS = ["D", "L", "M", "M", "J", "V", "S"];
const MOIS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];

const toMs = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const addDays = (s: string, n: number) => new Date(toMs(s) + n * 864e5).toISOString().slice(0, 10);
const isoWeek = (ds: string) => {
  const dt = new Date(toMs(ds));
  const day = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - day + 3);
  const first = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4));
  const n = 1 + Math.round(((dt.getTime() - first.getTime()) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
  return "S" + String(n).padStart(2, "0");
};

const pillStatut = (s: StatutTache) =>
  s === StatutTache.TERMINEE
    ? "bg-emerald-100 text-emerald-800"
    : s === StatutTache.BLOQUEE
      ? "bg-red-100 text-red-800"
      : s === StatutTache.A_FAIRE
        ? "bg-slate-100 text-slate-600"
        : "bg-amber-100 text-amber-900";

interface DragState {
  tid: string;
  mode: "move" | "resize";
  startX: number;
  trackW: number;
  origStart: string;
  origEnd: string;
  isJalon: boolean;
  origLeft: number;
  origW: number;
  days: number;
}

export function TimelineDepartement({ donnees }: { donnees: DonneesDepartement }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [curProject, setCurProject] = useState("all");
  const [curLot, setCurLot] = useState("all");
  const [ganttMode, setGanttMode] = useState<Mode>("tasks");
  const [gZoom, setGZoom] = useState<Zoom>("fit");
  const [gPanDays, setGPanDays] = useState(0);
  const [replies, setReplies] = useState<Set<string>>(() => new Set());
  const [drag, setDrag] = useState<DragState | null>(null);
  const [tacheEnEdition, setTacheEnEdition] = useState<TacheDep | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const aujourdhui = new Date().toISOString().slice(0, 10);

  const projMap = new Map(donnees.projets.map((p) => [p.id, p]));
  const lotMap = new Map(donnees.lots.map((l) => [l.id, l]));

  let tachesFiltrees = curProject === "all" ? donnees.taches : donnees.taches.filter((t) => t.projetId === curProject);
  if (curLot !== "all") tachesFiltrees = tachesFiltrees.filter((t) => t.lotId === curLot);
  const tachesDatees = tachesFiltrees.filter((t) => !!t.dateDebut);
  const projetsFiltres = curProject === "all" ? donnees.projets : donnees.projets.filter((p) => p.id === curProject);

  // Calcul des bornes temporelles
  const bornes =
    ganttMode === "portfolio"
      ? [
          ...projetsFiltres.flatMap((p) => [p.dateDebut, p.dateFin]),
          ...donnees.jalons.filter((j) => curProject === "all" || j.projetId === curProject).map((j) => j.datePrevue),
          ...tachesDatees.filter((t) => t.estJalon).flatMap((t) => [t.dateDebut, t.dateEcheance]),
        ].filter((x): x is string => !!x)
      : tachesDatees.flatMap((t) => [t.dateDebut, t.dateEcheance]).filter((x): x is string => !!x);

  const trierDates = [...bornes].sort();
  const minD = trierDates[0] ?? aujourdhui;
  let maxD = trierDates.at(-1) ?? aujourdhui;
  if (maxD < aujourdhui) maxD = aujourdhui;

  const dminMs = toMs(minD);
  const dmaxMs = toMs(maxD);
  let vdminMs = dminMs;
  let vdmaxMs = dmaxMs;

  if (gZoom !== "fit") {
    const L = ZL[gZoom];
    const dataSpan = (dmaxMs - dminMs) / 864e5 + 1;
    const todayMs = toMs(aujourdhui);
    const anchorMs = todayMs >= dminMs && todayMs <= dmaxMs ? todayMs : (dminMs + dmaxMs) / 2;
    if (dataSpan > L) {
      vdminMs = anchorMs - (Math.round(L * 0.2) + gPanDays) * 864e5;
    } else {
      const midMs = (dminMs + dmaxMs) / 2;
      vdminMs = midMs - (Math.round((L - dataSpan) / 2) + gPanDays) * 864e5;
    }
    vdmaxMs = vdminMs + L * 864e5;
  }

  const span = Math.max(1, (vdmaxMs - vdminMs) / 864e5 + 1);
  const pos = (s: string) => ((toMs(s) - vdminMs) / 864e5 / span) * 100;
  const wid = (start: string, end: string | null) => (((toMs(end || start) - toMs(start)) / 864e5 + 1) / span) * 100;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: MouseEvent) => {
      const dPct = ((e.clientX - drag.startX) / drag.trackW) * 100;
      const dDays = Math.round(dPct / (100 / span));
      setDrag((cur) => (cur ? { ...cur, days: dDays } : null));
    };
    const onUp = () => {
      setDrag((cur) => {
        if (!cur || cur.days === 0) return null;
        const { tid, mode, origStart, origEnd, isJalon, days } = cur;
        const ns = isJalon || mode === "move" ? addDays(origStart, days) : origStart;
        const ne = isJalon ? ns : addDays(origEnd, days) < ns ? ns : addDays(origEnd, days);
        startTransition(async () => {
          const res = await actionDepDecalerTacheTimeline(tid, ns, ne);
          if (res.statut === "succes") {
            showToast(isJalon ? `Jalon décalé au ${ns}` : mode === "move" ? `Tâche décalée (${days > 0 ? "+" : ""}${days} j)` : `Durée mise à jour`);
            router.refresh();
          } else if (res.statut === "erreur") {
            showToast(res.message ?? "Mise à jour impossible.");
          }
        });
        return null;
      });
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [drag, router, span]);

  const toggleRepli = (cle: string) => {
    setReplies((prev) => {
      const n = new Set(prev);
      if (n.has(cle)) n.delete(cle);
      else n.add(cle);
      return n;
    });
  };

  const renderEchelle = () => {
    const vdminDt = new Date(vdminMs);
    const monthCells = () => {
      const out: React.ReactNode[] = [];
      let dt = new Date(Date.UTC(vdminDt.getUTCFullYear(), vdminDt.getUTCMonth(), 1));
      while (dt.getTime() <= vdmaxMs) {
        const next = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
        const w = Math.min((next.getTime() - vdminMs) / 864e5, span) - Math.max((dt.getTime() - vdminMs) / 864e5, 0);
        if (w > 0) {
          out.push(
            <div
              key={dt.toISOString()}
              style={{ flex: "none", width: `${(w / span) * 100}%` }}
              className={cn("truncate text-center text-[10px] text-muted-foreground", out.length > 0 && "border-l border-border")}
            >
              {MOIS[dt.getUTCMonth()]}
            </div>,
          );
        }
        dt = next;
      }
      return out;
    };

    if (gZoom === "fit") {
      return (
        <div className="flex w-full text-[11px] text-muted-foreground">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex-1 text-left">
              {new Date(vdminMs + ((span * i) / 6) * 864e5).toISOString().slice(5, 10)}
            </div>
          ))}
        </div>
      );
    }
    if (gZoom === "semaine") {
      const n = Math.ceil(span);
      return (
        <div className="flex w-full flex-col">
          <div className="flex w-full">{monthCells()}</div>
          <div className="flex w-full text-[10px] text-muted-foreground">
            {Array.from({ length: n }, (_, i) => {
              const dt = new Date(vdminMs + i * 864e5);
              return (
                <div key={i} className="flex-1 text-center">
                  <div>{JOURS[dt.getUTCDay()]}</div>
                  <div className="font-semibold text-foreground">{dt.getUTCDate()}</div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    if (gZoom === "mois") {
      const n = Math.ceil(span / 7);
      return (
        <div className="flex w-full flex-col">
          <div className="flex w-full">{monthCells()}</div>
          <div className="flex w-full text-[10px] text-muted-foreground">
            {Array.from({ length: n }, (_, i) => {
              const dt = new Date(vdminMs + i * 7 * 864e5).toISOString().slice(0, 10);
              return (
                <div key={i} className="flex-1 text-center" title={dt}>
                  {isoWeek(dt)}
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    if (gZoom === "trimestre") {
      const qs: React.ReactNode[] = [];
      let q = new Date(Date.UTC(vdminDt.getUTCFullYear(), Math.floor(vdminDt.getUTCMonth() / 3) * 3, 1));
      while (q.getTime() <= vdmaxMs) {
        const nq = new Date(Date.UTC(q.getUTCFullYear(), q.getUTCMonth() + 3, 1));
        const w = Math.min((nq.getTime() - vdminMs) / 864e5, span) - Math.max((q.getTime() - vdminMs) / 864e5, 0);
        if (w > 0) {
          qs.push(
            <div
              key={q.toISOString()}
              style={{ flex: "none", width: `${(w / span) * 100}%` }}
              className="border-l border-border text-center text-[10px] font-bold text-foreground"
            >
              T{Math.floor(q.getUTCMonth() / 3) + 1} {q.getUTCFullYear()}
            </div>,
          );
        }
        q = nq;
      }
      return (
        <div className="flex w-full flex-col">
          <div className="flex w-full">{qs}</div>
          <div className="flex w-full">{monthCells()}</div>
        </div>
      );
    }
    const ys: React.ReactNode[] = [];
    let y = new Date(Date.UTC(vdminDt.getUTCFullYear(), 0, 1));
    while (y.getTime() <= vdmaxMs) {
      const ny = new Date(Date.UTC(y.getUTCFullYear() + 1, 0, 1));
      const w = Math.min((ny.getTime() - vdminMs) / 864e5, span) - Math.max((y.getTime() - vdminMs) / 864e5, 0);
      if (w > 0) {
        ys.push(
          <div
            key={y.toISOString()}
            style={{ flex: "none", width: `${(w / span) * 100}%` }}
            className="border-l border-border text-center text-[10px] font-bold text-foreground"
          >
            {y.getUTCFullYear()}
          </div>,
        );
      }
      y = ny;
    }
    return (
      <div className="flex w-full flex-col">
        <div className="flex w-full">{ys}</div>
        <div className="flex w-full">{monthCells()}</div>
      </div>
    );
  };

  const grillePiste = () => (
    <>
      <span className="pointer-events-none absolute inset-y-0 z-[2] w-0.5 bg-red-500/70" style={{ left: `${pos(aujourdhui)}%` }} />
    </>
  );

  const trackBgStyle: React.CSSProperties | undefined =
    gZoom === "semaine"
      ? { background: `repeating-linear-gradient(90deg, #f2f4fa 0 calc(100%/${Math.ceil(span)} - 1px), #fff 0 calc(100%/${Math.ceil(span)}))` }
      : gZoom === "mois"
        ? { background: `repeating-linear-gradient(90deg, #f2f4fa 0 calc(100%/${Math.max(1, Math.ceil(span / 7))} - 1px), #fff 0 calc(100%/${Math.max(1, Math.ceil(span / 7))}))` }
        : undefined;

  const TgBtn = ({ k }: { k: string }) => (
    <button
      type="button"
      onClick={() => toggleRepli(k)}
      title="Replier / déplier"
      className="mr-1 rounded bg-muted px-1.5 py-0.5 text-[11px] hover:bg-primary hover:text-primary-foreground"
    >
      {replies.has(k) ? <ChevronRight className="inline size-3" /> : <ChevronDown className="inline size-3" />}
    </button>
  );

  const MvBtns = ({ onUp, onDown }: { onUp: () => void; onDown: () => void }) =>
    donnees.peutEditer ? (
      <span className="mr-1 inline-flex gap-0.5">
        <button type="button" onClick={onUp} title="Monter" className="rounded bg-muted px-1 py-0.5 text-[10px] hover:bg-primary hover:text-primary-foreground">
          <ArrowUp className="inline size-2.5" />
        </button>
        <button type="button" onClick={onDown} title="Descendre" className="rounded bg-muted px-1 py-0.5 text-[10px] hover:bg-primary hover:text-primary-foreground">
          <ArrowDown className="inline size-2.5" />
        </button>
      </span>
    ) : null;

  const rowTache = (p: ProjetDep, t: TacheDep, l: LotDep | null, indentPx: number) => {
    const tc = t.couleur || p.couleur;
    const origStart = t.dateDebut!;
    const origEnd = t.dateEcheance || t.dateDebut!;
    const baseLeft = pos(origStart);
    const baseW = wid(origStart, origEnd);
    const isDragging = drag?.tid === t.id;
    const dPct = isDragging ? (drag.days * 100) / span : 0;
    const liveLeft = isDragging && drag.mode === "move" ? Math.max(0, Math.min(100 - baseW, baseLeft + dPct)) : baseLeft;
    const liveW = isDragging && drag.mode === "resize" ? Math.max(1, baseW + dPct) : baseW;

    const startDrag = (e: React.MouseEvent<HTMLDivElement>, jalon: boolean) => {
      if (!donnees.peutEditer || !t.dateDebut) return;
      const trackRect = e.currentTarget.parentElement!.getBoundingClientRect();
      const barRect = e.currentTarget.getBoundingClientRect();
      const mode: "move" | "resize" = jalon ? "move" : barRect.right - e.clientX < 12 ? "resize" : "move";
      setDrag({
        tid: t.id,
        mode,
        startX: e.clientX,
        trackW: trackRect.width,
        origStart,
        origEnd,
        isJalon: jalon,
        origLeft: baseLeft,
        origW: baseW,
        days: 0,
      });
      e.preventDefault();
    };

    return (
      <div key={t.id} className="grid min-w-[820px] grid-cols-[17rem_1fr] items-center border-b py-1">
        <div
          className="sticky left-0 z-[3] flex items-center justify-between gap-1 bg-card pr-2 text-xs shadow-[4px_0_6px_-4px_rgba(0,0,0,0.08)]"
          style={{ paddingLeft: `${indentPx}px` }}
        >
          <span className="flex min-w-0 items-center gap-1 truncate">
            {t.estJalon ? (
              <span style={{ color: tc }}>◆</span>
            ) : (
              <span className="size-2 shrink-0 rounded-sm" style={{ backgroundColor: tc }} />
            )}
            <span className="truncate font-medium">{t.titre}</span>
            <LienExterne url={t.url} />
            <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold", pillStatut(t.statut))}>
              {LIBELLE_STATUT_TACHE[t.statut]}
            </span>
          </span>
          {donnees.peutEditer && (
            <button
              type="button"
              onClick={() => setTacheEnEdition(t)}
              title="Modifier la tâche"
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3" />
            </button>
          )}
        </div>
        <div className="relative h-7 rounded bg-muted/25" style={trackBgStyle}>
          {grillePiste()}
          {t.estJalon ? (
            <div
              onMouseDown={(e) => startDrag(e, true)}
              style={{ left: `${Math.max(0, liveLeft - 0.6)}%`, backgroundColor: tc, opacity: t.statut === StatutTache.TERMINEE ? 0.55 : 1 }}
              title="◆ Jalon — glisser pour décaler"
              className={cn(
                "absolute top-1.5 size-4 rotate-45 rounded-[3px] shadow",
                donnees.peutEditer && "cursor-grab active:cursor-grabbing",
              )}
            />
          ) : (
            <div
              onMouseDown={(e) => startDrag(e, false)}
              style={{ left: `${liveLeft}%`, width: `${Math.max(liveW, 0.8)}%`, backgroundColor: tc, opacity: t.statut === StatutTache.TERMINEE ? 0.55 : 1 }}
              title={
                isDragging
                  ? `${addDays(origStart, drag.mode === "move" ? drag.days : 0)} → ${addDays(origEnd, drag.days)}`
                  : "Glisser pour décaler · bord droit pour ajuster la durée"
              }
              className={cn(
                "absolute top-1 h-5 truncate rounded px-1.5 text-[11px] leading-5 text-white shadow-xs select-none",
                donnees.peutEditer && "cursor-grab active:cursor-grabbing",
              )}
            >
              {l ? l.nom : p.nom}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderRowsTasks = () => {
    if (tachesDatees.length === 0) {
      return <p className="py-8 text-center text-sm text-muted-foreground">Aucune tâche datée pour ce filtre.</p>;
    }
    const hdr = (key: string, label: React.ReactNode, count: number, indentPx: number) => (
      <div key={key} className="grid min-w-[820px] grid-cols-[17rem_1fr] items-center border-b bg-muted/40 py-1.5">
        <div
          className="sticky left-0 z-[3] flex items-center gap-1 truncate bg-muted/40 pr-2 text-xs font-semibold shadow-[4px_0_6px_-4px_rgba(0,0,0,0.08)]"
          style={{ paddingLeft: `${indentPx}px` }}
        >
          <TgBtn k={key} />
          {label}
          <span className="font-normal text-muted-foreground">({count})</span>
        </div>
        <div />
      </div>
    );

    const projBlock = (p: ProjetDep, indent: number) => {
      const pt = tachesDatees.filter((t) => t.projetId === p.id);
      if (pt.length === 0) return null;
      const key = `proj:${p.id}`;
      const open = !replies.has(key);
      const lotsP = new Set<string>();
      return (
        <div key={p.id}>
          {hdr(
            key,
            <>
              <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: p.couleur }} />
              <span className="truncate">{p.nom}</span>
              <LienExterne url={p.url} />
            </>,
            pt.length,
            indent,
          )}
          {open &&
            pt.map((t) => {
              const k = t.lotId || "none";
              if (lotsP.has(k)) return null;
              lotsP.add(k);
              const group = pt.filter((x) => (x.lotId || "none") === k);
              const lot = t.lotId ? lotMap.get(t.lotId) ?? null : null;
              const lKey = lot ? `lot:${lot.id}` : null;
              const lotOpen = !lKey || !replies.has(lKey);
              return (
                <div key={`${p.id}-${k}`}>
                  {lot &&
                    hdr(
                      lKey!,
                      <>
                        <Package className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{lot.nom}</span>
                        <LienExterne url={lot.url} />
                      </>,
                      group.length,
                      indent + 14,
                    )}
                  {lotOpen && group.map((x) => rowTache(p, x, lot, indent + (lot ? 28 : 14)))}
                </div>
              );
            })}
        </div>
      );
    };

    const groups = donnees.programmes
      .map((g) => ({ g, ps: projetsFiltres.filter((p) => p.programmeId === g.id) }))
      .filter((x) => x.ps.length > 0);
    const hors = projetsFiltres.filter((p) => !p.programmeId);

    return (
      <>
        {groups.map(({ g, ps }) => {
          const n = tachesDatees.filter((t) => ps.some((p) => p.id === t.projetId)).length;
          if (n === 0) return null;
          const pKey = `prog:${g.id}`;
          return (
            <div key={g.id}>
              {hdr(
                pKey,
                <>
                  <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: g.couleur }} />
                  <span className="truncate">{g.nom}</span>
                  <LienExterne url={g.url} />
                </>,
                n,
                4,
              )}
              {!replies.has(pKey) && ps.map((p) => projBlock(p, 18))}
            </div>
          );
        })}
        {hors.length > 0 && (
          <div>
            {groups.length > 0 && tachesDatees.some((t) => hors.some((p) => p.id === t.projetId)) && (
              <div className="grid min-w-[820px] grid-cols-[17rem_1fr] border-b bg-muted/40 py-1.5 text-xs font-semibold">
                <div className="pl-2">Hors programme</div>
                <div />
              </div>
            )}
            {hors.map((p) => projBlock(p, groups.length > 0 ? 18 : 4))}
          </div>
        )}
      </>
    );
  };

  const renderRowsPortfolio = () => {
    const groups = donnees.programmes
      .map((g) => ({ g, ps: projetsFiltres.filter((p) => p.programmeId === g.id) }))
      .filter((x) => x.ps.length > 0);
    const hors = projetsFiltres.filter((p) => !p.programmeId);

    const projRow = (p: ProjetDep, g?: ProgrammeDep) => {
      const jalonsProj = donnees.jalons.filter((j) => j.projetId === p.id);
      const tachesJalons = donnees.taches.filter((t) => t.estJalon && t.projetId === p.id && t.dateDebut);
      return (
        <div key={p.id} className="grid min-w-[820px] grid-cols-[17rem_1fr] items-center border-b py-1.5">
          <div className="sticky left-0 z-[3] flex items-center gap-1 truncate bg-card pl-4 pr-2 text-xs shadow-[4px_0_6px_-4px_rgba(0,0,0,0.08)]">
            <MvBtns
              onUp={() => startTransition(async () => { await actionDepReordonnerProjet(p.id, -1); router.refresh(); })}
              onDown={() => startTransition(async () => { await actionDepReordonnerProjet(p.id, 1); router.refresh(); })}
            />
            <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: p.couleur }} />
            <Link href={`/projets/${p.id}`} className="truncate font-medium hover:underline">
              {p.nom}
            </Link>
            <LienExterne url={p.url} />
          </div>
          <div className="relative h-7 rounded bg-muted/25" style={trackBgStyle}>
            {grillePiste()}
            {p.dateDebut ? (
              <div
                style={{
                  left: `${pos(p.dateDebut)}%`,
                  width: `${Math.max(wid(p.dateDebut, p.dateFin), 1)}%`,
                  backgroundColor: p.statut === "SUSPENDU" ? "#94a3b8" : p.couleur,
                  opacity: 0.8,
                }}
                title={`${p.nom} : ${p.dateDebut} → ${p.dateFin || "?"}`}
                className={cn(
                  "absolute top-1 h-5 truncate rounded px-2 text-[11px] leading-5 text-white",
                  p.statut === "SUSPENDU" && "bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(255,255,255,.35)_4px,rgba(255,255,255,.35)_8px)]",
                )}
              >
                {p.nom}
              </div>
            ) : (
              <span className="absolute top-1.5 left-2 text-[11px] text-muted-foreground">Dates non définies</span>
            )}
            {jalonsProj.map((j) => (
              <div
                key={j.id}
                style={{ left: `${Math.max(0, pos(j.datePrevue) - 0.5)}%`, backgroundColor: j.atteint ? "#10b981" : g?.couleur || p.couleur }}
                title={`◆ ${j.nom} (${j.datePrevue})`}
                className="absolute top-1.5 size-4 rotate-45 rounded-[3px] border border-white shadow"
              />
            ))}
            {tachesJalons.map((t) => (
              <div
                key={t.id}
                style={{ left: `${Math.max(0, pos(t.dateDebut!) - 0.5)}%`, backgroundColor: p.couleur }}
                title={`◆ ${t.titre} (${t.dateDebut})`}
                className="absolute top-1.5 size-4 rotate-45 rounded-[3px] border border-white shadow"
              />
            ))}
          </div>
        </div>
      );
    };

    return (
      <>
        {groups.map(({ g, ps }) => {
          const s = ps.map((p) => p.dateDebut).filter((x): x is string => !!x).sort()[0];
          const e = ps.map((p) => p.dateFin).filter((x): x is string => !!x).sort().reverse()[0] || s;
          const pKey = `prog:${g.id}`;
          return (
            <div key={g.id}>
              <div className="grid min-w-[820px] grid-cols-[17rem_1fr] items-center border-b bg-muted/40 py-1.5">
                <div className="sticky left-0 z-[3] flex items-center gap-1 truncate bg-muted/40 pl-1 pr-2 text-xs font-bold shadow-[4px_0_6px_-4px_rgba(0,0,0,0.08)]">
                  <TgBtn k={pKey} />
                  <MvBtns
                    onUp={() => startTransition(async () => { await actionDepReordonnerProgramme(g.id, -1); router.refresh(); })}
                    onDown={() => startTransition(async () => { await actionDepReordonnerProgramme(g.id, 1); router.refresh(); })}
                  />
                  <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: g.couleur }} />
                  <span className="truncate">{g.nom}</span>
                  <LienExterne url={g.url} />
                  <span className="font-normal text-muted-foreground">· {ps.length}</span>
                </div>
                <div className="relative h-7 rounded" style={trackBgStyle}>
                  {grillePiste()}
                  {s && e && (
                    <div
                      style={{ left: `${pos(s)}%`, width: `${Math.max(wid(s, e), 1)}%`, backgroundColor: g.couleur }}
                      className="absolute top-1 h-5 truncate rounded px-2 text-[11px] font-bold leading-5 text-white"
                    >
                      {s} → {e}
                    </div>
                  )}
                </div>
              </div>
              {!replies.has(pKey) && ps.map((p) => projRow(p, g))}
            </div>
          );
        })}
        {hors.length > 0 && (
          <div>
            <div className="grid min-w-[820px] grid-cols-[17rem_1fr] border-b bg-muted/40 py-1.5 text-xs font-bold">
              <div className="pl-2">Projets hors programme</div>
              <div />
            </div>
            {hors.map((p) => projRow(p))}
          </div>
        )}
      </>
    );
  };

  return (
    <div>
      <FiltrePortefeuille
        programmes={donnees.programmes}
        projets={donnees.projets}
        lots={donnees.lots}
        curProject={curProject}
        curLot={curLot}
        masques={replies}
        onSelectProject={setCurProject}
        onSelectLot={setCurLot}
      />

      {/* Bascule Vue tâches / Vue portefeuille + contrôles de zoom */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={ganttMode === "tasks" ? "default" : "outline"}
          onClick={() => setGanttMode("tasks")}
        >
          <ListTodo className="size-3.5" aria-hidden /> Vue tâches &amp; lots
        </Button>
        <Button
          type="button"
          size="sm"
          variant={ganttMode === "portfolio" ? "default" : "outline"}
          onClick={() => setGanttMode("portfolio")}
        >
          <FolderTree className="size-3.5" aria-hidden /> Vue portefeuille (programmes)
        </Button>
        <span className="flex-1" />
        <span className="text-xs text-muted-foreground">Zoom :</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={gZoom === "fit"}
          onClick={() => setGPanDays((d) => d - Math.round(span * 0.25))}
          title="Reculer dans le temps"
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        {(
          [
            ["fit", "Ajuster"],
            ["semaine", "Semaine"],
            ["mois", "Mois"],
            ["trimestre", "Trimestre"],
            ["annee", "Année"],
          ] as const
        ).map(([z, lib]) => (
          <Button
            key={z}
            type="button"
            size="sm"
            variant={gZoom === z ? "default" : "outline"}
            onClick={() => {
              setGZoom(z);
              setGPanDays(0);
            }}
          >
            {lib}
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={gZoom === "fit"}
          onClick={() => setGPanDays((d) => d + Math.round(span * 0.25))}
          title="Avancer dans le temps"
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">
              Timeline — {curProject !== "all" ? `${projMap.get(curProject)?.nom} · ` : ""}
              {minD} → {maxD} ({Math.round(span)} jours)
            </h2>
            <p className="text-xs text-muted-foreground">
              {ganttMode === "tasks"
                ? "Glissez une barre pour décaler · bord droit pour la durée · ▾/▸ pour replier · losanges = jalons"
                : "▲▼ pour réorganiser les programmes et les projets · ▾/▸ pour replier · losanges = jalons clés"}
            </p>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              <div className="grid grid-cols-[17rem_1fr] border-b-2 pb-1.5 text-xs text-muted-foreground">
                <div className="sticky left-0 z-[3] bg-card pl-1 font-medium">
                  {ganttMode === "tasks" ? "Programme / Projet / Lot / Tâche" : "Programme / Projet"}
                </div>
                <div className="flex items-end">{renderEchelle()}</div>
              </div>
              {ganttMode === "portfolio" ? renderRowsPortfolio() : renderRowsTasks()}
            </div>
          </div>
        </CardContent>
      </Card>

      {tacheEnEdition && (
        <ModaleEditionTache
          tache={tacheEnEdition}
          projet={projMap.get(tacheEnEdition.projetId)}
          lots={donnees.lots}
          onFermer={() => setTacheEnEdition(null)}
          onSucces={showToast}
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
