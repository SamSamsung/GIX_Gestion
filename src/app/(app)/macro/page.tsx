import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { LIBELLE_ETAT_METEO } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { obtenirTableauDeBord, type LigneProjetMacro } from "@/server/services/macro";
import { PageHeader } from "@/components/page-header";
import { Kpi } from "@/components/projet/kpi";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { PhaseBadge } from "@/components/projet/phase-badge";
import { RepartitionMeteo } from "@/components/macro/repartition-meteo";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn, formaterDate, formaterMontant } from "@/lib/utils";

export const metadata: Metadata = { title: "Tableau de bord" };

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
  const { programmes, kpi } = await obtenirTableauDeBord(session);

  return (
    <>
      <PageHeader titre="Tableau de bord" description="Vue consolidée de tous les programmes et projets de l'entreprise : météo, délais, coûts, risques." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi libelle="Projets actifs" valeur={kpi.actifs} detail={`sur ${kpi.projets} projet(s)`} />
        <Kpi libelle="Délai tenu" valeur={`${kpi.delaiOk} %`} alerte={kpi.delaiOk < 70} detail={`${kpi.projetsEnRetard} projet(s) en retard`} />
        <Kpi libelle="Coût maîtrisé" valeur={`${kpi.coutOk} %`} alerte={kpi.coutOk < 70} detail={`${kpi.projetsDerapageCout} dérapage(s)`} />
        <Kpi libelle="Risques élevés" valeur={kpi.risquesEleves} alerte={kpi.risquesEleves > 0} detail="criticité ≥ 9, ouverts" />
        <Kpi libelle="Météos en retard" valeur={kpi.meteosEnRetard} alerte={kpi.meteosEnRetard > 0} detail="échéance vendredi 18 h" />
        <Kpi libelle="Décisions en attente" valeur={kpi.decisionsEnAttente} detail={<Link href="/macro/decisions" className="text-primary hover:underline">Traiter</Link>} />
      </div>

      {kpi.meteosEnRetard > 0 && (
        <p className="mb-6 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {kpi.meteosEnRetard} projet(s) n&apos;ont pas publié leur météo hebdomadaire dans les délais. Leurs porteurs sont relancés automatiquement.
        </p>
      )}

      <div className="flex flex-col gap-6">
        {programmes.map((pg) => {
          const taux = pg.budgetReference ? Math.round((pg.budgetConsomme / pg.budgetReference) * 100) : 0;
          return (
            <Card key={pg.id} className="pb-0">
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <CardTitle>{pg.nom}</CardTitle>
                    <p className="text-sm text-muted-foreground">{pg.code} · Directeur : {pg.directeur} · {pg.projets.length} projet(s)</p>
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
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="pl-6">Projet</TableHead>
                        <TableHead>Phase</TableHead>
                        <TableHead>Météo</TableHead>
                        <TableHead className="hidden md:table-cell">Avancement</TableHead>
                        <TableHead className="hidden md:table-cell">Budget</TableHead>
                        <TableHead className="hidden lg:table-cell">Fin prévue</TableHead>
                        <TableHead>Alertes</TableHead>
                        <TableHead className="pr-6 text-right">Décisions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pg.projets.map((l) => (
                        <TableRow key={l.id} className={cn(l.statut === "SUSPENDU" && "bg-muted/40")}>
                          <TableCell className="pl-6">
                            <Link href={`/projets/${l.id}`} className="font-medium hover:underline">{l.nom}</Link>
                            <p className="text-xs text-muted-foreground">{l.code} · {l.porteur}</p>
                          </TableCell>
                          <TableCell><PhaseBadge phase={l.phase} /></TableCell>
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
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
