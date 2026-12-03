import type { Metadata } from "next";
import { exigerPermission } from "@/server/access/session";
import { listerLivrablesAValider } from "@/server/services/projet/livrables-projet";
import { PageHeader } from "@/components/page-header";
import { CarteLivrable } from "@/components/projet/carte-livrable";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "À valider" };

export default async function PageValidations() {
  const session = await exigerPermission("livrable.valider");
  const livrables = await listerLivrablesAValider(session);
  return (
    <>
      <PageHeader titre="Livrables à valider" description="Livrables déposés sur vos projets, en attente de votre décision. Un rejet doit être motivé." />
      <Card>
        <CardContent className="divide-y">
          {livrables.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Rien à valider pour le moment.</p>
          ) : (
            livrables.map((l) => <CarteLivrable key={l.id} l={l} afficherProjet />)
          )}
        </CardContent>
      </Card>
    </>
  );
}
