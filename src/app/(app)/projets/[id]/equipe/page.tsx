import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { TAUX_ALLOCATION_MAX } from "@/domain";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { droitsSurProjet, projetAutorise } from "@/server/services/projet/acces";
import { obtenirEquipe } from "@/server/services/projet/equipe";
import { actionAffecter, actionChangerSuiveur, actionModifierAffectation, actionRetirer } from "../../actions";
import { BoutonAction, Champ, Formulaire } from "@/components/formulaire";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Équipe" };

export default async function PageEquipe({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("ressource.lire");
  const { id } = await params;
  const projet = await ouAccesRefuse(() => projetAutorise(session, id, "ressource.lire"));
  const droits = droitsSurProjet(session, projet);
  const { suiveur, porteur, membres, candidats, candidatsSuiveur } = await obtenirEquipe(session, id);
  const peut = droits["ressource.affecter"];
  const peutChangerSuiveur = droits["projet.changerSuiveur"];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Suiveur du projet</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm">
              <span className="font-medium">{suiveur.nom}</span>{" "}
              <span className="text-muted-foreground">· {suiveur.cellule}</span>
            </p>
            {peutChangerSuiveur &&
              (candidatsSuiveur.length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucun autre membre actif dans cette cellule.</p>
              ) : (
                <Repli titre="Assigner / changer le suiveur du projet">
                  <Formulaire action={actionChangerSuiveur} libelle="Désigner comme suiveur" taille="sm" reinitialiser champsCaches={{ projetId: id }}>
                    <Champ id="chg-suiveur" libelle="Nouveau suiveur" aide={`Uniquement parmi les membres actifs de la cellule (${suiveur.cellule}).`}>
                      <Select id="chg-suiveur" name="suiveurId" required defaultValue="">
                        <option value="" disabled>Choisir…</option>
                        {candidatsSuiveur.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.role})</option>)}
                      </Select>
                    </Champ>
                  </Formulaire>
                </Repli>
              ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Porteur de projet (opérateur demandeur)</CardTitle>
          </CardHeader>
          <CardContent>
            {porteur ? (
              <p className="text-sm">
                <span className="font-medium">{porteur.nom}</span>{" "}
                <span className="text-muted-foreground">· vision en lecture seule sur le projet</span>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">Aucun porteur opérateur rattaché (projet interne).</p>
            )}
          </CardContent>
        </Card>
      </div>

      {peut && (
        <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Affecter une personne</span>}>
          {candidats.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tous les membres de cette cellule sont déjà affectés au projet.</p>
          ) : (
            <Formulaire action={actionAffecter} libelle="Affecter" reinitialiser champsCaches={{ projetId: id }}>
              <div className="grid gap-4 sm:grid-cols-3">
                <Champ id="aff-user" libelle="Personne">
                  <Select id="aff-user" name="utilisateurId" required defaultValue="">
                    <option value="" disabled>Choisir…</option>
                    {candidats.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.role})</option>)}
                  </Select>
                </Champ>
                <Champ id="aff-fonction" libelle="Fonction sur le projet">
                  <Input id="aff-fonction" name="fonction" required placeholder="Ex. : Développeuse" />
                </Champ>
                <Champ id="aff-taux" libelle="Taux d'allocation (%)" aide={`Alerte au-delà de ${TAUX_ALLOCATION_MAX} % tous projets confondus.`}>
                  <Input id="aff-taux" name="tauxAllocation" type="number" min={5} max={100} step={5} defaultValue={50} required />
                </Champ>
              </div>
            </Formulaire>
          )}
        </Repli>
      )}
      <Card className="py-0">
        {membres.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Personne n&apos;est encore affecté à ce projet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Personne</TableHead>
                <TableHead>Fonction</TableHead>
                <TableHead className="text-right">Allocation</TableHead>
                <TableHead className="text-right">Charge totale</TableHead>
                <TableHead className="text-right">Tâches ouvertes</TableHead>
                <TableHead className="text-right">Temps (4 sem.)</TableHead>
                {peut && <TableHead><span className="sr-only">Actions</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {membres.map((m) => (
                <TableRow key={m.affectationId}>
                  <TableCell>
                    <p className="font-medium">{m.nom}</p>
                    <p className="text-xs text-muted-foreground">{m.cellule} · depuis le {formaterDate(m.depuis)}</p>
                  </TableCell>
                  <TableCell>{m.fonction}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.tauxAllocation} %</TableCell>
                  <TableCell className="text-right">
                    <Badge variant={m.chargeTotale > TAUX_ALLOCATION_MAX ? "danger" : "outline"}>
                      {m.chargeTotale} %{m.chargeTotale > TAUX_ALLOCATION_MAX && " · surallocation"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{m.tachesOuvertes}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.heures4Semaines.toLocaleString("fr-FR")} h</TableCell>
                  {peut && (
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end gap-2">
                        <Repli titre="Modifier" className="w-64 text-left">
                          <Formulaire action={actionModifierAffectation} libelle="Enregistrer" taille="sm" champsCaches={{ projetId: id, affectationId: m.affectationId }}>
                            <Champ id={`f-${m.affectationId}`} libelle="Fonction">
                              <Input id={`f-${m.affectationId}`} name="fonction" defaultValue={m.fonction} required />
                            </Champ>
                            <Champ id={`t-${m.affectationId}`} libelle="Allocation (%)">
                              <Input id={`t-${m.affectationId}`} name="tauxAllocation" type="number" min={5} max={100} step={5} defaultValue={m.tauxAllocation} required />
                            </Champ>
                          </Formulaire>
                        </Repli>
                        <BoutonAction action={actionRetirer} champs={{ projetId: id, affectationId: m.affectationId }} libelle="Retirer du projet" variante="ghost" confirmation={`Retirer ${m.nom} du projet ?`} />
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
