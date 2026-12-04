import type { Metadata } from "next";
import { Info } from "lucide-react";
import { LIBELLE_ROLE } from "@/domain";
import { CORRESPONDANCE_GROUPES } from "@/config/annuaire";
import { exigerPermission } from "@/server/access/session";
import { getRepositories } from "@/server/data";
import { listerUtilisateurs } from "@/server/services/utilisateurs";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Repli } from "@/components/ui/repli";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Utilisateurs" };

export default async function PageUtilisateurs() {
  const session = await exigerPermission("utilisateur.lire");
  const [lignes, cellules] = await Promise.all([listerUtilisateurs(session), getRepositories().cellules.lister()]);
  const cel = new Map(cellules.map((c) => [c.id, c.libelle]));
  return (
    <>
      <PageHeader titre="Utilisateurs" description="Comptes créés automatiquement à la première connexion, à partir de l'annuaire de l'entreprise." />
      <Alert variant="info" className="mb-4">
        <Info aria-hidden />
        <div className="flex flex-col gap-1">
          <p>
            <strong>Personne ne crée ni ne modifie de compte ici.</strong> Quand un salarié se connecte avec son identifiant d&apos;entreprise, son compte GIX est créé
            (première fois) ou retrouvé (fois suivantes). Son nom, son rôle et sa cellule sont repris de l&apos;annuaire à chaque connexion.
          </p>
          <p>Pour donner accès à quelqu&apos;un ou changer son rôle : la DSI l&apos;ajoute au bon groupe dans l&apos;annuaire.</p>
        </div>
      </Alert>
      <div className="mb-4">
        <Repli titre="Correspondance groupes de l'annuaire → rôles GIX">
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {Object.entries(CORRESPONDANCE_GROUPES).map(([g, d]) => (
              <li key={g}>
                <code className="text-xs">{g}</code> → {LIBELLE_ROLE[d.role]}
                {d.celluleId && <span className="text-muted-foreground"> · {cel.get(d.celluleId) ?? d.celluleId}</span>}
              </li>
            ))}
          </ul>
        </Repli>
      </div>
      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Nom</TableHead>
              <TableHead>Rôle</TableHead>
              <TableHead className="hidden md:table-cell">Cellule</TableHead>
              <TableHead className="hidden md:table-cell">Identifiant annuaire</TableHead>
              <TableHead className="hidden lg:table-cell">Compte créé le</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lignes.map((l) => (
              <TableRow key={l.id}>
                <TableCell>
                  <span className="font-medium">{l.nomComplet}</span> {!l.actif && <Badge variant="outline">Inactif</Badge>}
                  <span className="block text-xs text-muted-foreground">{l.email}</span>
                </TableCell>
                <TableCell><Badge variant="secondary">{LIBELLE_ROLE[l.role]}</Badge></TableCell>
                <TableCell className="hidden md:table-cell">{l.cellule ?? "—"}</TableCell>
                <TableCell className="hidden font-mono text-xs md:table-cell">{l.idExterne ?? "—"}</TableCell>
                <TableCell className="hidden lg:table-cell">{formaterDate(l.creeLe)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
