import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Perimetre, aLaPermission, perimetreDe, type Role } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerProjetsVisibles } from "@/server/services/projets";
import { PageHeader } from "@/components/page-header";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { PhaseBadge } from "@/components/projet/phase-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Projets" };

const DESCRIPTION_PERIMETRE: Record<string, string> = {
  [Perimetre.PROJETS_AFFECTES]: "Projets auxquels vous êtes affecté.",
  [Perimetre.PROJETS_PORTES]: "Projets dont vous êtes le porteur.",
  [Perimetre.PROGRAMMES_DIRIGES]: "Projets des programmes que vous dirigez.",
  [Perimetre.GLOBAL]: "Tous les projets de l'entreprise.",
};

function description(role: Role) {
  const p = perimetreDe(role, "projet.lire");
  return p ? DESCRIPTION_PERIMETRE[p] : undefined;
}

export default async function PageProjets() {
  const session = await exigerPermission("projet.lire");
  const { role } = session.utilisateur;
  const projets = await listerProjetsVisibles(session);
  const peutCreer = aLaPermission(role, "projet.creer");

  return (
    <>
      <PageHeader
        titre={role === "PORTEUR_PROJET" ? "Mes projets" : "Projets"}
        description={description(role)}
        actions={
          peutCreer && (
            <Button asChild>
              <Link href="/projets/nouveau">
                <Plus /> Nouveau projet
              </Link>
            </Button>
          )
        }
      />
      <Card className="py-0">
        {projets.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Aucun projet dans votre périmètre.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Projet</TableHead>
                <TableHead className="hidden md:table-cell">Programme</TableHead>
                <TableHead className="hidden md:table-cell">Cellule</TableHead>
                <TableHead className="hidden md:table-cell">Porteur</TableHead>
                <TableHead>Phase</TableHead>
                <TableHead>Météo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projets.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link href={`/projets/${p.id}`} className="font-medium text-primary hover:underline">
                      {p.nom}
                    </Link>
                    <p className="text-xs text-muted-foreground">{p.code}</p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{p.programme.nom}</TableCell>
                  <TableCell className="hidden md:table-cell">{p.cellule.libelle}</TableCell>
                  <TableCell className="hidden md:table-cell">{p.porteur.nom}</TableCell>
                  <TableCell>
                    <PhaseBadge phase={p.phase} />
                  </TableCell>
                  <TableCell>
                    <MeteoBadge meteo={p.meteo} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
