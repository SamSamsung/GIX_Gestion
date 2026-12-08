import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Diamond, Download, FilePlus2, FlaskConical } from "lucide-react";
import { exigerPermission } from "@/server/access/session";
import { listerCampagnesSubjectivesPourParticipant } from "@/server/services/parcours";
import { obtenirVuePorteur } from "@/server/services/projets";
import { PageHeader } from "@/components/page-header";
import { FriseParallele } from "@/components/parcours/frise-parallele";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes demandes" };

export default async function PagePorteur() {
  const session = await exigerPermission("projet.lire");
  const [projets, campagnes] = await Promise.all([
    obtenirVuePorteur(session),
    listerCampagnesSubjectivesPourParticipant(session).catch(() => []),
  ]);
  const testsOuverts = campagnes.filter((c) => c.statutCampagne === "OUVERTE");

  return (
    <>
      <PageHeader
        titre="Mes demandes"
        description="Décrivez un nouveau besoin (STB), suivez l'avancement de vos projets et donnez votre avis lors des tests."
        actions={
          <Button asChild>
            <Link href="/projets/nouveau">
              <FilePlus2 /> Nouveau projet (STB)
            </Link>
          </Button>
        }
      />

      {testsOuverts.length > 0 && (
        <Alert variant="attention" className="mb-6">
          <FlaskConical className="size-4" aria-hidden />
          <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">
                {testsOuverts.length} test(s) en attente de votre avis
              </p>
              <p className="text-xs">
                {testsOuverts.map((t) => `${t.projetCode} (${t.dejaRepondu ? "répondu" : "à compléter"})`).join(" · ")}
              </p>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/essais">Répondre aux tests</Link>
            </Button>
          </div>
        </Alert>
      )}

      {projets.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
            <p>Vous n&apos;avez encore créé aucun projet.</p>
            <Button asChild size="sm">
              <Link href="/projets/nouveau">Créer un projet (STB)</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {projets.map((p) => (
            <Card key={p.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {p.code} · {p.programme ? p.programme.nom : "Hors programme"} · {p.cellule.libelle}
                    </p>
                    <CardTitle className="mt-1 flex flex-wrap items-center gap-2 text-lg">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: p.couleur }} aria-hidden />
                      {p.nom}
                      {p.statut === "SUSPENDU" && <Badge variant="warning">Suspendu</Badge>}
                      {p.statut === "ARCHIVE" && <Badge variant="outline">Archivé</Badge>}
                    </CardTitle>
                    {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <MeteoBadge meteo={p.meteo} />
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${p.id}/documents/STB?format=pdf`}>
                        <Download className="size-3.5" aria-hidden /> STB (PDF)
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${p.id}/documents/STB?format=ods`}>
                        <Download className="size-3.5" aria-hidden /> STB (.ods)
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/projets/${p.id}`}>
                        Voir le suivi <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <FriseParallele projetId={p.id} parcours={p.parcours} compact cliquable={false} />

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
