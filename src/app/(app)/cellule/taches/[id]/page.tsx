import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Clock, FileUp, Lock, OctagonAlert } from "lucide-react";
import { LIBELLE_STATUT_LIVRABLE } from "@/domain";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirTache } from "@/server/services/taches";
import { PageHeader } from "@/components/page-header";
import { Echeance } from "@/components/cellule/echeance";
import { FormulaireAvancement } from "@/components/cellule/formulaire-avancement";
import { StatutTacheBadge } from "@/components/cellule/statut-tache-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Tâche" };

const heures = (h: number) => `${h.toLocaleString("fr-FR")} h`;

export default async function PageTache({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ blocage?: string }>;
}) {
  const session = await exigerPermission("tache.lire");
  const [{ id }, { blocage }] = await Promise.all([params, searchParams]);
  let t;
  try {
    t = await obtenirTache(session, id);
  } catch (e) {
    if (e instanceof AccesRefuseError) redirect("/acces-refuse");
    throw e;
  }
  const peutBloquer = t.modifiable && !t.blocageOuvert && t.statut !== "TERMINEE";

  return (
    <>
      <Link href="/cellule" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Mes tâches
      </Link>
      <PageHeader titre={t.titre} description={`${t.projet.nom} · ${t.lot.nom}`} />

      {blocage === "signale" && (
        <Alert variant="succes" className="mb-4">
          <p>Blocage signalé. Le suiveur du projet et l&apos;équipe cellule ont été prévenus.</p>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          {t.blocageOuvert && (
            <Alert variant="erreur">
              <OctagonAlert aria-hidden />
              <div>
                <p className="font-medium">Tâche bloquée depuis le {formaterDate(t.blocageOuvert.depuis)}</p>
                <p className="mt-1">{t.blocageOuvert.description}</p>
                <p className="mt-1 text-xs">Prochaine étape : le suiveur ou un membre de la cellule résout le blocage.</p>
              </div>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Mettre à jour la tâche</CardTitle>
              {t.description && <CardDescription>{t.description}</CardDescription>}
            </CardHeader>
            <CardContent>
              {t.raisonLectureSeule ? (
                <Alert variant="attention">
                  <Lock aria-hidden />
                  <p>{t.raisonLectureSeule}</p>
                </Alert>
              ) : (
                <FormulaireAvancement
                  tacheId={t.id}
                  statut={t.statut}
                  avancement={t.avancement}
                  transitions={t.transitionsPossibles}
                />
              )}
            </CardContent>
          </Card>

          {t.livrables.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Livrables attendus sur cette tâche</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {t.livrables.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <span className="text-sm font-medium">{l.titre}</span>
                      <span className="flex items-center gap-2">
                        <Badge variant={l.statut === "VALIDE" ? "success" : l.statut === "REJETE" ? "danger" : l.statut === "DEPOSE" ? "warning" : "outline"}>
                          {LIBELLE_STATUT_LIVRABLE[l.statut]}
                        </Badge>
                        {t.modifiable && l.statut !== "VALIDE" && (
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/cellule/livrables/${l.id}/deposer`}>
                              <FileUp /> Déposer
                            </Link>
                          </Button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          <Card>
            <CardContent className="flex flex-col gap-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Statut</span>
                <StatutTacheBadge statut={t.statut} />
              </div>
              <div>
                <div className="mb-1.5 flex justify-between">
                  <span className="text-muted-foreground">Avancement</span>
                  <span className="font-medium tabular-nums">{t.avancement} %</span>
                </div>
                <Progress valeur={t.avancement} />
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Échéance</span>
                <Echeance date={t.dateEcheance} enRetard={t.enRetard} sansPrefixe className="text-right" />
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Temps passé (équipe)</span>
                <span className="tabular-nums">
                  {heures(t.tempsPasseHeures)}
                  {t.chargeEstimeeHeures !== null && <span className="text-muted-foreground"> / {heures(t.chargeEstimeeHeures)}</span>}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Dont vous</span>
                <span className="tabular-nums">{heures(t.mesHeures)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Assignée à</span>
                <span className="text-right">{t.assignes.join(", ")}</span>
              </div>
            </CardContent>
          </Card>
          {t.modifiable && (
            <div className="flex flex-col gap-2">
              <Button asChild variant="outline">
                <Link href="/cellule/temps">
                  <Clock /> Saisir du temps
                </Link>
              </Button>
              {peutBloquer && (
                <Button asChild variant="outline" className="text-red-700 hover:text-red-800">
                  <Link href={`/cellule/taches/${t.id}/blocage`}>
                    <OctagonAlert /> Signaler un blocage
                  </Link>
                </Button>
              )}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
