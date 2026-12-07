import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { peutExercer, type ContexteUtilisateur } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerProjetsVisibles } from "@/server/services/projets";
import { PageHeader } from "@/components/page-header";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { PhaseBadge } from "@/components/projet/phase-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Projets" };

function description({ role, projetsPortes, projetsAffectes }: ContexteUtilisateur) {
  if (role === "DIRECTEUR_PROGRAMME") return "Tous les projets de l'entreprise.";
  if (projetsPortes.size > 0 && projetsAffectes.size > 0) return "Projets que vous portez et projets auxquels vous êtes affecté.";
  if (role === "PORTEUR_PROJET" || projetsPortes.size > 0) return "Projets dont vous êtes le porteur.";
  return "Projets auxquels vous êtes affecté.";
}

export default async function PageProjets() {
  const session = await exigerPermission("projet.lire");
  const { role } = session.utilisateur;
  const projets = await listerProjetsVisibles(session);
  const peutCreer = peutExercer(session.contexte, "projet.creer");

  return (
    <>
      <PageHeader
        titre={role === "DIRECTEUR_PROGRAMME" ? "Tous les projets" : "Mes projets"}
        description={description(session.contexte)}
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
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{p.code}</span>
                      {role !== "DIRECTEUR_PROGRAMME" && (
                        <Badge variant={p.estPorteur ? "secondary" : "outline"}>
                          {p.estPorteur ? "Porteur" : "Membre"}
                        </Badge>
                      )}
                    </div>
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
