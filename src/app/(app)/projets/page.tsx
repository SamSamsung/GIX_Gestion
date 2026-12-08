import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { peutExercer, type ContexteUtilisateur } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerProjetsVisibles, type ProjetResume } from "@/server/services/projets";
import { PageHeader } from "@/components/page-header";
import { BadgesBranchesParalleles, BadgesTroncCommun } from "@/components/parcours/badges-parcours";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Projets" };

function description({ role }: ContexteUtilisateur) {
  if (role === "CHEF_DEPARTEMENT") return "Vue d'ensemble des projets en cours dans l'entreprise.";
  if (role === "SERVICE_ADMINISTRATIF") return "Suivi des dossiers administratifs et marchés associés aux projets.";
  if (role === "PORTEUR_PROJET") return "Les projets que vous avez demandés et leur avancement.";
  return "Retrouvez en haut les projets que vous suivez, puis tous les projets de votre cellule.";
}

function TableauProjets({
  projets,
  videMessage,
}: {
  projets: ProjetResume[];
  videMessage: string;
}) {
  if (projets.length === 0) {
    return <p className="p-6 text-center text-sm text-muted-foreground">{videMessage}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Projet</TableHead>
          <TableHead className="hidden md:table-cell">Programme</TableHead>
          <TableHead className="hidden md:table-cell">Suiveur</TableHead>
          <TableHead>Besoin &amp; CDC</TableHead>
          <TableHead className="hidden lg:table-cell">Administratif &amp; Essais</TableHead>
          <TableHead>État</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projets.map((p) => (
          <TableRow key={p.id}>
            <TableCell>
              <Link href={`/projets/${p.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
                {p.nom}
              </Link>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>{p.code}</span>
                <span>· {p.cellule.libelle}</span>
                {p.estSuiveur && <Badge variant="secondary">Suivi par vous</Badge>}
                {p.estPorteur && <Badge variant="outline">Votre demande</Badge>}
              </div>
            </TableCell>
            <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
              {p.programme ? p.programme.nom : "Hors programme"}
            </TableCell>
            <TableCell className="hidden text-sm md:table-cell">{p.suiveur.nom}</TableCell>
            <TableCell>
              <BadgesTroncCommun parcours={p.parcours} />
            </TableCell>
            <TableCell className="hidden lg:table-cell">
              <BadgesBranchesParalleles parcours={p.parcours} />
            </TableCell>
            <TableCell>
              <MeteoBadge meteo={p.meteo} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function PageProjets() {
  const session = await exigerPermission("projet.lire");
  const { role } = session.utilisateur;
  const projets = await listerProjetsVisibles(session);
  const peutCreerProjet = peutExercer(session.contexte, "stb.creer");
  const estCellule = role === "MEMBRE_CELLULE" || role === "SUIVEUR_PROJET" || role === "CHEF_CELLULE";

  const mesProjetsSuivis = projets.filter((p) => p.estSuiveur);

  return (
    <>
      <PageHeader
        titre={
          role === "CHEF_DEPARTEMENT" || role === "SERVICE_ADMINISTRATIF"
            ? "Tous les projets"
            : estCellule
              ? "Projets"
              : "Mes projets"
        }
        description={description(session.contexte)}
        actions={
          peutCreerProjet && (
            <Button asChild>
              <Link href="/projets/nouveau">
                <Plus /> Nouveau projet (STB)
              </Link>
            </Button>
          )
        }
      />

      {estCellule ? (
        <div className="flex flex-col gap-6">
          <Card className="gap-0 py-0">
            <CardHeader className="border-b py-4">
              <CardTitle className="flex items-center gap-2 text-base">
                Mes projets (suiveur)
                <Badge variant="secondary">{mesProjetsSuivis.length}</Badge>
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Les projets dont vous êtes le référent principal.
              </p>
            </CardHeader>
            <CardContent className="p-0">
              <TableauProjets
                projets={mesProjetsSuivis}
                videMessage="Vous ne suivez aucun projet directement pour le moment."
              />
            </CardContent>
          </Card>

          <Card className="gap-0 py-0">
            <CardHeader className="border-b py-4">
              <CardTitle className="flex items-center gap-2 text-base">
                Les projets de la cellule
                <Badge variant="outline">{projets.length}</Badge>
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Tous les dossiers suivis par votre cellule.
              </p>
            </CardHeader>
            <CardContent className="p-0">
              <TableauProjets
                projets={projets}
                videMessage="Aucun projet actif dans votre cellule."
              />
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="py-0">
          <TableauProjets
            projets={projets}
            videMessage="Aucun projet dans votre périmètre."
          />
        </Card>
      )}
    </>
  );
}
