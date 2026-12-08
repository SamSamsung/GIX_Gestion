"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  BarChart3,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileText,
  FlaskConical,
  Lock,
  Save,
} from "lucide-react";
import type { EtatAction } from "@/lib/etat-action";
import {
  AvisRapportEssai,
  LIBELLE_AVIS_RAPPORT,
  LIBELLE_STATUT_ESSAIS,
  LIBELLE_STATUT_TEST_OBJECTIF,
  StatutTestObjectif,
  calculerSyntheseEssais,
  criteresPourOperateurs,
} from "@/domain";
import {
  construireDocumentFicheEvaluation,
  construireDocumentRapportEssai,
} from "@/lib/documents/templates";
import { cn, formaterDate } from "@/lib/utils";
import {
  actionCloturerCampagneSubjective,
  actionEnregistrerEvaluationCellule,
  actionEnregistrerProgrammeEssai,
  actionEnregistrerRapportEssai,
  actionMettreAJourTestObjectif,
  actionOuvrirCampagneSubjective,
} from "@/app/(app)/projets/parcours-actions";
import type { ParcoursProjetVue } from "@/server/services/parcours";
import { ApercuDocument } from "./apercu-document";
import { EditeurPE } from "./editeur-pe";
import { FormulaireTestFE } from "./formulaire-test-fe";
import { ResultatsTestsObjectifs } from "./resultats-tests-objectifs";
import { SyntheseFePanel } from "./synthese-fe";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

type OngletEssais = "pe" | "tests" | "synthese";

export function EditeurEssais({ vue }: { vue: ParcoursProjetVue }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [onglet, setOnglet] = useState<OngletEssais>("pe");
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);

  const { parcours, projet, droitsParcours, reponsesSubjectives, syntheseFE } = vue;
  const prog = parcours.programmeEssai;

  // Mesures héritées (uniquement si le projet utilise encore d'anciens tests objectifs)
  const [mesures, setMesures] = useState<
    Record<string, { statut: StatutTestObjectif; resultatMesure: string; commentaire: string }>
  >(() =>
    Object.fromEntries(
      prog.testsObjectifs.map((t) => [
        t.id,
        { statut: t.statut, resultatMesure: t.resultatMesure, commentaire: t.commentaire },
      ]),
    ),
  );

  // Rapport d'essai consolidé
  const [conclusion, setConclusion] = useState(parcours.rapportEssai.conclusion);
  const [recommandation, setRecommandation] = useState<AvisRapportEssai>(parcours.rapportEssai.recommandation);

  const nomsParticipants = useMemo(
    () => new Map(reponsesSubjectives.map((r) => [r.participantId, r.participantNom])),
    [reponsesSubjectives],
  );

  const docFE = useMemo(
    () => construireDocumentFicheEvaluation(vue.contexteDoc, prog, reponsesSubjectives, nomsParticipants),
    [vue.contexteDoc, prog, reponsesSubjectives, nomsParticipants],
  );

  const docRapport = useMemo(
    () =>
      construireDocumentRapportEssai(
        vue.contexteDoc,
        { ...parcours, rapportEssai: { ...parcours.rapportEssai, conclusion, recommandation } },
        reponsesSubjectives,
        nomsParticipants,
      ),
    [conclusion, nomsParticipants, parcours, recommandation, reponsesSubjectives, vue.contexteDoc],
  );

  const splitCrit = useMemo(() => criteresPourOperateurs(prog), [prog]);
  const syntheseLegacy = useMemo(() => calculerSyntheseEssais(prog, reponsesSubjectives), [prog, reponsesSubjectives]);

  const lancer = (fn: () => Promise<EtatAction>) => {
    setNotice(null);
    startTransition(async () => {
      const res = await fn();
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "Enregistré." });
        router.refresh();
      } else {
        setNotice({ type: "err", texte: res.message ?? "Erreur." });
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Bandeau de synthèse essais du projet */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Branche Essais</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant={parcours.rapportEssai.finalise ? "success" : "secondary"}>
                {LIBELLE_STATUT_ESSAIS[parcours.statutEssais]}
              </Badge>
              {prog.campagneSubjectiveStatut === "OUVERTE" && (
                <Badge variant="warning">Campagne ouverte aux opérateurs</Badge>
              )}
              <span className="text-xs text-muted-foreground">
                {syntheseFE.nbCriteresTotal} critère(s) PE · {syntheseFE.nbCriteresNotesCellule} noté(s) cellule ·{" "}
                {syntheseFE.nbCriteresRestantsOperateurs} pour les opérateurs · {syntheseFE.nbRepondantsOperateurs} avis
                opérateur(s)
                {syntheseFE.moyenneGenerale !== null ? ` · Moyenne FE : ${syntheseFE.moyenneGenerale.toFixed(2)}/5` : ""}
              </span>
            </div>
          </div>
          {droitsParcours.peutRepondreSubjectif && (
            <Button asChild size="sm">
              <Link href={`/essais/${projet.id}`}>Répondre aux tests (opérateur)</Link>
            </Button>
          )}
        </CardContent>
      </Card>

      {notice && (
        <Alert variant={notice.type === "ok" ? "succes" : "erreur"}>
          <p>{notice.texte}</p>
        </Alert>
      )}

      {droitsParcours.peutGererEssais ? (
        <>
          {/* Barre de 3 onglets : PE | Tests cellule | Synthèse FE & Rapport */}
          <div className="flex flex-wrap gap-2 border-b pb-3" role="tablist" aria-label="Étapes de la branche Essais">
            {[
              { id: "pe" as const, libelle: "1. Programme d'Évaluation (PE)", icone: FileText },
              {
                id: "tests" as const,
                libelle: `2. Tests cellule (${syntheseFE.nbCriteresNotesCellule}/${syntheseFE.nbCriteresTotal})`,
                icone: FlaskConical,
              },
              { id: "synthese" as const, libelle: "3. Synthèse (FE) & Rapport d'essai", icone: BarChart3 },
            ].map((tab) => {
              const Icone = tab.icone;
              const actif = onglet === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={actif}
                  onClick={() => setOnglet(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
                    actif
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <Icone className="size-4" aria-hidden />
                  {tab.libelle}
                </button>
              );
            })}
          </div>

          {/* Onglet 1 : Éditeur PE + aperçu temps réel */}
          {onglet === "pe" && (
            <EditeurPE
              projetId={projet.id}
              contexteDoc={vue.contexteDoc}
              programmeInitial={prog}
              peutModifier={droitsParcours.peutGererEssais}
              enCours={enCours}
              onEnregistrer={(donnees) => lancer(() => actionEnregistrerProgrammeEssai(projet.id, donnees))}
            />
          )}

          {/* Onglet 2 : Tests cellule (retire automatiquement les critères notés des opérateurs) */}
          {onglet === "tests" && (
            <div className="flex flex-col gap-5">
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
                  <div className="text-sm">
                    <p className="font-semibold">Campagne d&apos;évaluation opérateurs</p>
                    <p className="text-xs text-muted-foreground">
                      {splitCrit.dejaEvaluesCellule.length} critère(s) pris en charge par la cellule ·{" "}
                      {splitCrit.aEvaluerOperateurs.length} critère(s) restant(s) pour les opérateurs.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {prog.campagneSubjectiveStatut !== "OUVERTE" ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={enCours}
                        onClick={() => lancer(() => actionOuvrirCampagneSubjective(projet.id))}
                      >
                        <BellRing className="size-4" aria-hidden /> Ouvrir et notifier les opérateurs
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={enCours}
                        onClick={() => lancer(() => actionCloturerCampagneSubjective(projet.id))}
                      >
                        <Lock className="size-4" aria-hidden /> Clôturer les réponses opérateurs
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              <FormulaireTestFE
                key={`${prog.redigeLe ?? ""}-${prog.criteres.length}`}
                mode="cellule"
                nomProduit={prog.nomProduit || projet.nom}
                criteres={prog.criteres}
                evaluationCellule={prog.evaluationCellule}
                trigrammeInitial={prog.evaluationCellule?.trigramme || "CEL"}
                notesInitiales={prog.evaluationCellule?.notes ?? {}}
                observationsInitiales={prog.evaluationCellule?.observations ?? {}}
                remarquesInitiales={prog.evaluationCellule?.remarquesParCategorie ?? {}}
                modifiable={droitsParcours.peutGererEssais}
                enCours={enCours}
                onEnregistrerCellule={(donnees) =>
                  lancer(() => actionEnregistrerEvaluationCellule(projet.id, donnees))
                }
              />

              {prog.criteres.length === 0 && prog.testsObjectifs.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ClipboardList className="size-4 text-primary" aria-hidden /> Mesures techniques (héritées)
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col divide-y">
                    {prog.testsObjectifs.map((t) => {
                      const m = mesures[t.id] ?? {
                        statut: t.statut,
                        resultatMesure: t.resultatMesure,
                        commentaire: t.commentaire,
                      };
                      return (
                        <div
                          key={t.id}
                          className="grid gap-3 py-3 first:pt-0 lg:grid-cols-[1.2fr_9rem_1fr_1fr_auto] lg:items-center"
                        >
                          <div>
                            <p className="text-sm font-medium">
                              {t.code} · {t.intitule}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Attendu : {t.cibleAttendue || "—"} · Méthode : {t.methode || "—"}
                            </p>
                          </div>
                          <Select
                            value={m.statut}
                            onChange={(e) =>
                              setMesures((prev) => ({
                                ...prev,
                                [t.id]: { ...m, statut: e.target.value as StatutTestObjectif },
                              }))
                            }
                          >
                            {Object.values(StatutTestObjectif).map((st) => (
                              <option key={st} value={st}>
                                {LIBELLE_STATUT_TEST_OBJECTIF[st]}
                              </option>
                            ))}
                          </Select>
                          <Input
                            value={m.resultatMesure}
                            placeholder="Mesure observée"
                            onChange={(e) =>
                              setMesures((prev) => ({ ...prev, [t.id]: { ...m, resultatMesure: e.target.value } }))
                            }
                          />
                          <Input
                            value={m.commentaire}
                            placeholder="Commentaire"
                            onChange={(e) =>
                              setMesures((prev) => ({ ...prev, [t.id]: { ...m, commentaire: e.target.value } }))
                            }
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={enCours}
                            onClick={() => lancer(() => actionMettreAJourTestObjectif(projet.id, t.id, m))}
                          >
                            Enregistrer
                          </Button>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Onglet 3 : Synthèse automatique (FE + Pyramide) + Avis opérateurs + Rapport d'essai */}
          {onglet === "synthese" && (
            <div className="flex flex-col gap-6">
              <SyntheseFePanel projetId={projet.id} syntheseFE={syntheseFE} docFE={docFE} />

              {reponsesSubjectives.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Retours qualitatifs des opérateurs ({reponsesSubjectives.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="divide-y rounded-lg border text-sm">
                      {reponsesSubjectives.map((r) => (
                        <li key={r.id} className="p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">
                              {r.participantNom}
                              {r.trigramme ? ` (${r.trigramme})` : ""}
                            </span>
                            <div className="flex items-center gap-2 text-xs">
                              <Badge variant={r.recommande ? "success" : "danger"}>
                                {r.recommande ? "Recommande le déploiement" : "Ne recommande pas"}
                              </Badge>
                              <span className="text-muted-foreground">{formaterDate(r.soumiseLe)}</span>
                            </div>
                          </div>
                          {r.avisGeneral && <p className="mt-1 text-sm">{r.avisGeneral}</p>}
                          {(r.pointsPositifs || r.pointsNegatifs) && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              + {r.pointsPositifs || "—"} · - {r.pointsNegatifs || "—"}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}

              <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-base">Rapport d&apos;essai consolidé</CardTitle>
                      {parcours.rapportEssai.finalise && (
                        <Badge variant="success" className="gap-1">
                          <CheckCircle2 className="size-3" aria-hidden /> Finalisé
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Agrège la synthèse de la Fiche d&apos;Évaluation (cellule + opérateurs) et votre conclusion.
                    </p>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="rap-avis">Recommandation finale</Label>
                      <Select
                        id="rap-avis"
                        value={recommandation}
                        onChange={(e) => setRecommandation(e.target.value as AvisRapportEssai)}
                      >
                        {Object.values(AvisRapportEssai).map((av) => (
                          <option key={av} value={av}>
                            {LIBELLE_AVIS_RAPPORT[av]}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="rap-concl">Conclusion de synthèse</Label>
                      <Textarea
                        id="rap-concl"
                        className="min-h-28"
                        value={conclusion}
                        onChange={(e) => setConclusion(e.target.value)}
                        placeholder="Synthétisez les résultats de la Fiche d'Évaluation et les conditions de déploiement…"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={enCours}
                        onClick={() =>
                          lancer(() => actionEnregistrerRapportEssai(projet.id, { conclusion, recommandation, finaliser: false }))
                        }
                      >
                        <Save className="size-4" aria-hidden /> Enregistrer brouillon
                      </Button>
                      <Button
                        type="button"
                        disabled={enCours}
                        onClick={() =>
                          lancer(() => actionEnregistrerRapportEssai(projet.id, { conclusion, recommandation, finaliser: true }))
                        }
                      >
                        <CheckCircle2 className="size-4" aria-hidden /> Finaliser le rapport d&apos;essai
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <ApercuDocument document={docRapport} urlEnregistreBase={`/api/projets/${projet.id}/documents/RAPPORT_ESSAI`} />
              </div>
            </div>
          )}
        </>
      ) : (
        /* Vue sobre en consultation seule (opérateurs / SA / lecteur) */
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Programme d&apos;Évaluation (PE)</CardTitle>
                {parcours.statutEssais !== "NON_DEMARREE" ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" aria-hidden /> Rédigé
                  </Badge>
                ) : (
                  <Badge variant="outline" className="gap-1">
                    <Clock className="size-3" aria-hidden /> Non démarré
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {prog.criteres.length > 0
                  ? `${prog.criteres.length} critère(s) d'évaluation · ${splitCrit.dejaEvaluesCellule.length} réalisé(s) par la cellule`
                  : `${prog.testsObjectifs.length} test(s) objectif(s) · ${prog.questionsSubjectives.length} question(s)`}
              </p>
              {parcours.statutEssais !== "NON_DEMARREE" && (
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/projets/${projet.id}/documents/PROGRAMME_ESSAI?format=pdf`}>
                      <Download className="size-3.5" aria-hidden /> Programme (PDF)
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/projets/${projet.id}/documents/PROGRAMME_ESSAI?format=odt`}>
                      <Download className="size-3.5" aria-hidden /> LibreOffice (.odt)
                    </a>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {prog.criteres.length > 0 ? (
            <SyntheseFePanel projetId={projet.id} syntheseFE={syntheseFE} docFE={docFE} />
          ) : (
            <>
              <ResultatsTestsObjectifs
                tests={prog.testsObjectifs}
                synthese={syntheseLegacy.objectifs}
                titre="Résultats des tests (réalisés par la cellule)"
                sousTitre="Tests techniques pris en charge par la cellule — consultation seule."
              />
              {syntheseLegacy.subjectifs.parQuestion.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Synthèse des retours opérateurs</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-3 md:grid-cols-2">
                    {syntheseLegacy.subjectifs.parQuestion.map((q) => (
                      <div key={q.id} className="rounded-lg border p-3">
                        <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold">{q.categorie}</span>
                          <span>{q.moyenne !== null ? `${q.moyenne.toFixed(2)} / 5` : "Aucune note"}</span>
                        </div>
                        <Progress valeur={q.moyenne !== null ? Math.round((q.moyenne / 5) * 100) : 0} />
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Rapport d&apos;essai consolidé</CardTitle>
                {parcours.rapportEssai.finalise ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" aria-hidden /> Finalisé
                  </Badge>
                ) : (
                  <Badge variant="outline" className="gap-1">
                    <Clock className="size-3" aria-hidden /> En attente de finalisation
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {parcours.rapportEssai.finalise || parcours.rapportEssai.conclusion.trim().length > 0 ? (
                <>
                  <p className="text-sm">
                    <span className="font-medium">Avis :</span> {LIBELLE_AVIS_RAPPORT[parcours.rapportEssai.recommandation]}
                  </p>
                  {parcours.rapportEssai.conclusion && (
                    <p className="text-sm text-muted-foreground">{parcours.rapportEssai.conclusion}</p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${projet.id}/documents/RAPPORT_ESSAI?format=pdf`}>
                        <Download className="size-3.5" aria-hidden /> Télécharger le rapport (PDF)
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${projet.id}/documents/RAPPORT_ESSAI?format=odt`}>
                        <Download className="size-3.5" aria-hidden /> LibreOffice (.odt)
                      </a>
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Le rapport d&apos;essai n&apos;a pas encore été rédigé par la cellule.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
