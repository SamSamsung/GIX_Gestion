"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { BellRing, CheckCircle2, ClipboardList, Clock, Download, Lock, Plus, Save, Trash2 } from "lucide-react";
import type { EtatAction } from "@/lib/etat-action";
import {
  AvisRapportEssai,
  LIBELLE_AVIS_RAPPORT,
  LIBELLE_STATUT_ESSAIS,
  LIBELLE_STATUT_TEST_OBJECTIF,
  StatutTestObjectif,
  calculerSyntheseEssais,
} from "@/domain";
import { construireDocumentProgrammeEssai, construireDocumentRapportEssai } from "@/lib/documents/templates";
import { formaterDate } from "@/lib/utils";
import {
  actionCloturerCampagneSubjective,
  actionEnregistrerProgrammeEssai,
  actionEnregistrerRapportEssai,
  actionMettreAJourTestObjectif,
  actionOuvrirCampagneSubjective,
} from "@/app/(app)/projets/parcours-actions";
import type { ParcoursProjetVue } from "@/server/services/parcours";
import { ApercuDocument } from "./apercu-document";
import { ResultatsTestsObjectifs } from "./resultats-tests-objectifs";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

export function EditeurEssais({ vue }: { vue: ParcoursProjetVue }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);

  const { parcours, projet, droitsParcours, reponsesSubjectives } = vue;
  const prog = parcours.programmeEssai;

  // Programme d'essai
  const [objectifGeneral, setObjectifGeneral] = useState(prog.objectifGeneral);
  const [protocole, setProtocole] = useState(prog.protocole);
  const [conditionsEssai, setConditionsEssai] = useState(prog.conditionsEssai);
  const [testsObjectifs, setTestsObjectifs] = useState<
    { id?: string; code: string; intitule: string; methode: string; cibleAttendue: string }[]
  >(
    prog.testsObjectifs.map((t) => ({
      id: t.id,
      code: t.code,
      intitule: t.intitule,
      methode: t.methode,
      cibleAttendue: t.cibleAttendue,
    })),
  );
  const [questionsSubjectives, setQuestionsSubjectives] = useState(prog.questionsSubjectives);

  // Saisie d'exécution des tests objectifs (indexée par id)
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

  // Rapport final
  const [conclusion, setConclusion] = useState(parcours.rapportEssai.conclusion);
  const [recommandation, setRecommandation] = useState<AvisRapportEssai>(parcours.rapportEssai.recommandation);

  const programmeBrouillon = useMemo(
    () => ({
      ...prog,
      objectifGeneral,
      protocole,
      conditionsEssai,
      testsObjectifs: testsObjectifs.map((t) => {
        const m = t.id ? mesures[t.id] : undefined;
        const orig = prog.testsObjectifs.find((x) => x.id === t.id);
        return {
          id: t.id ?? `tmp_${t.code}`,
          code: t.code,
          intitule: t.intitule,
          methode: t.methode,
          cibleAttendue: t.cibleAttendue,
          resultatMesure: m?.resultatMesure ?? orig?.resultatMesure ?? "",
          statut: m?.statut ?? orig?.statut ?? StatutTestObjectif.NON_TESTE,
          commentaire: m?.commentaire ?? orig?.commentaire ?? "",
          testeParId: orig?.testeParId ?? null,
          testeLe: orig?.testeLe ?? null,
        };
      }),
      questionsSubjectives,
    }),
    [conditionsEssai, mesures, objectifGeneral, prog, protocole, questionsSubjectives, testsObjectifs],
  );

  const parcoursBrouillon = useMemo(
    () => ({
      ...parcours,
      programmeEssai: programmeBrouillon,
      rapportEssai: { ...parcours.rapportEssai, conclusion, recommandation },
    }),
    [conclusion, parcours, programmeBrouillon, recommandation],
  );

  const synthese = useMemo(
    () => calculerSyntheseEssais(programmeBrouillon, reponsesSubjectives),
    [programmeBrouillon, reponsesSubjectives],
  );

  const docProg = useMemo(
    () => construireDocumentProgrammeEssai(vue.contexteDoc, programmeBrouillon),
    [programmeBrouillon, vue.contexteDoc],
  );
  const nomsParticipants = useMemo(
    () => new Map(reponsesSubjectives.map((r) => [r.participantId, r.participantNom])),
    [reponsesSubjectives],
  );
  const docRapport = useMemo(
    () => construireDocumentRapportEssai(vue.contexteDoc, parcoursBrouillon, reponsesSubjectives, nomsParticipants),
    [nomsParticipants, parcoursBrouillon, reponsesSubjectives, vue.contexteDoc],
  );

  const lancer = (fn: () => Promise<EtatAction>) => {
    setNotice(null);
    startTransition(async () => {
      const res = await fn();
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "Enregistré." });
        router.refresh();
      } else if (res.statut === "erreur") {
        setNotice({ type: "err", texte: res.message ?? "Action impossible." });
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {notice && (
        <Alert variant={notice.type === "ok" ? "succes" : "erreur"}>
          <p>{notice.texte}</p>
        </Alert>
      )}

      {/* Bandeau synthèse essais */}
      <div className="grid gap-3 sm:grid-cols-4">
        <Card className="py-3">
          <CardContent className="text-xs">
            <p className="text-muted-foreground">Statut branche essais</p>
            <p className="mt-1 text-sm font-semibold">{LIBELLE_STATUT_ESSAIS[parcours.statutEssais]}</p>
          </CardContent>
        </Card>
        <Card className="py-3">
          <CardContent className="text-xs">
            <p className="text-muted-foreground">Tests objectifs (cellule)</p>
            <p className="mt-1 text-sm font-semibold">
              {synthese.objectifs.conformes}/{synthese.objectifs.total} conformes
              {synthese.objectifs.tauxConformite !== null ? ` (${synthese.objectifs.tauxConformite} %)` : ""}
            </p>
          </CardContent>
        </Card>
        <Card className="py-3">
          <CardContent className="text-xs">
            <p className="text-muted-foreground">Tests subjectifs (opérateurs)</p>
            <p className="mt-1 text-sm font-semibold">
              {synthese.subjectifs.moyenneGlobale !== null ? `${synthese.subjectifs.moyenneGlobale} / 5` : "—"} (
              {synthese.subjectifs.nbRepondants} avis)
            </p>
          </CardContent>
        </Card>
        <Card className="py-3">
          <CardContent className="flex items-center justify-between gap-2 text-xs">
            <div>
              <p className="text-muted-foreground">Campagne subjective</p>
              <p className="mt-1 text-sm font-semibold">
                {prog.campagneSubjectiveStatut === "OUVERTE"
                  ? "Ouverte aux opérateurs"
                  : prog.campagneSubjectiveStatut === "CLOTUREE"
                    ? "Clôturée"
                    : "Non ouverte"}
              </p>
            </div>
            {droitsParcours.peutRepondreSubjectif && (
              <Button asChild size="sm">
                <Link href={`/essais/${projet.id}`}>Répondre</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 1. Programme d'essai + aperçu */}
      {droitsParcours.peutGererEssais ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>1. Programme d&apos;essai (Tests objectifs &amp; questionnaire subjectif)</CardTitle>
              <p className="text-sm text-muted-foreground">
                La cellule définit les tests objectifs (qu&apos;elle réalise elle-même) ainsi que les questions restantes destinées aux opérateurs (test subjectif).
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-obj">Objectif général *</Label>
                <Textarea
                  id="pe-obj"
                  value={objectifGeneral}
                  onChange={(e) => setObjectifGeneral(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-proto">Protocole de test</Label>
                <Textarea
                  id="pe-proto"
                  value={protocole}
                  onChange={(e) => setProtocole(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-cond">Conditions matérielles / environnement</Label>
                <Input
                  id="pe-cond"
                  value={conditionsEssai}
                  onChange={(e) => setConditionsEssai(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label>Critères des tests objectifs (cellule)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setTestsObjectifs((prev) => [
                        ...prev,
                        {
                          code: `OBJ-${String(prev.length + 1).padStart(2, "0")}`,
                          intitule: "",
                          methode: "",
                          cibleAttendue: "",
                        },
                      ])
                    }
                  >
                    <Plus className="size-3.5" aria-hidden /> Ajouter un test objectif
                  </Button>
                </div>
                {testsObjectifs.map((t, idx) => (
                  <div key={t.id ?? idx} className="grid gap-2 rounded-lg border bg-muted/20 p-2.5 sm:grid-cols-[5rem_1fr_auto]">
                    <Input
                      value={t.code}
                      onChange={(e) =>
                        setTestsObjectifs((prev) => prev.map((x, i) => (i === idx ? { ...x, code: e.target.value } : x)))
                      }
                      placeholder="Code"
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        value={t.intitule}
                        onChange={(e) =>
                          setTestsObjectifs((prev) => prev.map((x, i) => (i === idx ? { ...x, intitule: e.target.value } : x)))
                        }
                        placeholder="Critère à mesurer"
                        className="sm:col-span-2"
                      />
                      <Input
                        value={t.methode}
                        onChange={(e) =>
                          setTestsObjectifs((prev) => prev.map((x, i) => (i === idx ? { ...x, methode: e.target.value } : x)))
                        }
                        placeholder="Méthode"
                      />
                      <Input
                        value={t.cibleAttendue}
                        onChange={(e) =>
                          setTestsObjectifs((prev) => prev.map((x, i) => (i === idx ? { ...x, cibleAttendue: e.target.value } : x)))
                        }
                        placeholder="Cible attendue"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Retirer"
                      onClick={() => setTestsObjectifs((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="size-4 text-red-600" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label>Questions du test subjectif (notées 1 à 5 par les opérateurs)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setQuestionsSubjectives((prev) => [
                        ...prev,
                        {
                          id: `q_${Date.now()}_${prev.length}`,
                          categorie: "Critère",
                          intitule: "",
                          echelleMinLibelle: "Insuffisant",
                          echelleMaxLibelle: "Excellent",
                        },
                      ])
                    }
                  >
                    <Plus className="size-3.5" aria-hidden /> Ajouter une question
                  </Button>
                </div>
                {questionsSubjectives.map((q, idx) => (
                  <div key={q.id} className="grid gap-2 rounded-lg border bg-muted/20 p-2 sm:grid-cols-[9rem_1fr_auto]">
                    <Input
                      value={q.categorie}
                      onChange={(e) =>
                        setQuestionsSubjectives((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, categorie: e.target.value } : x)),
                        )
                      }
                      placeholder="Catégorie"
                    />
                    <Input
                      value={q.intitule}
                      onChange={(e) =>
                        setQuestionsSubjectives((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, intitule: e.target.value } : x)),
                        )
                      }
                      placeholder="Intitulé de la question"
                    />
                    {questionsSubjectives.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Retirer question"
                        onClick={() => setQuestionsSubjectives((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <Button
                type="button"
                disabled={enCours}
                className="w-fit"
                onClick={() =>
                  lancer(() =>
                    actionEnregistrerProgrammeEssai(projet.id, {
                      objectifGeneral,
                      protocole,
                      conditionsEssai,
                      testsObjectifs,
                      questionsSubjectives,
                    }),
                  )
                }
              >
                <Save className="size-4" aria-hidden /> Enregistrer le programme d&apos;essai
              </Button>
            </CardContent>
          </Card>

          <ApercuDocument document={docProg} urlEnregistreBase={`/api/projets/${projet.id}/documents/PROGRAMME_ESSAI`} />
        </div>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>1. Programme d&apos;essai (Cellule)</CardTitle>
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
              {prog.testsObjectifs.length} test(s) objectif(s) · {prog.questionsSubjectives.length} critère(s) subjectif(s)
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
      )}

      {/* 2. Exécution des tests objectifs (cellule) */}
      {droitsParcours.peutGererEssais ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="size-4 text-primary" aria-hidden /> 2. Exécution des tests objectifs (Cellule)
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Tests techniques effectués par la cellule : les opérateurs n&apos;ont pas à les refaire et consultent leurs résultats en lecture seule.
            </p>
          </CardHeader>
          <CardContent>
            {prog.testsObjectifs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Ajoutez des tests objectifs dans le programme ci-dessus puis enregistrez pour saisir les mesures.
              </p>
            ) : (
              <div className="flex flex-col divide-y">
                {prog.testsObjectifs.map((t) => {
                  const m = mesures[t.id] ?? { statut: t.statut, resultatMesure: t.resultatMesure, commentaire: t.commentaire };
                  return (
                    <div key={t.id} className="grid gap-3 py-3 first:pt-0 lg:grid-cols-[1.2fr_9rem_1fr_1fr_auto] lg:items-center">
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
                          setMesures((prev) => ({
                            ...prev,
                            [t.id]: { ...m, resultatMesure: e.target.value },
                          }))
                        }
                      />
                      <Input
                        value={m.commentaire}
                        placeholder="Commentaire"
                        onChange={(e) =>
                          setMesures((prev) => ({
                            ...prev,
                            [t.id]: { ...m, commentaire: e.target.value },
                          }))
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
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <ResultatsTestsObjectifs
          tests={prog.testsObjectifs}
          synthese={synthese.objectifs}
          titre="2. Résultats des tests objectifs (réalisés par la cellule)"
          sousTitre="Tests techniques pris en charge par la cellule — consultation seule (les opérateurs n'ont pas à les refaire)."
        />
      )}

      {/* 3. Tests subjectifs (campagne opérateurs + moyennes) */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">3. Tests subjectifs (retours des opérateurs)</CardTitle>
              <p className="text-sm text-muted-foreground">
                Réservé aux opérateurs pour les critères restants (non couverts par les tests objectifs). L&apos;ouverture de la campagne notifie l&apos;ensemble des opérateurs (pas uniquement le porteur du projet).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {droitsParcours.peutRepondreSubjectif && (
                <Button asChild size="sm">
                  <Link href={`/essais/${projet.id}`}>Répondre au test subjectif</Link>
                </Button>
              )}
              {droitsParcours.peutGererEssais && (
                <>
                  {prog.campagneSubjectiveStatut !== "OUVERTE" ? (
                    <Button type="button" size="sm" disabled={enCours} onClick={() => lancer(() => actionOuvrirCampagneSubjective(projet.id))}>
                      <BellRing className="size-4" aria-hidden /> Ouvrir et notifier tous les opérateurs
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={enCours}
                      onClick={() => lancer(() => actionCloturerCampagneSubjective(projet.id))}
                    >
                      <Lock className="size-4" aria-hidden /> Clôturer les réponses
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid gap-3 md:grid-cols-2">
            {synthese.subjectifs.parQuestion.map((q) => (
              <div key={q.id} className="rounded-lg border p-3">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">{q.categorie}</span>
                  <span className="font-medium">
                    {q.moyenne !== null ? `${q.moyenne.toFixed(2)} / 5 (${q.nbNotes} avis)` : "Aucune note"}
                  </span>
                </div>
                <p className="mb-2 text-xs text-muted-foreground">{q.intitule}</p>
                <Progress valeur={q.moyenne !== null ? Math.round((q.moyenne / 5) * 100) : 0} />
              </div>
            ))}
          </div>

          {reponsesSubjectives.length > 0 && (
            <ul className="divide-y rounded-lg border text-sm">
              {reponsesSubjectives.map((r) => (
                <li key={r.id} className="p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{r.participantNom}</span>
                    <div className="flex items-center gap-2 text-xs">
                      <Badge variant={r.recommande ? "success" : "danger"}>
                        {r.recommande ? "Recommande le déploiement" : "Ne recommande pas"}
                      </Badge>
                      <span className="text-muted-foreground">{formaterDate(r.soumiseLe)}</span>
                    </div>
                  </div>
                  {r.avisGeneral && <p className="mt-1 text-sm">{r.avisGeneral}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    + {r.pointsPositifs || "—"} · - {r.pointsNegatifs || "—"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* 4. Rapport d'essai consolidé + aperçu */}
      {droitsParcours.peutGererEssais ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>4. Rapport d&apos;essai consolidé</CardTitle>
                {parcours.rapportEssai.finalise && (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" aria-hidden /> Finalisé
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Agrège automatiquement les résultats des tests objectifs et la moyenne de toutes les évaluations subjectives des opérateurs.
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
                  placeholder="Synthétisez les résultats des tests objectifs et des retours opérateurs…"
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
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>4. Rapport d&apos;essai consolidé (Cellule)</CardTitle>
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
      )}
    </div>
  );
}
