import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { LIBELLE_NIVEAU, niveauCriticite, StatutRisque, type Niveau } from "@/domain";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { droitsSurProjet, projetAutorise } from "@/server/services/projet/acces";
import { obtenirRisques, type RisqueVue } from "@/server/services/projet/risques";
import { actionCreerAction, actionCreerRisque, actionModifierRisque, actionStatutAction } from "../../actions";
import { BoutonAction, Champ, Formulaire } from "@/components/formulaire";
import { MatriceRisques } from "@/components/projet/matrice-risques";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";
import { formaterDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Risques et actions" };

const NIVEAUX: Niveau[] = [1, 2, 3, 4];
const LIBELLE_STATUT_RISQUE = { OUVERT: "Ouvert", EN_TRAITEMENT: "En traitement", CLOS: "Clos" } as const;
const LIBELLE_STATUT_ACTION = { A_FAIRE: "À faire", EN_COURS: "En cours", FAITE: "Faite", ANNULEE: "Annulée" } as const;

function ChampsRisque({ prefixe, personnes, r }: { prefixe: string; personnes: { id: string; nom: string }[]; r?: RisqueVue }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Champ id={`${prefixe}-titre`} libelle="Risque" className="sm:col-span-2">
        <Input id={`${prefixe}-titre`} name="titre" required minLength={3} defaultValue={r?.titre} />
      </Champ>
      <Champ id={`${prefixe}-p`} libelle="Probabilité">
        <Select id={`${prefixe}-p`} name="probabilite" defaultValue={r?.probabilite ?? 2}>
          {NIVEAUX.map((n) => <option key={n} value={n}>{n} · {LIBELLE_NIVEAU[n]}</option>)}
        </Select>
      </Champ>
      <Champ id={`${prefixe}-i`} libelle="Impact">
        <Select id={`${prefixe}-i`} name="impact" defaultValue={r?.impact ?? 2}>
          {NIVEAUX.map((n) => <option key={n} value={n}>{n} · {LIBELLE_NIVEAU[n]}</option>)}
        </Select>
      </Champ>
      <Champ id={`${prefixe}-prop`} libelle="Propriétaire">
        <Select id={`${prefixe}-prop`} name="proprietaireId" defaultValue={r?.proprietaireId}>
          {personnes.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </Select>
      </Champ>
      {r && (
        <Champ id={`${prefixe}-st`} libelle="Statut">
          <Select id={`${prefixe}-st`} name="statut" defaultValue={r.statut}>
            {Object.values(StatutRisque).map((s) => <option key={s} value={s}>{LIBELLE_STATUT_RISQUE[s]}</option>)}
          </Select>
        </Champ>
      )}
      <Champ id={`${prefixe}-d`} libelle="Description" optionnel className="sm:col-span-2">
        <Textarea id={`${prefixe}-d`} name="description" className="min-h-16" defaultValue={r?.description} />
      </Champ>
    </div>
  );
}

function ListeActions({ actions, id, peut }: { actions: RisqueVue["actions"]; id: string; peut: boolean }) {
  if (actions.length === 0) return null;
  return (
      <ul className="mt-2 flex flex-col gap-1.5">
        {actions.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm">
            <span>
              {a.titre}
              <span className="block text-xs text-muted-foreground">
                {a.responsable} · échéance{" "}
                <span className={a.enRetard ? "font-medium text-red-700" : ""}>{formaterDate(a.echeance)}{a.enRetard && " (en retard)"}</span>
              </span>
            </span>
            <span className="flex items-center gap-2">
              <Badge variant={a.statut === "FAITE" ? "success" : a.statut === "ANNULEE" ? "outline" : "secondary"}>{LIBELLE_STATUT_ACTION[a.statut]}</Badge>
              {peut && a.statut === "A_FAIRE" && <BoutonAction action={actionStatutAction} champs={{ projetId: id, actionId: a.id, statut: "EN_COURS" }} libelle="Démarrer" />}
              {peut && (a.statut === "A_FAIRE" || a.statut === "EN_COURS") && (
                <>
                  <BoutonAction action={actionStatutAction} champs={{ projetId: id, actionId: a.id, statut: "FAITE" }} libelle="Faite" />
                  <BoutonAction action={actionStatutAction} champs={{ projetId: id, actionId: a.id, statut: "ANNULEE" }} libelle="Annuler" variante="ghost" />
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
  );
}

function FormAction({ risqueId, id, personnes }: { risqueId: string | null; id: string; personnes: { id: string; nom: string }[] }) {
  return (
    <Formulaire action={actionCreerAction} libelle="Ajouter l'action" taille="sm" reinitialiser champsCaches={{ projetId: id, risqueId: risqueId ?? "" }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input name="titre" placeholder="Action" aria-label="Action" required minLength={3} />
        <Select name="responsableId" aria-label="Responsable">
          {personnes.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </Select>
        <Input name="echeance" type="date" aria-label="Échéance" required />
      </div>
    </Formulaire>
  );
}

export default async function PageRisques({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("risque.lire");
  const { id } = await params;
  const projet = await ouAccesRefuse(() => projetAutorise(session, id, "risque.lire"));
  const peut = droitsSurProjet(session, projet)["risque.gerer"];
  const { risques, actionsLibres, personnes } = await obtenirRisques(session, id);
  const ouverts = risques.filter((r) => r.statut !== "CLOS");

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-3">
          {peut && (
            <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter un risque</span>}>
              <Formulaire action={actionCreerRisque} libelle="Ajouter au registre" reinitialiser champsCaches={{ projetId: id }}>
                <ChampsRisque prefixe="nr" personnes={personnes} />
              </Formulaire>
            </Repli>
          )}
          {peut && (
            <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter une action (hors risque)</span>}>
              <FormAction risqueId={null} id={id} personnes={personnes} />
            </Repli>
          )}
        </div>
        <Card className="py-4">
          <CardContent>
            <MatriceRisques risques={ouverts} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registre des risques ({risques.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {risques.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun risque identifié. Au moins un risque est exigé pour sortir du Cadrage.</p>
          ) : (
            <ul className="divide-y">
              {risques.map((r) => {
                const c = niveauCriticite(r.criticite);
                return (
                  <li key={r.id} className="py-4 first:pt-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className={r.statut === "CLOS" ? "font-medium text-muted-foreground line-through" : "font-medium"}>{r.titre}</p>
                        {r.description && <p className="mt-0.5 text-sm text-muted-foreground">{r.description}</p>}
                        <p className="mt-1 text-xs text-muted-foreground">
                          Propriétaire : {r.proprietaire} · P{r.probabilite} × I{r.impact}
                        </p>
                      </div>
                      <span className="flex gap-2">
                        <Badge variant={c === "elevee" ? "danger" : c === "moyenne" ? "warning" : "success"}>Criticité {r.criticite}</Badge>
                        <Badge variant="outline">{LIBELLE_STATUT_RISQUE[r.statut]}</Badge>
                      </span>
                    </div>
                    <ListeActions actions={r.actions} id={id} peut={peut} />
                    {peut && r.statut !== "CLOS" && (
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        <Repli titre="Ajouter une action">
                          <FormAction risqueId={r.id} id={id} personnes={personnes} />
                        </Repli>
                        <Repli titre="Modifier le risque">
                          <Formulaire action={actionModifierRisque} libelle="Enregistrer" taille="sm" champsCaches={{ projetId: id, risqueId: r.id }}>
                            <ChampsRisque prefixe={`r-${r.id}`} personnes={personnes} r={r} />
                          </Formulaire>
                        </Repli>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {actionsLibres.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Actions hors risque</CardTitle>
          </CardHeader>
          <CardContent>
            <ListeActions actions={actionsLibres} id={id} peut={peut} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
