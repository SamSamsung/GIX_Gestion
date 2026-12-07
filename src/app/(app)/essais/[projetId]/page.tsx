import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirCampagneSubjective } from "@/server/services/parcours";
import { PageHeader } from "@/components/page-header";
import { FormulaireTestSubjectif } from "@/components/parcours/formulaire-test-subjectif";
import { ResultatsTestsObjectifs } from "@/components/parcours/resultats-tests-objectifs";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Répondre au test subjectif" };

export default async function PageRepondreTestSubjectif({ params }: { params: Promise<{ projetId: string }> }) {
  const session = await exigerPermission("essai.repondreSubjectif");
  const { projetId } = await params;
  let c: Awaited<ReturnType<typeof obtenirCampagneSubjective>>;
  try {
    c = await obtenirCampagneSubjective(session, projetId);
  } catch (err) {
    if (err instanceof AccesRefuseError) redirect("/acces-refuse");
    throw err;
  }

  return (
    <div className="max-w-3xl">
      <Link href="/essais" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Retour aux tests subjectifs
      </Link>
      <PageHeader
        titre={`Test subjectif · ${c.projet.nom}`}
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
      <ResultatsTestsObjectifs tests={c.testsObjectifs} synthese={c.syntheseObjectifs} className="mb-6" />
      <FormulaireTestSubjectif
        projetId={projetId}
        statutCampagne={c.statutCampagne}
        questions={c.questions}
        maReponse={c.maReponse}
      />
    </div>
  );
}
