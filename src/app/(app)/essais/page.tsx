import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FlaskConical } from "lucide-react";
import { exigerPermission } from "@/server/access/session";
import { listerCampagnesSubjectivesPourParticipant } from "@/server/services/parcours";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Tests subjectifs (Opérateurs)" };

export default async function PageTestsSubjectifs() {
  const session = await exigerPermission("essai.repondreSubjectif");
  const campagnes = await listerCampagnesSubjectivesPourParticipant(session);

  return (
    <>
      <PageHeader
        titre="Tests subjectifs"
        description="Complétez uniquement les critères subjectifs (les tests objectifs sont déjà réalisés par la cellule). Vos notes et avis alimentent le rapport d'essai final."
      />

      {campagnes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
            <FlaskConical className="size-6" aria-hidden />
            Aucune campagne de test subjectif n&apos;est actuellement ouverte.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {campagnes.map((c) => (
            <Card key={c.projetId}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {c.projetCode} · {c.celluleNom}
                    </p>
                    <CardTitle className="mt-1 text-base">{c.projetNom}</CardTitle>
                  </div>
                  {c.dejaRepondu ? (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="size-3" aria-hidden /> Avis envoyé
                    </Badge>
                  ) : (
                    <Badge variant="warning">À compléter</Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">
                  {c.objectifGeneral || "Évaluation de la solution par les utilisateurs opérateurs."}
                </p>
                {c.conditionsEssai && (
                  <p className="text-xs text-muted-foreground">Conditions : {c.conditionsEssai}</p>
                )}
                {c.syntheseObjectifs.total > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Tests objectifs (cellule) : {c.syntheseObjectifs.testes}/{c.syntheseObjectifs.total} réalisés ·{" "}
                    {c.syntheseObjectifs.conformes} conforme(s)
                    {c.syntheseObjectifs.nonConformes > 0
                      ? ` · ${c.syntheseObjectifs.nonConformes} non conforme(s)`
                      : ""}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-muted-foreground">
                    {c.nbQuestions} critères ·{" "}
                    {c.maReponseDate ? `Répondu le ${formaterDate(c.maReponseDate)}` : "Campagne ouverte"}
                  </span>
                  <Button asChild size="sm" variant={c.dejaRepondu ? "outline" : "default"}>
                    <Link href={`/essais/${c.projetId}`}>
                      {c.dejaRepondu ? "Voir / modifier mon avis" : "Répondre au test"} <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
