import type { Metadata } from "next";
import { CheckCircle2, CircleAlert, Plus } from "lucide-react";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { droitsSurProjet, projetAutorise } from "@/server/services/projet/acces";
import { obtenirBudget } from "@/server/services/projet/budget";
import { actionAjouterLigne, actionModifierLigne, actionSupprimerLigne } from "../../actions";
import { BoutonAction, Champ, Formulaire } from "@/components/formulaire";
import { Kpi } from "@/components/projet/kpi";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Repli } from "@/components/ui/repli";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formaterMontant } from "@/lib/utils";

export const metadata: Metadata = { title: "Budget" };

const euros = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function PageBudget({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("budget.lire");
  const { id } = await params;
  const projet = await ouAccesRefuse(() => projetAutorise(session, id, "budget.lire"));
  const peut = droitsSurProjet(session, projet)["budget.modifier"];
  const b = await obtenirBudget(session, id);
  const pct = b.budgetTotal ? Math.round((b.totalConsomme / b.budgetTotal) * 100) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi libelle="Budget total" valeur={formaterMontant(b.budgetTotal)} detail={b.referenceFigee ? "Référence validée (modifiable par demande de changement)" : "Défini dans la fiche projet"} />
        <Kpi libelle="Prévu (ventilé)" valeur={formaterMontant(b.totalPrevu)} />
        <Kpi libelle="Consommé" valeur={formaterMontant(b.totalConsomme)} alerte={pct !== null && pct > 100}>
          {pct !== null && <Progress valeur={pct} className="mt-1" libelle="Budget consommé" />}
        </Kpi>
        <Kpi libelle="Reste à consommer" valeur={formaterMontant((b.budgetTotal ?? b.totalPrevu) - b.totalConsomme)} detail={`${b.heuresSaisies.toLocaleString("fr-FR")} h saisies au total`} />
      </div>
      {b.budgetTotal !== null &&
        (b.ventile ? (
          <Alert variant="succes"><CheckCircle2 aria-hidden /><p>Le budget est entièrement ventilé (somme des lignes = budget total).</p></Alert>
        ) : (
          <Alert variant="attention"><CircleAlert aria-hidden /><p>Budget non ventilé : la somme des lignes prévues ({formaterMontant(b.totalPrevu)}) doit égaler le budget total ({formaterMontant(b.budgetTotal)}). C&apos;est exigé pour sortir de la Planification.</p></Alert>
        ))}
      {peut ? (
        <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter une ligne</span>}>
          <Formulaire action={actionAjouterLigne} libelle="Ajouter" reinitialiser champsCaches={{ projetId: id }}>
            <div className="grid gap-4 sm:grid-cols-4">
              <Champ id="bl-cat" libelle="Catégorie">
                <Select id="bl-cat" name="categorieId" required>
                  {b.categories.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
                </Select>
              </Champ>
              <Champ id="bl-lib" libelle="Libellé">
                <Input id="bl-lib" name="libelle" required />
              </Champ>
              <Champ id="bl-prevu" libelle="Prévu (€)">
                <Input id="bl-prevu" name="prevu" inputMode="decimal" required placeholder="0" />
              </Champ>
              <Champ id="bl-cons" libelle="Consommé (€)">
                <Input id="bl-cons" name="consomme" inputMode="decimal" defaultValue="0" required />
              </Champ>
            </div>
          </Formulaire>
        </Repli>
      ) : (
        projet.statut === "ACTIF" && (
          <p className="text-xs text-muted-foreground">
            Consultation seule : la modification du budget est réservée au suiveur du projet et au chef de cellule.
          </p>
        )
      )}
      <Card className="py-0">
        {b.lignes.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Aucune ligne budgétaire.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Catégorie</TableHead>
                <TableHead>Libellé</TableHead>
                <TableHead className="text-right">Prévu</TableHead>
                <TableHead className="text-right">Consommé</TableHead>
                <TableHead className="text-right">Écart</TableHead>
                {peut && <TableHead><span className="sr-only">Actions</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {b.lignes.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>{l.categorie}</TableCell>
                  <TableCell>{l.libelle}</TableCell>
                  <TableCell className="text-right tabular-nums">{formaterMontant(l.prevu)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formaterMontant(l.consomme)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${l.consomme > l.prevu ? "font-medium text-red-700" : ""}`}>{formaterMontant(l.prevu - l.consomme)}</TableCell>
                  {peut && (
                    <TableCell className="text-right">
                      <Repli titre="Modifier" className="ml-auto w-72 text-left">
                        <Formulaire action={actionModifierLigne} libelle="Enregistrer" taille="sm" champsCaches={{ projetId: id, ligneId: l.id }}
                          pied={l.consomme === 0 && <BoutonAction action={actionSupprimerLigne} champs={{ projetId: id, ligneId: l.id }} libelle="Supprimer" variante="ghost" confirmation="Supprimer cette ligne ?" />}>
                          <Input name="libelle" defaultValue={l.libelle} aria-label="Libellé" required />
                          <div className="grid grid-cols-2 gap-2">
                            <Input name="prevu" defaultValue={euros(l.prevu)} aria-label="Prévu en euros" inputMode="decimal" required />
                            <Input name="consomme" defaultValue={euros(l.consomme)} aria-label="Consommé en euros" inputMode="decimal" required />
                          </div>
                        </Formulaire>
                      </Repli>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              <TableRow className="bg-muted/40 font-medium hover:bg-muted/40">
                <TableCell colSpan={2}>Total</TableCell>
                <TableCell className="text-right tabular-nums">{formaterMontant(b.totalPrevu)}</TableCell>
                <TableCell className="text-right tabular-nums">{formaterMontant(b.totalConsomme)}</TableCell>
                <TableCell className="text-right tabular-nums">{formaterMontant(b.totalPrevu - b.totalConsomme)}</TableCell>
                {peut && <TableCell />}
              </TableRow>
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
