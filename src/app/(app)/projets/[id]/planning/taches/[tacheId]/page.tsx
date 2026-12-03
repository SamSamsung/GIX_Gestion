import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirTachePourEdition } from "@/server/services/projet/planning";
import { actionModifierTache, actionSupprimerTache } from "../../../../actions";
import { BoutonAction, Formulaire } from "@/components/formulaire";
import { ChampsTache } from "@/components/projet/champs-tache";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Modifier une tâche" };

export default async function PageModifierTache({ params }: { params: Promise<{ id: string; tacheId: string }> }) {
  const session = await exigerPermission("planning.modifier");
  const { id, tacheId } = await params;
  let r;
  try {
    r = await obtenirTachePourEdition(session, tacheId);
  } catch (e) {
    if (e instanceof AccesRefuseError) redirect("/acces-refuse");
    throw e;
  }
  if (r.projet.id !== id) redirect("/acces-refuse");

  return (
    <div className="max-w-3xl">
      <Link href={`/projets/${id}/planning`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Planning
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>Modifier la tâche</CardTitle>
          <p className="text-sm text-muted-foreground">Le statut et l&apos;avancement sont mis à jour par les personnes assignées (Vue Cellule).</p>
        </CardHeader>
        <CardContent>
          <Formulaire
            action={actionModifierTache}
            libelle="Enregistrer"
            champsCaches={{ projetId: id, tacheId }}
            pied={<BoutonAction action={actionSupprimerTache} champs={{ projetId: id, tacheId }} libelle="Supprimer la tâche" variante="ghost" confirmation="Supprimer définitivement cette tâche ?" />}
          >
            <ChampsTache prefixe="et" lots={r.lots} membres={r.membres} valeurs={r.tache} />
          </Formulaire>
        </CardContent>
      </Card>
    </div>
  );
}
