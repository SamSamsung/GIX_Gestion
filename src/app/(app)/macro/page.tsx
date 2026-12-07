import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { LIBELLE_ETAT_METEO } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { obtenirTableauDeBord, type LigneProjetMacro } from "@/server/services/macro";
import { PageHeader } from "@/components/page-header";
import { LienExterne } from "@/components/macro/filtre-portefeuille";
import { Kpi } from "@/components/projet/kpi";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { BadgesParcoursCompact } from "@/components/parcours/badges-parcours";
import { RepartitionMeteo } from "@/components/macro/repartition-meteo";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn, formaterDate, formaterMontant } from "@/lib/utils";

export const metadata: Metadata = { title: "Vue Chef de département — Tableau de bord" };

function Alertes({ l }: { l: LigneProjetMacro }) {
  const a: string[] = [];
  if (l.statut === "SUSPENDU") a.push("Suspendu");
  if (l.etatMeteo === "EN_RETARD") a.push("Météo en retard");
  if (l.jalonsClesEnRetard) a.push(`${l.jalonsClesEnRetard} jalon(s) clé(s) en retard`);
  if (l.finDepassee) a.push("Date de fin dépassée");
  if (l.tachesEnRetard) a.push(`${l.tachesEnRetard} tâche(s) en retard`);
  if (l.derapageCout) a.push("Dérapage de coût");
  if (l.risquesEleves) a.push(`${l.risquesEleves} risque(s) élevé(s)`);
  if (a.length === 0) return <span className="text-xs text-muted-foreground">RAS</span>;
  return (
    <ul className="flex flex-col gap-0.5 text-xs">
      {a.map((x) => (
        <li key={x} className="text-red-800">{x}</li>
      ))}
    </ul>
  );
}

export default async function PageMacro() {
  const session = await exigerPermission("tableauBord.lire");
  const { programmes, horsProgramme, tachesEnRetardListe, kpi } = await obtenirTableauDeBord(session);

  return (
    <>
      <PageHeader
        titre="Vue Chef de département"
        description="Vision globale et pilotage consolidé de tous les programmes, projets, tâches, heures et budgets de l'entreprise."
      />

      {/* KPIs principaux (fusion suivi-projets + indicateurs GIX) */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi libelle="Projets" valeur={kpi.projets} detail={`${kpi.actifs} actif(s)`} />
        <Kpi
          libelle="Tâches"
          valeur={kpi.tachesTotal}
          detail={`${kpi.tachesTerminees} terminées · ${kpi.tachesEnCours} en cours`}
        />
        <Kpi libelle="Heures loguées" valeur={kpi.heuresLoguees.toLocaleString("fr-FR")} detail="au total" />
        <Kpi
          libelle="Budget consommé"
          valeur={`${kpi.tauxBudgetGlobal} %`}
          alerte={kpi.tauxBudgetGlobal > 90}
          detail={`${formaterMontant(kpi.budgetTotalConsomme)} / ${formaterMontant(kpi.budgetTotalReference)}`}
        />
        <Kpi libelle="Délai tenu" valeur={`${kpi.delaiOk} %`} alerte={kpi.delaiOk < 70} detail={`${kpi.projetsEnRetard} projet(s) en retard`} />
        <Kpi libelle="Météos en retard" valeur={kpi.meteosEnRetard} alerte={kpi.meteosEnRetard > 0} detail={`${kpi.risquesEleves} risque(s) élevé(s)`} />
      </div>

      {kpi.meteosEnRetard > 0 && (
        <p className="mb-6 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {kpi.meteosEnRetard} projet(s) n&apos;ont pas publié leur météo hebdomadaire dans les délais. Leurs suiveurs sont relancés automatiquement.
        </p>
      )}

      {/* Deux colonnes façon suivi-projets.html : Portefeuille par programme + Alertes & répartition */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Portefeuille par programme &amp; avancement</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {programmes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Créez des programmes dans l&apos;onglet Programmes &amp; Projets.</p>
            ) : (
              programmes.map((g) => (
                <div key={g.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="size-3 rounded-sm" style={{ backgroundColor: g.couleur }} />
                      {g.nom}
                      <LienExterne url={g.url} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {g.projets.length} projet(s) · {g.avancementMoyen} % · {formaterMontant(g.budgetConsomme)} / {formaterMontant(g.budgetReference)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full" style={{ width: `${g.avancementMoyen}%`, backgroundColor: g.couleur }} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {g.projets.map((p) => p.nom).join(" · ") || "aucun projet affecté"}
                  </p>
                </div>
              ))
            )}
            <div className="border-t pt-4">
              <h3 className="mb-3 text-sm font-semibold">Avancement par projet</h3>
              <div className="flex flex-col gap-3">
                {[...programmes.flatMap((g) => g.projets), ...horsProgramme].map((p) => (
                  <div key={p.id}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: p.couleur }} />
                        <Link href={`/projets/${p.id}`} className="truncate font-medium hover:underline">
                          {p.nom}
                        </Link>
                        <LienExterne url={p.url} />
                      </span>
                      <span className="text-xs text-muted-foreground">{p.avancement} %</span>
                    </div>
                    <Progress valeur={p.avancement} className="mt-1" />
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Alertes &amp; répartition des tâches</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {tachesEnRetardListe.length === 0 ? (
              <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                Aucune tâche en retard sur l&apos;ensemble du département.
              </p>
            ) : (
              <ul className="divide-y">
                {tachesEnRetardListe.slice(0, 8).map((t) => (
                  <li key={t.id} className="py-2 text-sm">
                    <span className="font-medium text-red-800">{t.titre}</span>{" "}
                    <span className="text-muted-foreground">({t.projetNom}) — échéance dépassée : {formaterDate(t.echeance)}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t pt-4">
              <h3 className="mb-2.5 text-sm font-semibold">Répartition des tâches</h3>
              <div className="flex flex-wrap gap-2">
                <Badge variant="success">Terminée : {kpi.tachesTerminees}</Badge>
                <Badge variant="warning">En cours / revue : {kpi.tachesEnCours}</Badge>
                <Badge variant="outline">À faire : {kpi.tachesAFaire}</Badge>
                {kpi.tachesBloquees > 0 && <Badge variant="danger">Bloquée : {kpi.tachesBloquees}</Badge>}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Détail consolidé par programme (+ projets hors programme) */}
      <div className="flex flex-col gap-6">
        {programmes.map((pg) => {
          const taux = pg.budgetReference ? Math.round((pg.budgetConsomme / pg.budgetReference) * 100) : 0;
          return (
            <Card key={pg.id} className="pb-0">
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <span className="size-3 rounded-sm" style={{ backgroundColor: pg.couleur }} />
                      {pg.nom}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {pg.code} · Chef de département : {pg.chefDepartement} · {pg.projets.length} projet(s)
                    </p>
                  </div>
                  <div className="grid w-full gap-4 sm:w-auto sm:grid-cols-2">
                    <div className="min-w-56">
                      <p className="mb-1.5 text-xs font-medium text-muted-foreground">Météo des projets</p>
                      <RepartitionMeteo meteo={pg.meteo} />
                    </div>
                    <div className="min-w-56">
                      <p className="mb-1.5 text-xs font-medium text-muted-foreground">Budget consommé</p>
                      <Progress valeur={Math.min(taux, 100)} libelle={`Budget consommé ${taux} %`} />
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formaterMontant(pg.budgetConsomme)} sur {formaterMontant(pg.budgetReference)} ({taux} %)
                      </p>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-0">
                {pg.projets.length === 0 ? (
                  <p className="px-6 pb-6 text-sm text-muted-foreground">Aucun projet dans ce programme.</p>
                ) : (
                  <TableProjets lignes={pg.projets} />
                )}
              </CardContent>
            </Card>
          );
        })}

        {horsProgramme.length > 0 && (
          <Card className="pb-0">
            <CardHeader>
              <CardTitle>Projets hors programme</CardTitle>
            </CardHeader>
            <CardContent className="px-0">
              <TableProjets lignes={horsProgramme} />
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}

function TableProjets({ lignes }: { lignes: LigneProjetMacro[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-6">Projet</TableHead>
          <TableHead>Parcours</TableHead>
          <TableHead>Météo</TableHead>
          <TableHead className="hidden md:table-cell">Avancement</TableHead>
          <TableHead className="hidden md:table-cell">Budget</TableHead>
          <TableHead className="hidden lg:table-cell">Fin prévue</TableHead>
          <TableHead>Alertes</TableHead>
          <TableHead className="pr-6 text-right">Étapes en attente</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lignes.map((l) => (
          <TableRow key={l.id} className={cn(l.statut === "SUSPENDU" && "bg-muted/40")}>
            <TableCell className="pl-6">
              <Link href={`/projets/${l.id}`} className="font-medium hover:underline">{l.nom}</Link>
              <p className="text-xs text-muted-foreground">
                {l.code} · Suiveur : {l.suiveur}
                {l.porteur && ` · Porteur : ${l.porteur}`}
              </p>
            </TableCell>
            <TableCell><BadgesParcoursCompact parcours={l.parcours} /></TableCell>
            <TableCell>
              <MeteoBadge meteo={l.meteo} />
              <p className={cn("mt-1 text-xs", l.etatMeteo === "EN_RETARD" ? "text-red-700" : "text-muted-foreground")}>{LIBELLE_ETAT_METEO[l.etatMeteo]}</p>
            </TableCell>
            <TableCell className="hidden w-32 md:table-cell">
              <Progress valeur={l.avancement} libelle={`Avancement ${l.avancement} %`} />
              <span className="text-xs text-muted-foreground">{l.avancement} %</span>
            </TableCell>
            <TableCell className="hidden md:table-cell">
              {l.tauxConsommation === null ? (
                <span className="text-xs text-muted-foreground">Non défini</span>
              ) : (
                <span className={cn("text-sm tabular-nums", l.derapageCout && "font-medium text-red-700")}>{l.tauxConsommation} %</span>
              )}
              <p className="text-xs text-muted-foreground">{formaterMontant(l.budgetConsomme)}</p>
            </TableCell>
            <TableCell className={cn("hidden whitespace-nowrap text-sm lg:table-cell", l.finDepassee && "text-red-700")}>{formaterDate(l.dateFin)}</TableCell>
            <TableCell><Alertes l={l} /></TableCell>
            <TableCell className="pr-6 text-right">
              {l.demandesEnAttente > 0 ? <Badge variant="warning">{l.demandesEnAttente}</Badge> : <span className="text-xs text-muted-foreground">—</span>}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
