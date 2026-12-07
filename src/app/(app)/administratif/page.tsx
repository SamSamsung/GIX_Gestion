import type { Metadata } from "next";
import Link from "next/link";
import { LIBELLE_STATUT_LIVRABLE, StatutLivrable } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerDocumentsAdministratifs } from "@/server/services/projet/livrables-projet";
import { PageHeader } from "@/components/page-header";
import { CarteLivrable } from "@/components/projet/carte-livrable";
import { Kpi } from "@/components/projet/kpi";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Validation administrative" };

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
  const { livrables, compteurs } = await listerDocumentsAdministratifs(session, filtre);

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
        titre="Documents administratifs"
        description="Validez ou rejetez avec motif les pièces administratives (devis, conventions, PV de recette) sur tous les projets de l'entreprise."
      />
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
