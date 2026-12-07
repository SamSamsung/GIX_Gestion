import type { Metadata } from "next";
import Link from "next/link";
import { Diamond, OctagonAlert } from "lucide-react";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { listerBlocagesOuverts } from "@/server/services/blocages";
import { droitsSurProjet, projetAutorise } from "@/server/services/projet/acces";
import { obtenirSynthese } from "@/server/services/projet/synthese";
import { actionResoudreBlocage } from "../actions";
import { Champ, Formulaire } from "@/components/formulaire";
import { Kpi } from "@/components/projet/kpi";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { formaterDate, formaterMontant } from "@/lib/utils";

export const metadata: Metadata = { title: "Synthèse du projet" };

export default async function PageSynthese({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cree?: string }> }) {
  const session = await exigerPermission("projet.lire");
  const [{ id }, { cree }] = await Promise.all([params, searchParams]);
  const projet = await ouAccesRefuse(() => projetAutorise(session, id, "projet.lire"));
  const droits = droitsSurProjet(session, projet);
  const [s, blocages] = await Promise.all([
    obtenirSynthese(session, id),
    droits["blocage.lire"] ? listerBlocagesOuverts(session, id) : Promise.resolve([]),
  ]);
  const pctBudget = s.budget?.total ? Math.round((s.budget.consomme / s.budget.total) * 100) : null;

  return (
    <div className="flex flex-col gap-6">
      {cree && (
        <Alert variant="succes">
          <p>
            Projet créé à partir du modèle. Complétez la fiche et rédigez la <strong>STB</strong> dans l&apos;onglet{" "}
            <strong>Parcours &amp; Frise</strong> pour lancer les branches administrative et d&apos;essais.
          </p>
        </Alert>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi libelle="Avancement (pondéré par la charge)" valeur={`${s.avancement} %`}>
          <Progress valeur={s.avancement} className="mt-1" />
        </Kpi>
        <Kpi
          libelle="Tâches"
          valeur={`${s.taches.terminees} / ${s.taches.total}`}
          detail={`${s.taches.enRetard} en retard · ${s.taches.bloquees} bloquée(s)`}
          alerte={s.taches.enRetard > 0}
        />
        {s.budget ? (
          <Kpi
            libelle="Budget consommé"
            valeur={pctBudget === null ? "—" : `${pctBudget} %`}
            detail={`${formaterMontant(s.budget.consomme)} sur ${formaterMontant(s.budget.total)}`}
            alerte={pctBudget !== null && pctBudget > s.avancement + 15}
          />
        ) : (
          <Kpi libelle="Temps saisi" valeur={`${s.heuresSaisies.toLocaleString("fr-FR")} h`} />
        )}
        <Kpi
          libelle="À traiter"
          valeur={(s.blocagesOuverts ?? 0) + (s.livrablesAValider ?? 0) + (s.actionsEnRetard ?? 0)}
          detail={[
            s.blocagesOuverts !== null && `${s.blocagesOuverts} blocage(s)`,
            s.livrablesAValider !== null && `${s.livrablesAValider} livrable(s) à valider`,
            s.actionsEnRetard !== null && `${s.actionsEnRetard} action(s) en retard`,
          ].filter(Boolean).join(" · ")}
          alerte={(s.blocagesOuverts ?? 0) > 0}
        />
      </div>

      {blocages.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-red-800">
              <OctagonAlert className="size-4" aria-hidden /> Blocages à lever ({blocages.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {blocages.map((b) => (
              <div key={b.id} className="grid gap-3 py-3 first:pt-0 md:grid-cols-2">
                <div>
                  <p className="font-medium">{b.tache}</p>
                  <p className="mt-1 text-sm">{b.description}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Signalé par {b.signalePar} le {formaterDate(b.creeLe)}
                  </p>
                </div>
                {droits["blocage.resoudre"] && (
                  <Formulaire action={actionResoudreBlocage} libelle="Marquer comme résolu" taille="sm" champsCaches={{ projetId: id, blocageId: b.id }}>
                    <Champ id={`res-${b.id}`} libelle="Comment le blocage a-t-il été levé ?">
                      <Textarea id={`res-${b.id}`} name="resolution" required minLength={5} className="min-h-16" />
                    </Champ>
                  </Formulaire>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Prochains jalons</CardTitle>
          </CardHeader>
          <CardContent>
            {s.prochainsJalons.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun jalon à venir.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {s.prochainsJalons.map((j) => (
                  <li key={j.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2">
                      <Diamond className={j.estCle ? "size-4 fill-primary text-primary" : "size-4 text-muted-foreground"} aria-hidden />
                      {j.nom}
                      {j.estCle && <Badge variant="secondary">Clé</Badge>}
                    </span>
                    <span className={j.enRetard ? "font-medium text-red-700" : "text-muted-foreground"}>
                      {j.enRetard && "Dépassé · "}
                      {formaterDate(j.datePrevue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {droits["planning.lire"] && (
              <Link href={`/projets/${id}/planning`} className="mt-3 inline-block text-sm text-primary hover:underline">
                Voir le planning
              </Link>
            )}
          </CardContent>
        </Card>
        {s.risquesEleves && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Risques de criticité élevée</CardTitle>
            </CardHeader>
            <CardContent>
              {s.risquesEleves.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun risque élevé ouvert.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {s.risquesEleves.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                      {r.titre}
                      <Badge variant="danger">Criticité {r.criticite}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={`/projets/${id}/risques`} className="mt-3 inline-block text-sm text-primary hover:underline">
                Voir le registre
              </Link>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fiche projet</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm md:grid-cols-2">
            {[
              ["Objectifs", projet.objectifs],
              ["Bénéficiaires", projet.beneficiaires],
              ["Périmètre", projet.perimetre],
              ["Hors périmètre", projet.horsPerimetre],
              ["Hypothèses et contraintes", projet.hypothesesContraintes],
              ["Dates", projet.dateDebut ? `du ${formaterDate(projet.dateDebut)} au ${formaterDate(projet.dateFin)}` : ""],
              ["Budget total", projet.budgetTotal !== null ? formaterMontant(projet.budgetTotal) : ""],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 whitespace-pre-line">{v || <span className="text-muted-foreground">Non renseigné</span>}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
