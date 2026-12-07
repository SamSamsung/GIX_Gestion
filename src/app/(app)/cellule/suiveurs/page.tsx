import type { Metadata } from "next";
import Link from "next/link";
import { UserCheck } from "lucide-react";
import { exigerPermission } from "@/server/access/session";
import { listerProjetsPourAssignationSuiveurs } from "@/server/services/projet/equipe";
import { actionChangerSuiveur } from "@/app/(app)/projets/actions";
import { Formulaire } from "@/components/formulaire";
import { PageHeader } from "@/components/page-header";
import { BadgesParcoursCompact } from "@/components/parcours/badges-parcours";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Assigner les suiveurs" };

export default async function PageAssignerSuiveurs() {
  const session = await exigerPermission("projet.changerSuiveur");
  const projets = await listerProjetsPourAssignationSuiveurs(session);

  return (
    <>
      <PageHeader
        titre="Assigner les suiveurs de projet"
        description="Désignez, parmi les membres actifs de votre cellule, le suiveur responsable de valider les étapes et livrables de chaque projet."
      />
      <Card className="py-0">
        {projets.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Aucun projet dans votre périmètre.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Projet</TableHead>
                <TableHead className="hidden md:table-cell">Parcours</TableHead>
                <TableHead className="hidden md:table-cell">Porteur de projet</TableHead>
                <TableHead>Suiveur actuel</TableHead>
                <TableHead className="text-right">Désigner un suiveur</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projets.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link href={`/projets/${p.id}`} className="font-medium text-primary hover:underline">
                      {p.nom}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {p.code} · {p.cellule}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <BadgesParcoursCompact parcours={p.parcours} />
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {p.porteurNom ?? "—"}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                      <UserCheck className="size-4 text-primary" aria-hidden />
                      {p.suiveurNom}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    {p.statut !== "ACTIF" ? (
                      <span className="text-xs text-muted-foreground">Projet non actif</span>
                    ) : (
                      <Formulaire
                        action={actionChangerSuiveur}
                        libelle="Assigner"
                        taille="sm"
                        className="items-end"
                        champsCaches={{ projetId: p.id }}
                      >
                        <Select name="suiveurId" aria-label={`Suiveur pour ${p.nom}`} defaultValue={p.suiveurId} className="w-64">
                          {p.candidats.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nom} ({c.role})
                            </option>
                          ))}
                        </Select>
                      </Formulaire>
                    )}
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
