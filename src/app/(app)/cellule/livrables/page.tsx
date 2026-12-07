import type { Metadata } from "next";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { LIBELLE_PHASE } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerMesLivrables, type LivrableVue } from "@/server/services/livrables";
import { PageHeader } from "@/components/page-header";
import { StatutLivrableBadge } from "@/components/cellule/statut-livrable-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes livrables" };

function Groupe({ titre, description, livrables }: { titre: string; description: string; livrables: LivrableVue[] }) {
  if (livrables.length === 0) return null;
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle className="text-base">
          {titre} <span className="font-normal text-muted-foreground">({livrables.length})</span>
        </CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {livrables.map((l) => (
            <li key={l.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{l.titre}</p>
                  {l.validationAdministrative && <Badge variant="warning">Validation administrative</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">
                  {l.type} · {l.projet.nom}
                  {l.tache && ` · ${l.tache.titre}`}
                  {l.requisPourPhase && ` · exigé pour sortir de la phase ${LIBELLE_PHASE[l.requisPourPhase]}`}
                </p>
                {l.derniereVersion && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Version {l.derniereVersion.numero} · {l.derniereVersion.nomFichier} · déposée le{" "}
                    {formaterDate(l.derniereVersion.deposeLe)} par {l.derniereVersion.deposePar}
                  </p>
                )}
                {l.statut === "REJETE" && l.motifRejet && (
                  <p className="mt-1.5 rounded-md bg-red-50 px-2 py-1 text-xs text-red-800">
                    <strong>Motif du rejet :</strong> {l.motifRejet}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatutLivrableBadge statut={l.statut} />
                {l.peutDeposer && (
                  <Button asChild size="sm" variant={l.statut === "DEPOSE" ? "outline" : "default"}>
                    <Link href={`/cellule/livrables/${l.id}/deposer`}>
                      <FileUp /> {l.statut === "DEPOSE" ? "Nouvelle version" : "Déposer"}
                    </Link>
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export default async function PageMesLivrables({ searchParams }: { searchParams: Promise<{ depot?: string }> }) {
  const session = await exigerPermission("livrable.deposer");
  const [livrables, { depot }] = await Promise.all([listerMesLivrables(session), searchParams]);
  const par = (...s: LivrableVue["statut"][]) => livrables.filter((l) => s.includes(l.statut));

  return (
    <>
      <PageHeader titre="Mes livrables" description="Livrables dont vous êtes responsable ou liés à vos tâches." />
      {depot === "ok" && (
        <Alert variant="succes" className="mb-4">
          <p>Livrable déposé. Le suiveur du projet (ou le service administratif) a été prévenu et va le valider.</p>
        </Alert>
      )}
      <div className="flex flex-col gap-6">
        {livrables.length === 0 && (
          <Card>
            <CardContent className="py-6 text-center text-sm text-muted-foreground">Aucun livrable attendu de votre part.</CardContent>
          </Card>
        )}
        <Groupe titre="À déposer" description="Rejetés à corriger en priorité, puis livrables attendus." livrables={[...par("REJETE"), ...par("ATTENDU")]} />
        <Groupe titre="En attente de validation" description="Le suiveur du projet ou le service administratif doit les valider ou les rejeter." livrables={par("DEPOSE")} />
        <Groupe titre="Validés" description="Plus aucune action nécessaire." livrables={par("VALIDE")} />
      </div>
    </>
  );
}
