import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Diamond, Eye } from "lucide-react";
import { exigerPermission } from "@/server/access/session";
import { obtenirVuePorteur } from "@/server/services/projets";
import { PageHeader } from "@/components/page-header";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { PhaseStepper } from "@/components/projet/phase-stepper";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes projets demandés" };

export default async function PagePorteur() {
  const session = await exigerPermission("projet.lire");
  const projets = await obtenirVuePorteur(session);

  return (
    <>
      <PageHeader
        titre="Vue Porteur de projet"
        description="Suivez l'avancement global des projets que vous avez demandés à une cellule."
      />
      <Alert variant="info" className="mb-6">
        <Eye className="size-4" aria-hidden />
        <p>
          <strong>Consultation uniquement :</strong> vous suivez ici l&apos;avancement des réalisations de la cellule (phase, météo, jalons et tâches) sans intervention opérationnelle.
        </p>
      </Alert>

      {projets.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Aucun projet ne vous est actuellement rattaché en tant que porteur de besoin.
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {projets.map((p) => (
            <Card key={p.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {p.code} · {p.programme ? p.programme.nom : "Hors programme"} · {p.cellule.libelle}
                    </p>
                    <CardTitle className="mt-1 flex flex-wrap items-center gap-2 text-lg">
                      <span className="size-3 rounded-sm" style={{ backgroundColor: p.couleur }} aria-hidden />
                      {p.nom}
                      {p.statut === "SUSPENDU" && <Badge variant="warning">Suspendu</Badge>}
                      {p.statut === "ARCHIVE" && <Badge variant="outline">Archivé</Badge>}
                    </CardTitle>
                    {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <MeteoBadge meteo={p.meteo} />
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/projets/${p.id}`}>
                        Consulter le détail <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <PhaseStepper phase={p.phase} />

                <div className="grid gap-4 rounded-lg bg-muted/40 p-3 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Avancement</p>
                    <p className="mt-0.5 text-sm font-semibold">{p.avancement} % ({p.tachesTerminees}/{p.tachesTotal} tâches)</p>
                    <Progress valeur={p.avancement} className="mt-1.5" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Suiveur de projet</p>
                    <p className="mt-0.5 text-sm font-medium">{p.suiveur.nom}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Période prévisionnelle</p>
                    <p className="mt-0.5 text-sm">
                      {p.dateDebut ? `${formaterDate(p.dateDebut)} → ${formaterDate(p.dateFin)}` : "En cours de cadrage"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Prochains jalons</p>
                    {p.prochainsJalons.length === 0 ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">Aucun jalon à venir</p>
                    ) : (
                      <ul className="mt-1 flex flex-col gap-1 text-xs">
                        {p.prochainsJalons.map((j) => (
                          <li key={j.id} className="flex items-center gap-1.5">
                            <Diamond className="size-3 shrink-0 text-primary" aria-hidden />
                            <span className="truncate">{j.nom}</span>
                            <span className="text-muted-foreground">({formaterDate(j.datePrevue)})</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
