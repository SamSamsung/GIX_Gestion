"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Eraser, Info, Lock, Save, Send } from "lucide-react";
import {
  CATEGORIES_EVALUATION,
  type CategorieEvaluation,
  type CritereEvaluation,
  type EvaluationCellule,
} from "@/domain";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface FormulaireTestFeBase {
  nomProduit: string;
  criteres: CritereEvaluation[];
  evaluationCellule: EvaluationCellule;
  trigrammeInitial: string;
  observationsInitiales?: Record<string, string>;
  remarquesInitiales?: Partial<Record<CategorieEvaluation, string>>;
  modifiable?: boolean;
  enCours?: boolean;
}

interface FormulaireTestFeCelluleProps extends FormulaireTestFeBase {
  mode: "cellule";
  notesInitiales: Record<string, number | null>;
  onEnregistrerCellule: (donnees: {
    trigramme: string;
    notes: Record<string, number | null>;
    observations: Record<string, string>;
    remarquesParCategorie: Partial<Record<CategorieEvaluation, string>>;
  }) => void;
}

interface FormulaireTestFeOperateurProps extends FormulaireTestFeBase {
  mode: "operateur";
  notesInitiales: Record<string, number>;
  avisGeneralInitial?: string;
  pointsPositifsInitial?: string;
  pointsNegatifsInitial?: string;
  recommandeInitial?: boolean;
  dejaRepondu?: boolean;
  statutCampagne?: "NON_OUVERTE" | "OUVERTE" | "CLOTUREE";
  onSoumettreOperateur: (donnees: {
    trigramme: string;
    notes: Record<string, number>;
    observations: Record<string, string>;
    remarquesParCategorie: Partial<Record<CategorieEvaluation, string>>;
    avisGeneral: string;
    pointsPositifs: string;
    pointsNegatifs: string;
    recommande: boolean;
  }) => void;
}

export type FormulaireTestFeProps = FormulaireTestFeCelluleProps | FormulaireTestFeOperateurProps;

/**
 * Grille d'évaluation FE (sans colonne ITEM) utilisée à la fois par :
 *  - la cellule (`mode="cellule"`) : peut noter n'importe quel critère 1..5 ou effacer sa note ;
 *  - l'opérateur (`mode="operateur"`) : voit les critères déjà testés par la cellule en lecture seule
 *    et note uniquement les critères restants de 1 à 5.
 */
export function FormulaireTestFE(props: FormulaireTestFeProps) {
  const estCellule = props.mode === "cellule";
  const modifiable = props.modifiable ?? true;
  const estBloqueOperateur =
    props.mode === "operateur" && (!modifiable || props.statutCampagne !== "OUVERTE");

  const [trigramme, setTrigramme] = useState(props.trigrammeInitial);
  const [notes, setNotes] = useState<Record<string, number | null>>(() => ({
    ...props.notesInitiales,
  }));
  const [observations, setObservations] = useState<Record<string, string>>(() => ({
    ...(props.observationsInitiales ?? {}),
  }));
  const [remarquesParCategorie, setRemarquesParCategorie] = useState<Partial<Record<CategorieEvaluation, string>>>(
    () => ({ ...(props.remarquesInitiales ?? {}) }),
  );

  // Champs qualitatifs (mode opérateur uniquement)
  const [avisGeneral, setAvisGeneral] = useState(
    props.mode === "operateur" ? (props.avisGeneralInitial ?? "") : "",
  );
  const [pointsPositifs, setPointsPositifs] = useState(
    props.mode === "operateur" ? (props.pointsPositifsInitial ?? "") : "",
  );
  const [pointsNegatifs, setPointsNegatifs] = useState(
    props.mode === "operateur" ? (props.pointsNegatifsInitial ?? "") : "",
  );
  const [recommande, setRecommande] = useState(
    props.mode === "operateur" ? (props.recommandeInitial ?? true) : true,
  );
  const [erreurValidation, setErreurValidation] = useState<string | null>(null);

  const parCategorie = useMemo(
    () =>
      CATEGORIES_EVALUATION.map((cat) => ({
        ...cat,
        criteres: props.criteres.filter((c) => c.categorie === cat.id),
      })),
    [props.criteres],
  );

  const idsEvaluesCellule = useMemo(() => {
    const ids = new Set<string>();
    for (const [k, v] of Object.entries(props.evaluationCellule?.notes ?? {})) {
      if (typeof v === "number" && v >= 1 && v <= 5) ids.add(k);
    }
    return ids;
  }, [props.evaluationCellule]);

  const criteresRestantsOp = useMemo(
    () => props.criteres.filter((c) => !idsEvaluesCellule.has(c.id)),
    [props.criteres, idsEvaluesCellule],
  );

  const nbNotesCelluleActuel = useMemo(
    () => props.criteres.filter((c) => typeof notes[c.id] === "number").length,
    [props.criteres, notes],
  );

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    setErreurValidation(null);

    if (props.mode === "cellule") {
      props.onEnregistrerCellule({
        trigramme: trigramme.trim().toUpperCase(),
        notes,
        observations,
        remarquesParCategorie,
      });
      return;
    }

    const notesFinales: Record<string, number> = {};
    for (const c of criteresRestantsOp) {
      const val = notes[c.id];
      if (typeof val !== "number" || val < 1 || val > 5) {
        setErreurValidation(`Veuillez attribuer une note de 1 à 5 au critère « ${c.intitule} ».`);
        return;
      }
      notesFinales[c.id] = val;
    }

    props.onSoumettreOperateur({
      trigramme: trigramme.trim().toUpperCase(),
      notes: notesFinales,
      observations,
      remarquesParCategorie,
      avisGeneral,
      pointsPositifs,
      pointsNegatifs,
      recommande,
    });
  };

  if (props.criteres.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Aucun critère n&apos;a encore été défini dans le Programme d&apos;Évaluation (PE). Ajoutez des critères
          dans les 4 catégories (Installation, Ergonomie, Performance, Robustesse) avant de lancer les tests.
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={gererSoumission} className="flex flex-col gap-5">
      {/* En-tête identité évaluateur */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                {estCellule
                  ? `Grille de tests Cellule — ${props.nomProduit}`
                  : `Fiche d'évaluation Opérateur — ${props.nomProduit}`}
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {estCellule
                  ? "Les critères que vous notez ici seront automatiquement retirés du questionnaire des opérateurs."
                  : `${criteresRestantsOp.length} critère(s) à évaluer de 1 à 5 (${idsEvaluesCellule.size} critère(s) déjà testé(s) par la cellule).`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {estCellule ? (
                <Badge variant="secondary">
                  {nbNotesCelluleActuel} / {props.criteres.length} noté(s) par la cellule
                </Badge>
              ) : props.dejaRepondu ? (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="size-3" aria-hidden /> Réponse enregistrée
                </Badge>
              ) : null}
              <div className="flex items-center gap-1.5">
                <Label htmlFor="fe-trigramme" className="text-xs text-muted-foreground">
                  Trigramme
                </Label>
                <Input
                  id="fe-trigramme"
                  value={trigramme}
                  maxLength={6}
                  disabled={!modifiable || estBloqueOperateur}
                  onChange={(e) => setTrigramme(e.target.value.toUpperCase())}
                  className="h-8 w-20 text-center text-xs font-semibold uppercase"
                  placeholder="ABC"
                />
              </div>
            </div>
          </div>
        </CardHeader>
      </Card>

      {!estCellule && estBloqueOperateur && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950">
          <Lock className="size-4 shrink-0 text-amber-700" aria-hidden />
          <span>
            Cette campagne d&apos;évaluation n&apos;est pas ouverte actuellement. Vous pouvez consulter les résultats
            déjà saisis ci-dessous en lecture seule.
          </span>
        </div>
      )}

      {/* Les 4 catégories fixes de la Fiche d'Évaluation (ZERO colonne ITEM) */}
      {parCategorie.map((cat) => {
        if (cat.criteres.length === 0) return null;
        return (
          <Card key={cat.id} className="overflow-hidden">
            <CardHeader className="border-b bg-slate-50/80 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold text-slate-900">{cat.titreFe}</CardTitle>
                <span className="text-xs text-muted-foreground">{cat.criteres.length} critère(s)</span>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col divide-y p-0">
              {cat.criteres.map((crit) => {
                const noteCellule = props.evaluationCellule?.notes?.[crit.id] ?? null;
                const obsCellule = props.evaluationCellule?.observations?.[crit.id] ?? "";
                const estPrisEnChargeCellule = !estCellule && typeof noteCellule === "number";
                const noteActuelle = notes[crit.id] ?? null;
                const disabledLigne = !modifiable || estBloqueOperateur || estPrisEnChargeCellule;

                return (
                  <div
                    key={crit.id}
                    className={cn(
                      "grid gap-3 px-4 py-3 md:grid-cols-[1.35fr_auto_1fr] md:items-center",
                      estPrisEnChargeCellule && "bg-slate-50/90",
                    )}
                  >
                    {/* Colonne Critère (sans ITEM) */}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-slate-900">{crit.intitule}</p>
                        {estCellule ? (
                          typeof noteActuelle === "number" ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Évalué par la cellule (exclu pour opérateurs)
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px]">
                              À évaluer par les opérateurs
                            </Badge>
                          )
                        ) : estPrisEnChargeCellule ? (
                          <Badge variant="outline" className="gap-1 border-sky-300 bg-sky-50 text-[10px] text-sky-900">
                            <Info className="size-3" aria-hidden /> Testé par la cellule (non demandé)
                          </Badge>
                        ) : null}
                      </div>
                      {crit.methodologie && (
                        <p className="mt-0.5 text-xs text-muted-foreground">{crit.methodologie}</p>
                      )}
                    </div>

                    {/* Colonne Notes 1 à 5 */}
                    {estPrisEnChargeCellule ? (
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <span className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-900">
                          Note cellule : {noteCellule} / 5
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1" role="group" aria-label={`Note pour ${crit.intitule}`}>
                        {[1, 2, 3, 4, 5].map((n) => {
                          const actif = noteActuelle === n;
                          return (
                            <button
                              key={n}
                              type="button"
                              disabled={disabledLigne}
                              aria-pressed={actif}
                              onClick={() =>
                                setNotes((prev) => ({
                                  ...prev,
                                  [crit.id]: estCellule && actif ? null : n,
                                }))
                              }
                              className={cn(
                                "h-8 w-8 rounded-md border text-xs font-semibold transition-colors",
                                actif
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
                                disabledLigne && "cursor-not-allowed opacity-60",
                              )}
                            >
                              {n}
                            </button>
                          );
                        })}
                        {estCellule && typeof noteActuelle === "number" && modifiable && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="ml-1 size-8"
                            title="Retirer la note cellule (confier aux opérateurs)"
                            aria-label={`Effacer la note cellule de ${crit.intitule}`}
                            onClick={() => setNotes((prev) => ({ ...prev, [crit.id]: null }))}
                          >
                            <Eraser className="size-3.5 text-muted-foreground" aria-hidden />
                          </Button>
                        )}
                      </div>
                    )}

                    {/* Colonne Observations */}
                    <div>
                      {estPrisEnChargeCellule ? (
                        <p className="text-xs italic text-slate-500">
                          {obsCellule ? `Observation cellule : ${obsCellule}` : "Aucune remarque cellule"}
                        </p>
                      ) : (
                        <Input
                          value={observations[crit.id] ?? ""}
                          disabled={disabledLigne}
                          aria-label={`Observation pour ${crit.intitule}`}
                          placeholder="Observation (optionnelle)…"
                          onChange={(e) =>
                            setObservations((prev) => ({ ...prev, [crit.id]: e.target.value }))
                          }
                        />
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Remarque globale sur la catégorie */}
              <div className="flex flex-col gap-1.5 bg-slate-50/40 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                <Label htmlFor={`rem-${props.mode}-${cat.id}`} className="w-40 shrink-0 text-xs font-semibold">
                  Remarques ({cat.libelle})
                </Label>
                <Input
                  id={`rem-${props.mode}-${cat.id}`}
                  value={remarquesParCategorie[cat.id] ?? ""}
                  disabled={!modifiable || estBloqueOperateur}
                  placeholder={`Remarque générale sur ${cat.libelle.toLowerCase()}…`}
                  onChange={(e) =>
                    setRemarquesParCategorie((prev) => ({ ...prev, [cat.id]: e.target.value }))
                  }
                />
              </div>
            </CardContent>
          </Card>
        );
      })}

      {/* Bilan qualitatif opérateur (absent côté cellule, car la cellule rédige le rapport dans l'onglet 3) */}
      {props.mode === "operateur" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Retour qualitatif</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="fe-op-avis">Avis général sur la solution testée</Label>
              <Textarea
                id="fe-op-avis"
                value={avisGeneral}
                disabled={estBloqueOperateur}
                onChange={(e) => setAvisGeneral(e.target.value)}
                placeholder="Votre appréciation d'ensemble en situation réelle…"
              />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor="fe-op-plus">Points positifs</Label>
                <Textarea
                  id="fe-op-plus"
                  value={pointsPositifs}
                  disabled={estBloqueOperateur}
                  onChange={(e) => setPointsPositifs(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="fe-op-moins">Points à améliorer</Label>
                <Textarea
                  id="fe-op-moins"
                  value={pointsNegatifs}
                  disabled={estBloqueOperateur}
                  onChange={(e) => setPointsNegatifs(e.target.value)}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={recommande}
                disabled={estBloqueOperateur}
                onChange={(e) => setRecommande(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              Je recommande le déploiement de cette solution
            </label>
          </CardContent>
        </Card>
      )}

      {erreurValidation && (
        <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {erreurValidation}
        </p>
      )}

      {modifiable && !estBloqueOperateur && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={props.enCours}>
            {estCellule ? (
              <>
                <Save className="size-4" aria-hidden /> Enregistrer les tests de la cellule
              </>
            ) : (
              <>
                <Send className="size-4" aria-hidden />{" "}
                {props.dejaRepondu ? "Mettre à jour mon évaluation" : "Envoyer mon évaluation"}
              </>
            )}
          </Button>
        </div>
      )}
    </form>
  );
}
