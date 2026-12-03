import type { Metadata } from "next";
import { LIBELLE_ROLE } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerUtilisateurs } from "@/server/services/utilisateurs";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Utilisateurs" };

export default async function PageUtilisateurs() {
  const session = await exigerPermission("utilisateur.gerer");
  const utilisateurs = await listerUtilisateurs(session);

  return (
    <>
      <PageHeader
        titre="Utilisateurs"
        description="Comptes et rôles. La création et la modification arrivent à l'étape 7 ; avec le SSO, les comptes seront synchronisés."
      />
      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Nom</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Rôle</TableHead>
              <TableHead>Cellule</TableHead>
              <TableHead>Statut</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {utilisateurs.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.nomComplet}</TableCell>
                <TableCell className="text-muted-foreground">{u.email}</TableCell>
                <TableCell>{LIBELLE_ROLE[u.role]}</TableCell>
                <TableCell>{u.cellule ?? "—"}</TableCell>
                <TableCell>
                  <Badge variant={u.actif ? "success" : "outline"}>{u.actif ? "Actif" : "Désactivé"}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
