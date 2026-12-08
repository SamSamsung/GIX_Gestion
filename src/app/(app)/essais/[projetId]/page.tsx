import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { peutExercer } from "@/domain";
import { construireDocumentFicheEvaluation } from "@/lib/documents/templates";
import { AccesRefuseError, exigerSession } from "@/server/access/session";
import {
  obtenirCampagneSubjective,
  obtenirEvaluationCellule,
  obtenirParcoursProjet,
} from "@/server/services/parcours";
import { PageHeader } from "@/components/page-header";
import { TestCelluleFeClient, TestOperateurFeClient } from "@/components/parcours/essais-page-clients";
import { FormulaireTestSubjectif } from "@/components/parcours/formulaire-test-subjectif";
import { ResultatsTestsObjectifs } from "@/components/parcours/resultats-tests-objectifs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Tests & Évaluation" };

export default async function PageTestsProjet({ params }: { params: Promise<{ projetId: string }> }) {
  const session = await exigerSession();
  const estOperateur = peutExercer(session.contexte, "essai.repondreSubjectif");
  const estCellule = peutExercer(session.contexte, "essai.gerer");

  if (!estOperateur && !estCellule) {
    redirect("/acces-refuse");
  }

  const { projetId } = await params;

  if (estCellule && !estOperateur) {
    let data: Awaited<ReturnType<typeof obtenirEvaluationCellule>>;
    let vue: Awaited<ReturnType<typeof obtenirParcoursProjet>>;
    try {
      [data, vue] = await Promise.all([
        obtenirEvaluationCellule(session, projetId),
        obtenirParcoursProjet(session, projetId),
      ]);
    } catch (err) {
      if (err instanceof AccesRefuseError) redirect("/acces-refuse");
      throw err;
    }

    const nomsParticipants = new Map(
      vue.reponsesSubjectives.map((r) => [r.participantId, r.participantNom]),
    );
    const docFE = construireDocumentFicheEvaluation(
      vue.contexteDoc,
      vue.parcours.programmeEssai,
      vue.reponsesSubjectives,
      nomsParticipants,
    );

    return (
      <div className="max-w-5xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/essais"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden /> Retour aux tests
          </Link>
          <Button asChild size="sm" variant="outline">
            <Link href={`/projets/${projetId}/essais`}>Ouvrir PE &amp; Rapport complet</Link>
          </Button>
        </div>

        <PageHeader
          titre={`Tests Cellule · ${data.projet.nom}`}
          description={`${data.projet.code} · ${data.celluleNom} · Suiveur : ${data.suiveurNom}`}
        />

        {data.objectifGeneral && (
          <Card className="mb-6">
            <CardContent className="pt-4 text-sm">
              <strong>Objectif général :</strong> {data.objectifGeneral}
            </CardContent>
          </Card>
        )}

        <TestCelluleFeClient
          projetId={projetId}
          nomProduit={data.nomProduit}
          modifiable={data.modifiable}
          statutCampagne={data.statutCampagne}
          criteres={data.criteres}
          evaluationCellule={data.evaluationCellule}
          trigrammeDefaut={data.trigrammeDefaut}
          syntheseFE={data.syntheseFE}
          docFE={docFE}
        />
      </div>
    );
  }

  let c: Awaited<ReturnType<typeof obtenirCampagneSubjective>>;
  try {
    c = await obtenirCampagneSubjective(session, projetId);
  } catch (err) {
    if (err instanceof AccesRefuseError) redirect("/acces-refuse");
    throw err;
  }

  return (
    <div className="max-w-4xl">
      <Link
        href="/essais"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Retour aux tests
      </Link>
      <PageHeader
        titre={`Tests opérateur · ${c.projet.nom}`}
        description={`${c.projet.code} · ${c.celluleNom} · Suiveur : ${c.suiveurNom}`}
      />
      {(c.objectifGeneral || c.protocole || c.conditionsEssai) && (
        <Card className="mb-6">
          <CardContent className="flex flex-col gap-1.5 pt-4 text-sm">
            {c.objectifGeneral && (
              <p>
                <strong>Objectif de l&apos;essai :</strong> {c.objectifGeneral}
              </p>
            )}
            {c.protocole && (
              <p className="text-muted-foreground">
                <strong>Protocole :</strong> {c.protocole}
              </p>
            )}
            {c.conditionsEssai && (
              <p className="text-muted-foreground">
                <strong>Conditions :</strong> {c.conditionsEssai}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {c.criteres.length > 0 ? (
        <TestOperateurFeClient
          projetId={projetId}
          nomProduit={c.nomProduit}
          statutCampagne={c.statutCampagne}
          criteres={c.criteres}
          evaluationCellule={c.evaluationCellule}
          trigrammeDefaut={c.trigrammeDefaut}
          maReponse={c.maReponse}
        />
      ) : (
        <>
          <ResultatsTestsObjectifs tests={c.testsObjectifs} synthese={c.syntheseObjectifs} className="mb-6" />
          <FormulaireTestSubjectif
            projetId={projetId}
            statutCampagne={c.statutCampagne}
            questions={c.questions}
            maReponse={c.maReponse}
          />
        </>
      )}
    </div>
  );
}
