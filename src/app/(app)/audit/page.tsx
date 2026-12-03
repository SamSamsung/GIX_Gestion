import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { exigerPermission } from "@/server/access/session";
import { consulterJournal, TAILLE_PAGE_AUDIT } from "@/server/services/journal";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Journal d'audit" };

const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Paris" });
const LIBELLE_ROLE: Record<string, string> = { MEMBRE_CELLULE: "Membre", PORTEUR_PROJET: "Porteur", DIRECTEUR_PROGRAMME: "Directeur", ADMIN: "Admin" };

function Valeurs({ v }: { v: Record<string, unknown> | null }) {
  if (!v || Object.keys(v).length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <dl className="flex flex-col gap-0.5">
      {Object.entries(v).map(([k, x]) => (
        <div key={k} className="flex gap-1">
          <dt className="text-muted-foreground">{k} :</dt>
          <dd className="break-all">{typeof x === "string" ? x : JSON.stringify(x)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function PageAudit({ searchParams }: { searchParams: Promise<{ projet?: string; action?: string; page?: string }> }) {
  const session = await exigerPermission("audit.lire");
  const sp = await searchParams;
  const page = Number(sp.page) || 1;
  const j = await consulterJournal(session, { projetId: sp.projet || null, action: sp.action || null, page });
  const pages = Math.max(1, Math.ceil(j.total / TAILLE_PAGE_AUDIT));
  const lien = (p: number) => `/audit?${new URLSearchParams({ ...(sp.projet ? { projet: sp.projet } : {}), ...(sp.action ? { action: sp.action } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader titre="Journal d'audit" description="Historique immuable des actions de votre périmètre : qui, quoi, quand, avant / après." />
      {j.integrite.integre ? (
        <Alert variant="succes" className="mb-4">
          <ShieldCheck aria-hidden />
          <p>Intégrité vérifiée : les {j.integrite.nombre} événements du journal forment une chaîne non altérée (empreintes SHA-256 chaînées).</p>
        </Alert>
      ) : (
        <Alert variant="erreur" className="mb-4">
          <ShieldAlert aria-hidden />
          <p>Altération détectée à partir de l&apos;événement {j.integrite.premierEvenementCorrompu}. Prévenez immédiatement l&apos;administrateur et la sécurité.</p>
        </Alert>
      )}
      <form className="mb-4 flex flex-wrap items-end gap-3" method="get">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="a-projet">Projet</Label>
          <Select id="a-projet" name="projet" defaultValue={sp.projet ?? ""} className="min-w-64">
            <option value="">Tous les projets du périmètre</option>
            {j.projets.map((p) => <option key={p.id} value={p.id}>{p.libelle}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="a-action">Action</Label>
          <Select id="a-action" name="action" defaultValue={sp.action ?? ""} className="min-w-56">
            <option value="">Toutes</option>
            {j.actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
        </div>
        <Button type="submit" variant="outline">Filtrer</Button>
      </form>
      <Card className="py-0">
        {j.lignes.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Aucun événement.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Quand</TableHead>
                <TableHead>Qui</TableHead>
                <TableHead>Quoi</TableHead>
                <TableHead>Avant</TableHead>
                <TableHead>Après</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {j.lignes.map((l) => (
                <TableRow key={l.id} className="align-top text-xs">
                  <TableCell className="whitespace-nowrap">{fmt.format(new Date(l.horodatage))}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {l.acteur}
                    <span className="block text-muted-foreground">{LIBELLE_ROLE[l.acteurRole] ?? l.acteurRole}</span>
                  </TableCell>
                  <TableCell>
                    <code className="font-medium">{l.action}</code>
                    <span className="block text-muted-foreground">{l.entiteType} {l.entiteId}</span>
                    {l.projet && <Link href={`/projets/${l.projet.id}`} className="block text-primary hover:underline">{l.projet.code} · {l.projet.nom}</Link>}
                  </TableCell>
                  <TableCell className="max-w-72"><Valeurs v={l.avant} /></TableCell>
                  <TableCell className="max-w-72"><Valeurs v={l.apres} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
          <span className="text-muted-foreground">Page {page} sur {pages} · {j.total} événement(s)</span>
          <span className="flex gap-2">
            {page > 1 && <Button asChild variant="outline" size="sm"><Link href={lien(page - 1)}>Précédent</Link></Button>}
            {page < pages && <Button asChild variant="outline" size="sm"><Link href={lien(page + 1)}>Suivant</Link></Button>}
          </span>
        </nav>
      )}
    </>
  );
}
