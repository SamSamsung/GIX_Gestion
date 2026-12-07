"use client";

import { soumettreSans } from "@/lib/soumission";
import { useActionState, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { ETAT_INITIAL, type EtatAction } from "@/lib/etat-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { RetourAction } from "@/components/retour-action";
import { cn } from "@/lib/utils";

interface Options {
  modeles: { id: string; nom: string; description: string; lots: string[]; jalons: string[]; livrables: string[] }[];
  programmes: { id: string; nom: string; portefeuille: string }[];
  celluleImposee: { id: string; libelle: string } | null;
  peutChoisirSuiveur: boolean;
  suiveurParDefaut: { id: string; nom: string } | null;
  cellules: { id: string; libelle: string; suiveurs: { id: string; nom: string }[] }[];
  porteurs: { id: string; nom: string }[];
}

const ETAPES = ["Modèle", "Rattachement", "Informations", "Récapitulatif"] as const;

/**
 * Assistant de création de projet : une décision par écran, étape courante et
 * suivante toujours visibles. Seule voie de création : un modèle standardisé.
 */
export function AssistantCreation({ options, action }: { options: Options; action: (e: EtatAction, f: FormData) => Promise<EtatAction> }) {
  const [etape, setEtape] = useState(0);
  const [etat, envoyer, enCours] = useActionState(action, ETAT_INITIAL);
  const cellInit = options.celluleImposee?.id ?? "";
  const cellObjInit = options.cellules.find((c) => c.id === cellInit);
  const [v, setV] = useState({
    modeleId: options.modeles.length === 1 ? options.modeles[0]!.id : "",
    programmeId: options.programmes.length === 1 ? options.programmes[0]!.id : "",
    celluleId: cellInit,
    suiveurId: options.suiveurParDefaut?.id ?? cellObjInit?.suiveurs[0]?.id ?? "",
    porteurId: "",
    nom: "",
    description: "",
    objectifs: "",
    beneficiaires: "",
  });
  const maj = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  const modele = options.modeles.find((m) => m.id === v.modeleId);
  const programme = options.programmes.find((p) => p.id === v.programmeId);
  const cellule = options.cellules.find((c) => c.id === v.celluleId);
  const suiveur = cellule?.suiveurs.find((p) => p.id === v.suiveurId);
  const porteur = options.porteurs.find((p) => p.id === v.porteurId);

  const manque: string[][] = [
    modele ? [] : ["un modèle de projet"],
    [
      ...(options.celluleImposee ? [] : cellule ? [] : ["la cellule"]),
      ...(options.peutChoisirSuiveur && !suiveur ? ["le suiveur de projet"] : []),
    ],
    [
      ...(v.nom.trim().length >= 3 ? [] : ["le nom (3 caractères minimum)"]),
      ...(v.objectifs.trim().length >= 10 ? [] : ["les objectifs (10 caractères minimum)"]),
      ...(v.beneficiaires.trim().length >= 3 ? [] : ["les bénéficiaires"]),
    ],
    [],
  ];
  const bloquant = manque[etape]!;

  if (options.modeles.length === 0) {
    return <Alert variant="erreur"><p>Aucun modèle de projet actif. Contactez votre chef de département.</p></Alert>;
  }

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap gap-2" aria-label="Étapes de création">
        {ETAPES.map((e, i) => (
          <li
            key={e}
            aria-current={i === etape ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1 text-sm",
              i === etape ? "border-primary bg-primary text-primary-foreground" : i < etape ? "border-emerald-600 text-emerald-700" : "text-muted-foreground",
            )}
          >
            <span className="flex size-5 items-center justify-center rounded-full bg-background/20 text-xs font-semibold">
              {i < etape ? <Check className="size-3.5" aria-hidden /> : i + 1}
            </span>
            {e}
          </li>
        ))}
      </ol>

      <Card>
        <CardHeader>
          <CardTitle>
            Étape {etape + 1} sur {ETAPES.length} · {ETAPES[etape]}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {etape === 0 && (
            <fieldset className="grid gap-3 md:grid-cols-2">
              <legend className="sr-only">Modèle de projet</legend>
              {options.modeles.map((m) => (
                <label key={m.id} className="cursor-pointer rounded-lg border p-4 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                  <input type="radio" name="modele" value={m.id} checked={v.modeleId === m.id} onChange={maj("modeleId")} className="sr-only" />
                  <span className="font-medium">{m.nom}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{m.description}</span>
                  <span className="mt-2 block text-xs text-muted-foreground">
                    {m.lots.length} lots · {m.jalons.length} jalons · {m.livrables.length} livrables exigés
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          {etape === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="c-prog">Programme <span className="font-normal text-muted-foreground">(facultatif)</span></Label>
                <Select id="c-prog" value={v.programmeId} onChange={maj("programmeId")}>
                  <option value="">— Hors programme —</option>
                  {options.programmes.map((p) => <option key={p.id} value={p.id}>{p.nom} ({p.portefeuille})</option>)}
                </Select>
              </div>
              {options.celluleImposee ? (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  Le projet appartiendra à votre cellule <strong className="text-foreground">{options.celluleImposee.libelle}</strong>.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="c-cel">Cellule</Label>
                  <Select id="c-cel" value={v.celluleId} onChange={(e) => {
                    const c = options.cellules.find((x) => x.id === e.target.value);
                    setV((x) => ({ ...x, celluleId: e.target.value, suiveurId: c?.suiveurs[0]?.id ?? "" }));
                  }}>
                    <option value="">— Choisir —</option>
                    {options.cellules.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
                  </Select>
                </div>
              )}
              {options.peutChoisirSuiveur ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="c-suiv">Suiveur de projet</Label>
                  <Select id="c-suiv" value={v.suiveurId} onChange={maj("suiveurId")} disabled={!cellule}>
                    <option value="">{cellule ? (cellule.suiveurs.length ? "— Choisir —" : "Aucun membre dans cette cellule") : "Choisissez d'abord la cellule"}</option>
                    {cellule?.suiveurs.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
                  </Select>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  Suiveur de projet : <strong className="text-foreground">{options.suiveurParDefaut?.nom ?? "désigné par le chef de cellule"}</strong>{" "}
                  <span className="text-xs">(modifiable par le chef de cellule)</span>.
                </p>
              )}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="c-port">Porteur de projet (opérateur demandeur) <span className="font-normal text-muted-foreground">(facultatif)</span></Label>
                <Select id="c-port" value={v.porteurId} onChange={maj("porteurId")}>
                  <option value="">— Moi-même (créateur du projet, devient porteur) —</option>
                  {options.porteurs.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
                </Select>
              </div>
            </div>
          )}

          {etape === 2 && (
            <div className="grid gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="c-nom">Nom du projet</Label>
                <Input id="c-nom" value={v.nom} onChange={maj("nom")} maxLength={120} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="c-desc">Description <span className="font-normal text-muted-foreground">(facultatif)</span></Label>
                <Textarea id="c-desc" value={v.description} onChange={maj("description")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="c-obj">Objectifs</Label>
                <Textarea id="c-obj" value={v.objectifs} onChange={maj("objectifs")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="c-ben">Bénéficiaires</Label>
                <Input id="c-ben" value={v.beneficiaires} onChange={maj("beneficiaires")} />
              </div>
            </div>
          )}

          {etape === 3 && modele && (
            <form onSubmit={soumettreSans(envoyer)} className="flex flex-col gap-4">
              {Object.entries(v).map(([k, val]) => <input key={k} type="hidden" name={k} value={val} />)}
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[12rem_1fr]">
                <dt className="text-muted-foreground">Modèle</dt><dd>{modele.nom}</dd>
                <dt className="text-muted-foreground">Programme</dt><dd>{programme?.nom ?? "Hors programme"}</dd>
                <dt className="text-muted-foreground">Cellule</dt><dd>{options.celluleImposee?.libelle ?? cellule?.libelle}</dd>
                <dt className="text-muted-foreground">Suiveur de projet</dt>
                <dd>{options.peutChoisirSuiveur ? suiveur?.nom : (options.suiveurParDefaut?.nom ?? "Désigné par le chef de cellule")}</dd>
                <dt className="text-muted-foreground">Porteur de projet</dt><dd>{porteur?.nom ?? "Moi-même (créateur)"}</dd>
                <dt className="text-muted-foreground">Nom</dt><dd className="font-medium">{v.nom}</dd>
                <dt className="text-muted-foreground">Objectifs</dt><dd className="whitespace-pre-line">{v.objectifs}</dd>
                <dt className="text-muted-foreground">Bénéficiaires</dt><dd>{v.beneficiaires}</dd>
              </dl>
              <div className="rounded-md bg-muted/50 p-3 text-sm">
                <p className="font-medium">Le modèle créera automatiquement :</p>
                <ul className="mt-1 list-inside list-disc text-muted-foreground">
                  <li>Lots : {modele.lots.join(", ")}</li>
                  <li>Jalons : {modele.jalons.join(", ")}</li>
                  <li>Livrables attendus : {modele.livrables.join(", ")}</li>
                </ul>
                <p className="mt-2 text-muted-foreground">
                  Une fois créé, le porteur de projet pourra rédiger et soumettre la <strong>STB</strong> dans l&apos;onglet <strong>Parcours &amp; Frise</strong>.
                </p>
              </div>
              <RetourAction etat={etat} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => setEtape(2)}>
                  <ChevronLeft aria-hidden /> Précédent
                </Button>
                <Button type="submit" disabled={enCours}>{enCours ? "Création…" : "Créer le projet"}</Button>
              </div>
            </form>
          )}

          {etape < 3 && (
            <>
              {bloquant.length > 0 && (
                <p className="text-sm text-muted-foreground" role="status">
                  Pour continuer, il manque : {bloquant.join(", ")}.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {etape > 0 && (
                  <Button type="button" variant="outline" onClick={() => setEtape(etape - 1)}>
                    <ChevronLeft aria-hidden /> Précédent
                  </Button>
                )}
                <Button type="button" disabled={bloquant.length > 0} onClick={() => setEtape(etape + 1)}>
                  Suivant : {ETAPES[etape + 1]} <ChevronRight aria-hidden />
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
