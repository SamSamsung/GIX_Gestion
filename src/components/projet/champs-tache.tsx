import type { Id } from "@/domain";
import { Champ } from "@/components/formulaire";
import { Input, Select, Textarea } from "@/components/ui/input";

/** Champs communs création / modification d'une tâche. */
export function ChampsTache({
  lots,
  membres,
  valeurs,
  prefixe = "nt",
}: {
  lots: { id: Id; nom: string; code: string }[];
  membres: { id: Id; nom: string }[];
  valeurs?: { lotId: Id | null; titre: string; description: string; dateDebut: string | null; dateEcheance: string | null; chargeEstimeeHeures: number | null; assigneIds: Id[] };
  prefixe?: string;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Champ id={`${prefixe}-titre`} libelle="Titre" className="md:col-span-2">
        <Input id={`${prefixe}-titre`} name="titre" required minLength={3} maxLength={200} defaultValue={valeurs?.titre} />
      </Champ>
      <Champ id={`${prefixe}-lot`} libelle="Lot" optionnel>
        <Select id={`${prefixe}-lot`} name="lotId" defaultValue={valeurs?.lotId ?? ""}>
          <option value="">— Sans lot —</option>
          {lots.map((l) => (
            <option key={l.id} value={l.id}>
              {l.code} · {l.nom}
            </option>
          ))}
        </Select>
      </Champ>
      <Champ id={`${prefixe}-charge`} libelle="Charge estimée (heures)" optionnel>
        <Input id={`${prefixe}-charge`} name="chargeEstimeeHeures" type="number" min={0} step={0.5} defaultValue={valeurs?.chargeEstimeeHeures ?? ""} />
      </Champ>
      <Champ id={`${prefixe}-debut`} libelle="Début" optionnel>
        <Input id={`${prefixe}-debut`} name="dateDebut" type="date" defaultValue={valeurs?.dateDebut ?? ""} />
      </Champ>
      <Champ id={`${prefixe}-echeance`} libelle="Échéance" optionnel>
        <Input id={`${prefixe}-echeance`} name="dateEcheance" type="date" defaultValue={valeurs?.dateEcheance ?? ""} />
      </Champ>
      <fieldset className="md:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">Assignée à</legend>
        {membres.length === 0 ? (
          <p className="text-xs text-muted-foreground">Affectez d&apos;abord des personnes au projet (onglet Équipe).</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {membres.map((m) => (
              <label key={m.id} className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent">
                <input type="checkbox" name="assigneIds" value={m.id} defaultChecked={valeurs?.assigneIds.includes(m.id)} className="accent-primary" />
                {m.nom}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <Champ id={`${prefixe}-desc`} libelle="Description" optionnel className="md:col-span-2">
        <Textarea id={`${prefixe}-desc`} name="description" className="min-h-16" defaultValue={valeurs?.description} />
      </Champ>
    </div>
  );
}
