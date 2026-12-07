import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Landmark, Lock } from "lucide-react";
import { LIBELLE_STATUT_ADMIN, LIBELLE_STATUT_LIVRABLE, StatutBrancheAdmin, StatutLivrable } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerDossiersMarchesSA } from "@/server/services/parcours";
import { listerDocumentsAdministratifs } from "@/server/services/projet/livrables-projet";
import { PageHeader } from "@/components/page-header";
import { CarteLivrable } from "@/components/projet/carte-livrable";
import { Kpi } from "@/components/projet/kpi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Section Administration — Marchés & Documents" };

export default async function PageServiceAdministratif({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string }>;
}) {
  const session = await exigerPermission("livrable.validerAdmin");
  const { statut } = await searchParams;
  const filtre = (Object.values(StatutLivrable) as string[]).includes(statut ?? "")
    ? (statut as StatutLivrable)
    : undefined;
  const [{ livrables, compteurs }, { dossiers, compteurs: cMarche }] = await Promise.all([
    listerDocumentsAdministratifs(session, filtre),
    listerDossiersMarchesSA(session),
  ]);

  const onglets: { valeur?: StatutLivrable; libelle: string }[] = [
    { libelle: `Tous (${compteurs.aValider + compteurs.rejetes + compteurs.attendus + compteurs.valides})` },
    { valeur: StatutLivrable.DEPOSE, libelle: `À valider (${compteurs.aValider})` },
    { valeur: StatutLivrable.REJETE, libelle: `Rejetés (${compteurs.rejetes})` },
    { valeur: StatutLivrable.ATTENDU, libelle: `Attendus (${compteurs.attendus})` },
    { valeur: StatutLivrable.VALIDE, libelle: `Validés (${compteurs.valides})` },
  ];

  return (
    <>
      <PageHeader
        titre="Section Administration (SA)"
        description="Relisez les CCTP, rédigez les CCAP, validez les dépôts de marché / actes d'engagement et visez les pièces administratives."
      />

      {/* Section 1 : Branche Administrative (Marchés) */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi libelle="CCTP à relire" valeur={cMarche.cctpARelire} alerte={cMarche.cctpARelire > 0} detail="soumis par les cellules" />
        <Kpi libelle="CCAP à rédiger" valeur={cMarche.ccapARediger} alerte={cMarche.ccapARediger > 0} detail="CCTP validés" />
        <Kpi libelle="Marchés à déposer" valeur={cMarche.marcheADeposer} detail="CCAP prêts" />
        <Kpi libelle="CCAP à signer" valeur={cMarche.ccapASigner} detail="attente signature" />
        <Kpi libelle="Actes engagés" valeur={cMarche.actesSignes} detail="point de non-retour" />
      </div>

      <Card className="mb-8 gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Landmark className="size-4 text-primary" aria-hidden /> Dossiers Marché (CCTP ⇄ SA → CCAP → Acte d&apos;engagement)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Projet</TableHead>
                <TableHead className="hidden md:table-cell">Cellule</TableHead>
                <TableHead>Étape marché</TableHead>
                <TableHead className="hidden md:table-cell">Référence</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dossiers.map((d) => (
                <TableRow key={d.projetId}>
                  <TableCell>
                    <p className="font-medium">{d.nom}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.code} · CCTP v{d.versionCCTP}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{d.cellule}</TableCell>
                  <TableCell>
                    {d.acteEngagementSigne ? (
                      <Badge className="gap-1 border-emerald-800/30 bg-emerald-800 text-white hover:bg-emerald-800">
                        <Lock className="size-3" aria-hidden /> Acte d&apos;engagement signé
                      </Badge>
                    ) : (
                      <Badge variant={d.statutAdmin === StatutBrancheAdmin.CCTP_SOUMIS_SA ? "warning" : "secondary"}>
                        {LIBELLE_STATUT_ADMIN[d.statutAdmin]}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                    {d.referenceMarche || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant={d.statutAdmin === StatutBrancheAdmin.CCTP_SOUMIS_SA ? "default" : "outline"}>
                      <Link href={`/projets/${d.projetId}/marche`}>
                        Ouvrir le dossier <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Section 2 : Pièces administratives ponctuelles */}
      <h2 className="mb-3 text-lg font-semibold tracking-tight">Pièces justificatives administratives</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi libelle="À valider" valeur={compteurs.aValider} alerte={compteurs.aValider > 0} detail="en attente de visa" />
        <Kpi libelle="Rejetés" valeur={compteurs.rejetes} detail="retournés aux cellules" />
        <Kpi libelle="Attendus" valeur={compteurs.attendus} detail="non encore déposés" />
        <Kpi libelle="Validés" valeur={compteurs.valides} detail="dossiers conformes" />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {onglets.map((o) => {
          const actif = filtre === o.valeur;
          return (
            <Link
              key={o.libelle}
              href={o.valeur ? `/administratif?statut=${o.valeur}` : "/administratif"}
              className={cn(
                "rounded-full border px-3.5 py-1 text-sm transition-colors",
                actif
                  ? "border-primary bg-primary font-medium text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {o.libelle}
            </Link>
          );
        })}
      </div>

      <Card>
        <CardContent className="divide-y">
          {livrables.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aucun document administratif{filtre ? ` au statut « ${LIBELLE_STATUT_LIVRABLE[filtre]} »` : ""}.
            </p>
          ) : (
            livrables.map((l) => <CarteLivrable key={l.id} l={l} afficherProjet />)
          )}
        </CardContent>
      </Card>
    </>
  );
}
