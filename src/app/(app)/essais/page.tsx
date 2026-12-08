import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CheckCircle2, FlaskConical } from "lucide-react";
import { LIBELLE_STATUT_ESSAIS, peutExercer } from "@/domain";
import { exigerSession } from "@/server/access/session";
import {
  listerCampagnesSubjectivesPourParticipant,
  listerTestsCellule,
} from "@/server/services/parcours";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Tests & Évaluations" };

export default async function PageTests() {
  const session = await exigerSession();
  const estOperateur = peutExercer(session.contexte, "essai.repondreSubjectif");
  const estCellule = peutExercer(session.contexte, "essai.gerer");

  if (!estOperateur && !estCellule) {
    redirect("/acces-refuse");
  }

  if (estCellule && !estOperateur) {
    const dossiers = await listerTestsCellule(session);
    return (
      <>
        <PageHeader
          titre="Tests & Évaluations (Cellule)"
          description="Saisissez les notes techniques de la cellule et consultez les synthèses FE : les critères que vous notez ne seront plus demandés aux opérateurs."
        />

        {dossiers.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
              <FlaskConical className="size-6" aria-hidden />
              Aucun projet accessible dans votre périmètre pour le moment.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {dossiers.map((c) => (
              <Card key={c.projetId}>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {c.projetCode} · {c.celluleNom}
                      </p>
                      <CardTitle className="mt-1 text-base">{c.projetNom}</CardTitle>
                      {c.nomProduit && c.nomProduit !== c.projetNom && (
                        <p className="text-xs text-muted-foreground">{c.nomProduit}</p>
                      )}
                    </div>
                    <Badge
                      variant={
                        c.statutCampagne === "OUVERTE"
                          ? "warning"
                          : c.statutEssais === "RAPPORT_FINALISE"
                            ? "success"
                            : "outline"
                      }
                    >
                      {c.statutCampagne === "OUVERTE"
                        ? "Campagne ouverte"
                        : LIBELLE_STATUT_ESSAIS[c.statutEssais]}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/25 p-2.5 text-xs">
                    <span>
                      Critères PE : <strong>{c.nbCriteres}</strong>
                    </span>
                    <span>
                      Notés cellule : <strong>{c.nbCriteresEvaluesCellule}</strong>
                    </span>
                    <span>
                      Pour opérateurs : <strong>{c.nbCriteresRestantsOperateurs}</strong>
                    </span>
                    <span>
                      Avis opérateurs : <strong>{c.nbRepondantsOperateurs}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      Moyenne FE :{" "}
                      <strong className="text-foreground">
                        {c.moyenneGenerale !== null ? `${c.moyenneGenerale.toFixed(2)} / 5` : "— / 5"}
                      </strong>
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/projets/${c.projetId}/essais`}>PE &amp; Synthèse</Link>
                      </Button>
                      <Button asChild size="sm">
                        <Link href={`/essais/${c.projetId}`}>
                          Saisir / consulter les tests <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                      </Button>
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

  const campagnes = await listerCampagnesSubjectivesPourParticipant(session);

  return (
    <>
      <PageHeader
        titre="Tests à remplir"
        description="Donnez votre évaluation (1 à 5) uniquement sur les critères qui n'ont pas déjà été évalués par la cellule."
      />

      {campagnes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
            <FlaskConical className="size-6" aria-hidden />
            Aucun test en attente de votre avis pour le moment.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {campagnes.map((c) => (
            <Card key={c.projetId}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">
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
                {c.utiliseCriteresFE ? (
                  <p className="text-xs text-muted-foreground">
                    {c.nbCriteresOperateur} critère(s) à noter · {c.nbCriteresCellule} déjà évalué(s) par la cellule
                  </p>
                ) : c.syntheseObjectifs.total > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Tests objectifs (cellule) : {c.syntheseObjectifs.testes}/{c.syntheseObjectifs.total} réalisés ·{" "}
                    {c.syntheseObjectifs.conformes} conforme(s)
                    {c.syntheseObjectifs.nonConformes > 0
                      ? ` · ${c.syntheseObjectifs.nonConformes} non conforme(s)`
                      : ""}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-muted-foreground">
                    {c.nbQuestions} critère(s) ·{" "}
                    {c.maReponseDate ? `Répondu le ${formaterDate(c.maReponseDate)}` : "Campagne ouverte"}
                  </span>
                  <Button asChild size="sm" variant={c.dejaRepondu ? "outline" : "default"}>
                    <Link href={`/essais/${c.projetId}`}>
                      {c.dejaRepondu ? "Voir / modifier mon avis" : "Répondre au test"}{" "}
                      <ArrowRight className="size-3.5" aria-hidden />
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
