import Link from "next/link";
import type { ArbitrageVue } from "@/server/services/macro";
import { actionDeciderArbitrage } from "@/app/(app)/macro/actions";
import { Champ, Formulaire } from "@/components/formulaire";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";
import { formaterDate } from "@/lib/utils";

type OptionsArbitrage = { id: string; nom: string; projets: { id: string; nom: string; statut: string }[] }[];

export function FormulairesArbitrage({ options }: { options: OptionsArbitrage }) {
  return (
    <div className="flex flex-col gap-3">
      {options.map((pg) => (
        <Repli key={pg.id} titre={`Nouvel arbitrage · ${pg.nom}`}>
          <Formulaire action={actionDeciderArbitrage} libelle="Enregistrer la décision" reinitialiser champsCaches={{ programmeId: pg.id }}>
            <Champ id={`a-sujet-${pg.id}`} libelle="Sujet">
              <Input id={`a-sujet-${pg.id}`} name="sujet" required minLength={5} placeholder="Ex. : priorisation des ressources Data au T1" />
            </Champ>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Projets concernés <span className="font-normal text-muted-foreground">(facultatif)</span></legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {pg.projets.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="projetIds" value={p.id} className="size-4 accent-primary" />
                    {p.nom}
                    {p.statut === "SUSPENDU" && <span className="text-xs text-muted-foreground">(suspendu)</span>}
                  </label>
                ))}
              </div>
            </fieldset>
            <Champ id={`a-options-${pg.id}`} libelle="Options étudiées" optionnel>
              <Textarea id={`a-options-${pg.id}`} name="options" className="min-h-16" />
            </Champ>
            <Champ id={`a-decision-${pg.id}`} libelle="Décision et justification">
              <Textarea id={`a-decision-${pg.id}`} name="decision" required minLength={10} />
            </Champ>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Effet sur le projet</legend>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="radio" name="effet" value="AUCUN" defaultChecked className="accent-primary" /> Aucun</label>
                <label className="flex items-center gap-2"><input type="radio" name="effet" value="SUSPENDRE" className="accent-primary" /> Suspendre le projet</label>
                <label className="flex items-center gap-2"><input type="radio" name="effet" value="REACTIVER" className="accent-primary" /> Réactiver le projet</label>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Suspendre ou réactiver exige un seul projet coché. Un projet suspendu passe en lecture seule.</p>
            </fieldset>
          </Formulaire>
        </Repli>
      ))}
    </div>
  );
}

export function HistoriqueArbitrages({ arbitrages }: { arbitrages: ArbitrageVue[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Arbitrages rendus ({arbitrages.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {arbitrages.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun arbitrage.</p>
        ) : (
          <ul className="divide-y">
            {arbitrages.map((a) => (
              <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{a.sujet}</p>
                  <p className="text-xs text-muted-foreground">{formaterDate(a.decideLe)} · {a.decideur} · {a.programme}</p>
                </div>
                {a.projets.length > 0 && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Projets :{" "}
                    {a.projets.map((p, i) => (
                      <span key={p.id}>{i > 0 && ", "}<Link href={`/projets/${p.id}`} className="hover:underline">{p.nom}</Link></span>
                    ))}
                  </p>
                )}
                {a.options && <p className="mt-1 text-sm text-muted-foreground"><span className="font-medium text-foreground">Options :</span> {a.options}</p>}
                <p className="mt-1 text-sm"><span className="font-medium">Décision :</span> {a.decision}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
