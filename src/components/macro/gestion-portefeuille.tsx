"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowUpRight, FolderTree, Link2, Package, Pencil, Plus, Trash2 } from "lucide-react";
import {
  actionDepCreerLot,
  actionDepCreerProgramme,
  actionDepCreerProjet,
  actionDepModifierLot,
  actionDepModifierProgramme,
  actionDepModifierProjet,
  actionDepReaffecterLot,
  actionDepSupprimerLot,
  actionDepSupprimerProgramme,
  actionDepSupprimerProjet,
} from "@/app/(app)/macro/departement-actions";
import type { EtatAction } from "@/lib/etat-action";
import type { DonneesDepartement } from "@/server/services/departement";
import { LienExterne } from "./filtre-portefeuille";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("fr-FR");

type EditionChamp =
  | { kind: "prog"; mode: "nom" | "url"; id: string; valeur: string; titre: string }
  | { kind: "proj"; mode: "nom" | "url"; id: string; valeur: string; titre: string }
  | { kind: "lot"; mode: "nom" | "url"; id: string; valeur: string; titre: string };

export function GestionPortefeuille({ donnees }: { donnees: DonneesDepartement }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);
  const [edition, setEdition] = useState<EditionChamp | null>(null);

  // Formulaire nouveau programme
  const [progNom, setProgNom] = useState("");
  const [progCol, setProgCol] = useState("#4f6df5");

  // Formulaire nouveau lot
  const [lotProjId, setLotProjId] = useState(donnees.projets[0]?.id ?? "");
  const [lotNom, setLotNom] = useState("");

  // Formulaire nouveau projet
  const [projNom, setProjNom] = useState("");
  const [projBud, setProjBud] = useState("");
  const [projCol, setProjCol] = useState("#4f6df5");
  const [projProg, setProjProg] = useState("");
  const [projCel, setProjCel] = useState(donnees.cellules[0]?.id ?? "");
  const [projDeb, setProjDeb] = useState(() => new Date().toISOString().slice(0, 10));
  const [projFin, setProjFin] = useState("");

  const run = (fn: () => Promise<EtatAction>, apres?: () => void) => {
    startTransition(async () => {
      const res = await fn();
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "Enregistré." });
        apres?.();
        router.refresh();
      } else if (res.statut === "erreur") {
        setNotice({ type: "err", texte: res.message ?? "Action impossible." });
      }
    });
  };

  const validerEditionModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!edition) return;
    const val = edition.valeur.trim();
    if (edition.mode === "nom" && !val) return;
    if (edition.kind === "prog") {
      run(
        () => actionDepModifierProgramme(edition.id, edition.mode === "nom" ? { nom: val } : { url: val || null }),
        () => setEdition(null),
      );
    } else if (edition.kind === "proj") {
      run(
        () => actionDepModifierProjet(edition.id, edition.mode === "nom" ? { nom: val } : { url: val || null }),
        () => setEdition(null),
      );
    } else {
      run(
        () => actionDepModifierLot(edition.id, edition.mode === "nom" ? { nom: val } : { url: val || null }),
        () => setEdition(null),
      );
    }
  };

  return (
    <div className="flex flex-col gap-6">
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

      {/* Deux colonnes : Programmes + Lots de tâches */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FolderTree className="size-4 text-primary" aria-hidden /> Lots de projets (programmes)
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(() => actionDepCreerProgramme({ nom: progNom, couleur: progCol }), () => setProgNom(""));
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <Input
                value={progNom}
                onChange={(e) => setProgNom(e.target.value)}
                placeholder="Nom du programme"
                required
                maxLength={80}
                className="min-w-36 flex-1"
              />
              <input
                type="color"
                value={progCol}
                onChange={(e) => setProgCol(e.target.value)}
                title="Couleur du programme"
                className="h-9 w-10 cursor-pointer rounded-md border bg-card p-1"
              />
              <Button type="submit" size="sm" disabled={enCours}>
                <Plus className="size-3.5" aria-hidden /> Programme
              </Button>
            </form>

            {donnees.programmes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Regroupez vos projets en programmes (ex. : « Modernisation », « Infrastructure »).
              </p>
            ) : (
              <ul className="divide-y">
                {donnees.programmes.map((g) => {
                  const n = donnees.projets.filter((p) => p.programmeId === g.id).length;
                  return (
                    <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <span className="flex items-center gap-2">
                        <input
                          type="color"
                          defaultValue={g.couleur}
                          onChange={(e) => run(() => actionDepModifierProgramme(g.id, { couleur: e.target.value }))}
                          title="Couleur du programme"
                          className="size-6 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <span className="font-semibold">{g.nom}</span>
                        <LienExterne url={g.url} />
                        <span className="text-xs text-muted-foreground">
                          · {n} projet{n > 1 ? "s" : ""}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="Renommer"
                          onClick={() => setEdition({ kind: "prog", mode: "nom", id: g.id, valeur: g.nom, titre: "Renommer le programme" })}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="Lien externe"
                          onClick={() => setEdition({ kind: "prog", mode: "url", id: g.id, valeur: g.url ?? "", titre: `Lien externe — ${g.nom}` })}
                        >
                          <Link2 className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          title="Supprimer le programme"
                          onClick={() => {
                            if (window.confirm(`Supprimer le programme « ${g.nom} » ? Les projets resteront, simplement hors programme.`)) {
                              run(() => actionDepSupprimerProgramme(g.id));
                            }
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Package className="size-4 text-primary" aria-hidden /> Lots de tâches (par projet)
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!lotProjId) return;
                run(() => actionDepCreerLot(lotProjId, lotNom), () => setLotNom(""));
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <Select value={lotProjId} onChange={(e) => setLotProjId(e.target.value)} className="w-44" required>
                {donnees.projets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom}
                  </option>
                ))}
              </Select>
              <Input
                value={lotNom}
                onChange={(e) => setLotNom(e.target.value)}
                placeholder="Nom du lot (ex : Lot 1 — Conception)"
                required
                maxLength={80}
                className="min-w-36 flex-1"
              />
              <Button type="submit" size="sm" disabled={enCours || donnees.projets.length === 0}>
                <Plus className="size-3.5" aria-hidden /> Lot
              </Button>
            </form>

            {donnees.projets.length === 0 ? (
              <p className="text-sm text-muted-foreground">Créez d&apos;abord un projet ci-dessous.</p>
            ) : (
              <div className="flex max-h-80 flex-col gap-3 overflow-y-auto pr-1">
                {donnees.projets.map((p) => {
                  const lotsP = donnees.lots.filter((l) => l.projetId === p.id);
                  return (
                    <div key={p.id} className="text-sm">
                      <p className="flex items-center gap-1.5 font-medium">
                        <span className="size-2.5 rounded-sm" style={{ backgroundColor: p.couleur }} aria-hidden />
                        {p.nom}
                      </p>
                      {lotsP.length === 0 ? (
                        <p className="pl-4 text-xs text-muted-foreground">aucun lot</p>
                      ) : (
                        <ul className="mt-1 divide-y divide-dashed pl-4">
                          {lotsP.map((l) => {
                            const nbT = donnees.taches.filter((t) => t.lotId === l.id).length;
                            return (
                              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                                <span className="flex items-center gap-1.5 text-xs sm:text-sm">
                                  <Package className="size-3.5 text-muted-foreground" aria-hidden />
                                  <span>{l.nom}</span>
                                  <LienExterne url={l.url} />
                                  <span className="text-xs text-muted-foreground">· {nbT} tâche(s)</span>
                                </span>
                                <span className="flex flex-wrap items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    title="Renommer"
                                    onClick={() => setEdition({ kind: "lot", mode: "nom", id: l.id, valeur: l.nom, titre: "Renommer le lot" })}
                                  >
                                    <Pencil className="size-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    title="Lien externe"
                                    onClick={() => setEdition({ kind: "lot", mode: "url", id: l.id, valeur: l.url ?? "", titre: `Lien externe — ${l.nom}` })}
                                  >
                                    <Link2 className="size-3" />
                                  </Button>
                                  <Select
                                    value=""
                                    title="Réaffecter ce lot à un autre projet"
                                    className="h-8 w-32 text-xs"
                                    onChange={(e) => {
                                      const cibleId = e.target.value;
                                      if (!cibleId) return;
                                      const cible = donnees.projets.find((q) => q.id === cibleId);
                                      if (window.confirm(`Réaffecter le lot « ${l.nom} » (et ses ${nbT} tâche(s)) au projet « ${cible?.nom} » ?`)) {
                                        run(() => actionDepReaffecterLot(l.id, cibleId));
                                      }
                                    }}
                                  >
                                    <option value="">↪ Réaffecter…</option>
                                    {donnees.projets
                                      .filter((q) => q.id !== p.id)
                                      .map((q) => (
                                        <option key={q.id} value={q.id}>
                                          {q.nom}
                                        </option>
                                      ))}
                                  </Select>
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    title="Supprimer le lot"
                                    onClick={() => {
                                      if (window.confirm(`Supprimer le lot « ${l.nom} » ? Les tâches resteront sans lot.`)) {
                                        run(() => actionDepSupprimerLot(l.id));
                                      }
                                    }}
                                  >
                                    <Trash2 className="size-3" />
                                  </Button>
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Formulaire de création rapide de projet */}
      <Card>
        <CardContent className="pt-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () =>
                  actionDepCreerProjet({
                    nom: projNom,
                    budgetEuros: projBud ? Number(projBud) : null,
                    couleur: projCol,
                    programmeId: projProg || null,
                    celluleId: projCel || null,
                    dateDebut: projDeb || null,
                    dateFin: projFin || null,
                  }),
                () => {
                  setProjNom("");
                  setProjBud("");
                  setProjFin("");
                },
              );
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <Input
              value={projNom}
              onChange={(e) => setProjNom(e.target.value)}
              placeholder="Nom du projet"
              required
              className="min-w-40 flex-1"
            />
            <Input
              type="number"
              min={0}
              value={projBud}
              onChange={(e) => setProjBud(e.target.value)}
              placeholder="Budget (€)"
              className="w-32"
            />
            <input
              type="color"
              value={projCol}
              onChange={(e) => setProjCol(e.target.value)}
              title="Couleur du projet"
              className="h-9 w-10 cursor-pointer rounded-md border bg-card p-1"
            />
            <Select value={projProg} onChange={(e) => setProjProg(e.target.value)} className="w-44">
              <option value="">— hors programme —</option>
              {donnees.programmes.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nom}
                </option>
              ))}
            </Select>
            <Select value={projCel} onChange={(e) => setProjCel(e.target.value)} className="w-44" title="Cellule responsable">
              {donnees.cellules.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.libelle}
                </option>
              ))}
            </Select>
            <Input type="date" value={projDeb} onChange={(e) => setProjDeb(e.target.value)} className="w-36" title="Début" />
            <Input type="date" value={projFin} onChange={(e) => setProjFin(e.target.value)} className="w-36" title="Fin" />
            <Button type="submit" disabled={enCours}>
              <Plus className="size-4" aria-hidden /> Nouveau projet
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Tableau des projets (édition en ligne + liens vers Kanban et Fiche GIX) */}
      <Card className="py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="text-base">Tous les projets ({donnees.projets.length})</CardTitle>
        </CardHeader>
        {donnees.projets.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Créez votre premier projet ci-dessus.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10"></TableHead>
                <TableHead>Projet</TableHead>
                <TableHead>Programme</TableHead>
                <TableHead>Période</TableHead>
                <TableHead>Tâches</TableHead>
                <TableHead>Budget</TableHead>
                <TableHead>Consommé</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {donnees.projets.map((p) => {
                const bu = p.budgetConsommeReelEuros || p.budgetConsommeEstimeEuros;
                const bpc = p.budgetEuros ? Math.round((bu / p.budgetEuros) * 100) : 0;
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <input
                        type="color"
                        defaultValue={p.couleur}
                        title="Couleur du projet"
                        onChange={(e) => run(() => actionDepModifierProjet(p.id, { couleur: e.target.value }))}
                        className="size-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 font-medium">
                        <Link href={`/projets/${p.id}`} className="text-primary hover:underline">
                          {p.nom}
                        </Link>
                        <LienExterne url={p.url} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {p.code} · {p.celluleNom} · Suiveur : {p.suiveurNom}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Select
                        value={p.programmeId ?? ""}
                        onChange={(e) => run(() => actionDepModifierProjet(p.id, { programmeId: e.target.value || null }))}
                        className="h-8 w-40 text-xs"
                      >
                        <option value="">— hors programme —</option>
                        {donnees.programmes.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.nom}
                          </option>
                        ))}
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1" title={p.referenceFigee ? "Référence figée : modifiez les dates par demande de changement dans la fiche projet." : undefined}>
                        <Input
                          type="date"
                          defaultValue={p.dateDebut ?? ""}
                          disabled={p.referenceFigee}
                          onChange={(e) => run(() => actionDepModifierProjet(p.id, { dateDebut: e.target.value || null }))}
                          className="h-8 w-32 text-xs"
                        />
                        <span className="text-muted-foreground">→</span>
                        <Input
                          type="date"
                          defaultValue={p.dateFin ?? ""}
                          disabled={p.referenceFigee}
                          onChange={(e) => run(() => actionDepModifierProjet(p.id, { dateFin: e.target.value || null }))}
                          className="h-8 w-32 text-xs"
                        />
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {p.tachesTerminees}/{p.tachesTotal} terminées
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{fmt(p.budgetEuros)} €</TableCell>
                    <TableCell>
                      <div className="w-28">
                        <div className="flex justify-between text-xs">
                          <span>{fmt(bu)} €</span>
                          <span className={bpc > 90 ? "font-medium text-red-700" : "text-muted-foreground"}>({bpc}%)</span>
                        </div>
                        <Progress valeur={Math.min(bpc, 100)} libelle={`${bpc} %`} className="mt-1" />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="Renommer"
                          onClick={() => setEdition({ kind: "proj", mode: "nom", id: p.id, valeur: p.nom, titre: "Renommer le projet" })}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="Lien externe"
                          onClick={() => setEdition({ kind: "proj", mode: "url", id: p.id, valeur: p.url ?? "", titre: `Lien externe — ${p.nom}` })}
                        >
                          <Link2 className="size-3.5" />
                        </Button>
                        <Button asChild size="sm" title="Ouvrir ce projet dans le Kanban">
                          <Link href={`/macro/kanban?projet=${p.id}`}>
                            Ouvrir <ArrowUpRight className="size-3.5" />
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          title="Supprimer ce projet (suppression logique)"
                          onClick={() => {
                            if (window.confirm(`Retirer « ${p.nom} » des vues ? (Il restera tracé dans l'audit.)`)) {
                              run(() => actionDepSupprimerProjet(p.id));
                            }
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Modale simple pour Renommer / Lien externe */}
      {edition && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEdition(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border bg-card p-5 shadow-lg">
            <h3 className="mb-3 text-base font-semibold">{edition.titre}</h3>
            <form onSubmit={validerEditionModal} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="ed-champ">
                  {edition.mode === "nom" ? "Nouveau nom" : "Lien vers la bibliothèque externe (laisser vide pour retirer)"}
                </Label>
                <Input
                  id="ed-champ"
                  type={edition.mode === "url" ? "text" : "text"}
                  placeholder={edition.mode === "url" ? "https://…" : ""}
                  required={edition.mode === "nom"}
                  value={edition.valeur}
                  onChange={(e) => setEdition({ ...edition, valeur: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEdition(null)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={enCours}>
                  Enregistrer
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
