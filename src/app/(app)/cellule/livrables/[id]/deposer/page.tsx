import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TAILLE_MAX_LIVRABLE_OCTETS } from "@/domain";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirLivrablePourDepot } from "@/server/services/livrables";
import { PageHeader } from "@/components/page-header";
import { FormulaireDepot } from "@/components/cellule/formulaire-depot";
import { StatutLivrableBadge } from "@/components/cellule/statut-livrable-badge";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const metadata: Metadata = { title: "Déposer un livrable" };

export default async function PageDepot({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("livrable.deposer");
  const { id } = await params;
  let l;
  try {
    l = await obtenirLivrablePourDepot(session, id);
  } catch (e) {
    if (e instanceof AccesRefuseError) redirect("/acces-refuse");
    throw e;
  }

  return (
    <div className="max-w-2xl">
      <Link href="/cellule/livrables" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Mes livrables
      </Link>
      <PageHeader titre={`Déposer : ${l.titre}`} description={`${l.type} · ${l.projet.nom}${l.tache ? ` · ${l.tache.titre}` : ""}`} />
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <span className="text-sm text-muted-foreground">
            Statut actuel{l.derniereVersion ? ` · version ${l.derniereVersion.numero}` : ""}
          </span>
          <StatutLivrableBadge statut={l.statut} />
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {l.statut === "REJETE" && l.motifRejet && (
            <Alert variant="erreur">
              <p>
                <strong>À corriger :</strong> {l.motifRejet}
              </p>
            </Alert>
          )}
          {l.peutDeposer ? (
            <FormulaireDepot livrableId={l.id} tailleMaxOctets={TAILLE_MAX_LIVRABLE_OCTETS} />
          ) : (
            <Alert variant="attention">
              <p>Ce livrable ne peut plus recevoir de dépôt (déjà validé, ou projet en lecture seule).</p>
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
