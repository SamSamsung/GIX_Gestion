import type { Metadata } from "next";
import { Diamond, Lock, Plus } from "lucide-react";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { droitsSurProjet, projetAutorise } from "@/server/services/projet/acces";
import { obtenirPlanning } from "@/server/services/projet/planning";
import { actionCreerJalon, actionCreerLot, actionCreerTache, actionModifierJalon, actionSupprimerJalon } from "../../actions";
import { BoutonAction, Champ, Formulaire } from "@/components/formulaire";
import { ChampsTache } from "@/components/projet/champs-tache";
import { Gantt } from "@/components/projet/gantt";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Planning" };

export default async function PagePlanning({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("planning.lire");
  const { id } = await params;
  const projet = await ouAccesRefuse(() => projetAutorise(session, id, "planning.lire"));
  const droits = droitsSurProjet(session, projet);
  const p = await obtenirPlanning(session, id);
  const peutModifier = droits["planning.modifier"];

  return (
    <div className="flex flex-col gap-6">
      {peutModifier && (
        <div className="grid gap-3 lg:grid-cols-3">
          <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter une tâche</span>} className="lg:col-span-3">
            {p.lots.length === 0 ? (
              <p className="text-sm text-muted-foreground">Créez d&apos;abord un lot.</p>
            ) : (
              <Formulaire action={actionCreerTache} libelle="Créer la tâche" reinitialiser champsCaches={{ projetId: id }}>
                <ChampsTache lots={p.lots} membres={p.membres} />
              </Formulaire>
            )}
          </Repli>
          <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter un lot</span>}>
            <Formulaire action={actionCreerLot} libelle="Créer le lot" reinitialiser champsCaches={{ projetId: id }}>
              <Champ id="lot-nom" libelle="Nom du lot">
                <Input id="lot-nom" name="nom" required minLength={2} />
              </Champ>
              <Champ id="lot-resp" libelle="Responsable" optionnel>
                <Select id="lot-resp" name="responsableId" defaultValue="">
                  <option value="">—</option>
                  {p.membres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
                </Select>
              </Champ>
            </Formulaire>
          </Repli>
          <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter un jalon</span>} className="lg:col-span-2">
            <Formulaire action={actionCreerJalon} libelle="Créer le jalon" reinitialiser champsCaches={{ projetId: id }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Champ id="jal-nom" libelle="Nom">
                  <Input id="jal-nom" name="nom" required minLength={2} />
                </Champ>
                <Champ id="jal-date" libelle="Date prévue">
                  <Input id="jal-date" name="datePrevue" type="date" required />
                </Champ>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="estCle" className="accent-primary" /> Jalon clé
                <span className="text-xs text-muted-foreground">(sa date sera figée à la validation du Cadrage)</span>
              </label>
            </Formulaire>
          </Repli>
        </div>
      )}

      <Gantt planning={p} lienTache={peutModifier ? (t) => `/projets/${id}/planning/taches/${t}` : undefined} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Jalons</CardTitle>
          {p.referenceFigee && (
            <p className="text-sm text-muted-foreground">
              La référence est figée : la date prévue des jalons clés ne change que par une demande de changement.
            </p>
          )}
        </CardHeader>
        <CardContent>
          {p.jalons.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun jalon.</p>
          ) : (
            <ul className="divide-y">
              {p.jalons.map((j) => (
                <li key={j.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <Diamond className={j.estCle ? "size-4 fill-primary text-primary" : "size-4 text-muted-foreground"} aria-hidden />
                      {j.nom}
                      {j.estCle && <Badge variant="secondary">Clé</Badge>}
                      {j.verrouille && <Lock className="size-3.5 text-muted-foreground" aria-label="Date verrouillée" />}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      Prévu le {formaterDate(j.datePrevue)}
                      {j.dateReelle && <span className="text-emerald-700"> · atteint le {formaterDate(j.dateReelle)}</span>}
                    </span>
                  </div>
                  {peutModifier && (
                    <Repli titre="Modifier" className="mt-2">
                      <Formulaire action={actionModifierJalon} libelle="Enregistrer" taille="sm" champsCaches={{ projetId: id, jalonId: j.id }}
                        pied={!j.verrouille && <BoutonAction action={actionSupprimerJalon} champs={{ projetId: id, jalonId: j.id }} libelle="Supprimer" variante="ghost" confirmation="Supprimer ce jalon ?" />}>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Champ id={`jn-${j.id}`} libelle="Nom">
                            <Input id={`jn-${j.id}`} name="nom" defaultValue={j.nom} required />
                          </Champ>
                          <Champ id={`jp-${j.id}`} libelle="Date prévue" aide={j.verrouille ? "Verrouillée (référence)" : undefined}>
                            <Input id={`jp-${j.id}`} name="datePrevue" type="date" defaultValue={j.datePrevue} readOnly={j.verrouille} required />
                          </Champ>
                          <Champ id={`jr-${j.id}`} libelle="Date réelle (atteint)" optionnel>
                            <Input id={`jr-${j.id}`} name="dateReelle" type="date" defaultValue={j.dateReelle ?? ""} />
                          </Champ>
                        </div>
                        {j.verrouille ? (
                          <input type="hidden" name="estCle" value="on" />
                        ) : (
                          <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" name="estCle" defaultChecked={j.estCle} className="accent-primary" /> Jalon clé
                          </label>
                        )}
                      </Formulaire>
                    </Repli>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
