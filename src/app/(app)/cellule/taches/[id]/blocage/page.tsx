import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { LONGUEUR_MIN_DESCRIPTION_BLOCAGE } from "@/server/services/blocages";
import { obtenirTache } from "@/server/services/taches";
import { PageHeader } from "@/components/page-header";
import { FormulaireBlocage } from "@/components/cellule/formulaire-blocage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Signaler un blocage" };

export default async function PageBlocage({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("blocage.signaler");
  const { id } = await params;
  let t;
  try {
    t = await obtenirTache(session, id);
  } catch (e) {
    if (e instanceof AccesRefuseError) redirect("/acces-refuse");
    throw e;
  }
  if (!t.modifiable || t.blocageOuvert || t.statut === "TERMINEE") redirect(`/cellule/taches/${id}`);

  return (
    <div className="max-w-2xl">
      <Link href={`/cellule/taches/${id}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Retour à la tâche
      </Link>
      <PageHeader titre="Signaler un blocage" description={`${t.titre} · ${t.projet.nom}`} />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ce qui va se passer</CardTitle>
          <ol className="mt-1 list-decimal pl-5 text-sm text-muted-foreground">
            <li>La tâche passe au statut « Bloquée ».</li>
            <li>Le suiveur du projet et l&apos;équipe cellule sont prévenus immédiatement.</li>
            <li>Un membre de la cellule ou le suiveur résout le blocage ; la tâche repasse alors « En cours ».</li>
          </ol>
        </CardHeader>
        <CardContent>
          <FormulaireBlocage tacheId={id} longueurMin={LONGUEUR_MIN_DESCRIPTION_BLOCAGE} />
        </CardContent>
      </Card>
    </div>
  );
}
