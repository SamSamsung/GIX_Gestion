import type { Metadata } from "next";
import Link from "next/link";
import { Lock, Plus } from "lucide-react";
import {
  LIBELLE_STATUT_ADMIN,
  LIBELLE_STATUT_ESSAIS,
  peutExercer,
  type ContexteUtilisateur,
} from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerProjetsVisibles, type ProjetResume } from "@/server/services/projets";
import { PageHeader } from "@/components/page-header";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { PhaseBadge } from "@/components/projet/phase-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Projets" };

function description({ role }: ContexteUtilisateur) {
  if (role === "CHEF_DEPARTEMENT") return "Tous les projets de l'entreprise.";
  if (role === "SERVICE_ADMINISTRATIF") return "Projets de l'entreprise (consultation administrative).";
  if (role === "PORTEUR_PROJET") return "Projets que vous avez demandés (consultation seule).";
  return "Retrouvez en priorité les projets que vous suivez, puis l'ensemble des projets de votre cellule.";
}

function TableauProjets({
  projets,
  estCellule,
  videMessage,
}: {
  projets: ProjetResume[];
  estCellule: boolean;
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
          <TableHead>Phase</TableHead>
          <TableHead className="hidden lg:table-cell">Branches parallèles</TableHead>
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
                <span>· {p.cellule.libelle}</span>
                {p.estSuiveur && <Badge variant="secondary">Suiveur</Badge>}
                {!p.estSuiveur && estCellule && <Badge variant="outline">Cellule</Badge>}
                {p.estPorteur && <Badge variant="outline">Porteur</Badge>}
              </div>
            </TableCell>
            <TableCell className="hidden md:table-cell">{p.programme ? p.programme.nom : "Hors programme"}</TableCell>
            <TableCell className="hidden md:table-cell">{p.suiveur.nom}</TableCell>
            <TableCell>
              <PhaseBadge phase={p.phase} />
            </TableCell>
            <TableCell className="hidden lg:table-cell">
              <div className="flex flex-col gap-1 text-xs">
                <span className="inline-flex items-center gap-1">
                  {p.parcours.acteEngagementSigne ? (
                    <Badge className="gap-1 border-emerald-800/30 bg-emerald-800 text-white hover:bg-emerald-800">
                      <Lock className="size-3" aria-hidden /> Engagé (non-retour)
                    </Badge>
                  ) : (
                    <Badge variant="outline">Admin : {LIBELLE_STATUT_ADMIN[p.parcours.statutAdmin]}</Badge>
                  )}
                </span>
                <span>
                  <Badge variant="outline">Essais : {LIBELLE_STATUT_ESSAIS[p.parcours.statutEssais]}</Badge>
                </span>
              </div>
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
  const peutCreer = peutExercer(session.contexte, "projet.creer");
  const estCellule = role === "MEMBRE_CELLULE" || role === "SUIVEUR_PROJET" || role === "CHEF_CELLULE";

  const mesProjetsSuivis = projets.filter((p) => p.estSuiveur);

  return (
    <>
      <PageHeader
        titre={
          role === "CHEF_DEPARTEMENT" || role === "SERVICE_ADMINISTRATIF"
            ? "Tous les projets"
            : estCellule
              ? "Tableau de bord des projets"
              : "Mes projets"
        }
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

      {estCellule ? (
        <div className="flex flex-col gap-6">
          <Card className="gap-0 py-0">
            <CardHeader className="border-b py-4">
              <CardTitle className="flex items-center gap-2 text-base">
                Mes projets (suiveur)
                <Badge variant="secondary">{mesProjetsSuivis.length}</Badge>
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Projets dont vous êtes le suiveur désigné (validation des étapes, livrables techniques et suivi rapproché).
              </p>
            </CardHeader>
            <CardContent className="p-0">
              <TableauProjets
                projets={mesProjetsSuivis}
                estCellule={estCellule}
                videMessage="Vous n'êtes actuellement désigné suiveur d'aucun projet."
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
                Ensemble des projets rattachés à votre cellule, sur lesquels vous pouvez collaborer même en l&apos;absence du suiveur.
              </p>
            </CardHeader>
            <CardContent className="p-0">
              <TableauProjets
                projets={projets}
                estCellule={estCellule}
                videMessage="Aucun projet actif dans votre cellule."
              />
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="py-0">
          <TableauProjets
            projets={projets}
            estCellule={false}
            videMessage="Aucun projet dans votre périmètre."
          />
        </Card>
      )}
    </>
  );
}
