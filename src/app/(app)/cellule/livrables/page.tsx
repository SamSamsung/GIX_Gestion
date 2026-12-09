import type { Metadata } from "next";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { LIBELLE_PHASE } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerMesLivrables, type LivrableVue } from "@/server/services/livrables";
import { listerRegistresVisibles } from "@/server/services/registre-documents";
import { RegistreCompact } from "@/components/parcours/registre-documents";
import { PageHeader } from "@/components/page-header";
import { StatutLivrableBadge } from "@/components/cellule/statut-livrable-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Documents & livrables" };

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
  const [livrables, registres, { depot }] = await Promise.all([
    listerMesLivrables(session),
    listerRegistresVisibles(session),
    searchParams,
  ]);
  const par = (...s: LivrableVue["statut"][]) => livrables.filter((l) => s.includes(l.statut));

  return (
    <>
      <PageHeader
        titre="Documents & livrables"
        description="Où en sont les documents officiels de vos projets, dans l'ordre du parcours, et les pièces que vous devez déposer."
      />
      {depot === "ok" && (
        <Alert variant="succes" className="mb-4">
          <p>Livrable déposé. Le suiveur du projet (ou le service administratif) a été prévenu et va le valider.</p>
        </Alert>
      )}
      <Card className="mb-6 gap-2">
        <CardHeader>
          <CardTitle className="text-base">Documents officiels de vos projets</CardTitle>
          <p className="text-sm text-muted-foreground">
            STB → CDC → CCTP → CCAP → Acte d&apos;engagement → PE → FE → Rapport d&apos;essai → FDP. Cliquez sur un
            document terminé ou en cours pour télécharger son PDF.
          </p>
        </CardHeader>
        <CardContent>
          {registres.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun projet visible.</p>
          ) : (
            <ul className="divide-y">
              {registres.map((r) => (
                <li key={r.projetId} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-center lg:justify-between">
                  <Link href={`/projets/${r.projetId}/livrables`} className="min-w-0 hover:underline">
                    <span className="text-xs text-muted-foreground">{r.code}</span>{" "}
                    <span className="font-medium">{r.nom}</span>
                  </Link>
                  <RegistreCompact registre={r} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <h2 className="mb-3 text-base font-semibold">Pièces à déposer</h2>
      <div className="flex flex-col gap-6">
        {livrables.length === 0 && (
          <Card>
            <CardContent className="py-6 text-center text-sm text-muted-foreground">Aucune pièce attendue de votre part.</CardContent>
          </Card>
        )}
        <Groupe titre="À déposer" description="Rejetés à corriger en priorité, puis livrables attendus." livrables={[...par("REJETE"), ...par("ATTENDU")]} />
        <Groupe titre="En attente de validation" description="Le suiveur du projet ou le service administratif doit les valider ou les rejeter." livrables={par("DEPOSE")} />
        <Groupe titre="Validés" description="Plus aucune action nécessaire." livrables={par("VALIDE")} />
      </div>
    </>
  );
}
