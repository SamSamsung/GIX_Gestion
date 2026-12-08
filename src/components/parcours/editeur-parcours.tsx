"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Clock, Download, Save } from "lucide-react";
import {
  DELAIS_STB,
  DIVISIONS_STB,
  LIBELLE_PRIORITE_STB,
  PRIORITES_STB,
  SPECIALITES_STB,
  calculerCompletionFicheDescriptive,
  type DelaiSTB,
  type PrioriteSTB,
} from "@/domain";
import {
  construireDocumentCDC,
  construireDocumentFicheDescriptive,
  construireDocumentSTB,
} from "@/lib/documents/templates";
import { actionEnregistrerCDC, actionEnregistrerSTB } from "@/app/(app)/projets/parcours-actions";
import type { ParcoursProjetVue } from "@/server/services/parcours";
import { ApercuDocument, FeuilleStbOfficielle } from "./apercu-document";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { formaterDate } from "@/lib/utils";

export function EditeurParcours({ vue }: { vue: ParcoursProjetVue }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);
  const [ongletDoc, setOngletDoc] = useState<"stb" | "cdc" | "fiche">("stb");

  // État STB officiel
  const [dateEmission, setDateEmission] = useState(vue.parcours.stb.dateEmission ?? "");
  const [delai, setDelai] = useState<DelaiSTB>(vue.parcours.stb.delai);
  const [priorite, setPriorite] = useState<PrioriteSTB>(vue.parcours.stb.priorite);
  const [budget, setBudget] = useState(vue.parcours.stb.budget);
  const [division, setDivision] = useState(vue.parcours.stb.division || DIVISIONS_STB[0]);
  const [specialite, setSpecialite] = useState(vue.parcours.stb.specialite);
  const [poc, setPoc] = useState(vue.parcours.stb.poc);
  const [casUsage, setCasUsage] = useState(vue.parcours.stb.casUsage);
  const [contraintes, setContraintes] = useState(vue.parcours.stb.contraintes);
  const [developpementP1, setDeveloppementP1] = useState(vue.parcours.stb.developpementP1);
  const [developpementP2, setDeveloppementP2] = useState(vue.parcours.stb.developpementP2);
  const [developpementP3, setDeveloppementP3] = useState(vue.parcours.stb.developpementP3);
  const [divers, setDivers] = useState(vue.parcours.stb.divers);

  // État CDC (facultatif)
  const [cdcStatut, setCdcStatut] = useState<"EN_COURS" | "FINALISE" | "NON_REQUIS">(
    vue.parcours.cdc.statut === "NON_DEMARRE" ? "EN_COURS" : vue.parcours.cdc.statut,
  );
  const [perimetreFonctionnel, setPerimetreFonctionnel] = useState(vue.parcours.cdc.perimetreFonctionnel);
  const [exigencesTechniques, setExigencesTechniques] = useState(vue.parcours.cdc.exigencesTechniques);
  const [livrablesAttendus, setLivrablesAttendus] = useState(vue.parcours.cdc.livrablesAttendus);
  const [criteresValidation, setCriteresValidation] = useState(vue.parcours.cdc.criteresValidation);

  const stbBrouillon = useMemo(
    () => ({
      ...vue.parcours.stb,
      dateEmission: dateEmission || null,
      delai,
      priorite,
      budget,
      division,
      specialite,
      poc,
      casUsage,
      contraintes,
      developpementP1,
      developpementP2,
      developpementP3,
      divers,
    }),
    [
      budget,
      casUsage,
      contraintes,
      dateEmission,
      delai,
      developpementP1,
      developpementP2,
      developpementP3,
      divers,
      division,
      poc,
      priorite,
      specialite,
      vue.parcours.stb,
    ],
  );

  const cdcBrouillon = useMemo(
    () => ({
      ...vue.parcours.cdc,
      statut: cdcStatut,
      perimetreFonctionnel,
      exigencesTechniques,
      livrablesAttendus,
      criteresValidation,
    }),
    [cdcStatut, criteresValidation, exigencesTechniques, livrablesAttendus, perimetreFonctionnel, vue.parcours.cdc],
  );

  const parcoursBrouillon = useMemo(
    () => ({ ...vue.parcours, stb: stbBrouillon, cdc: cdcBrouillon }),
    [cdcBrouillon, stbBrouillon, vue.parcours],
  );

  const docSTB = useMemo(() => construireDocumentSTB(vue.contexteDoc, stbBrouillon), [stbBrouillon, vue.contexteDoc]);
  const docCDC = useMemo(() => construireDocumentCDC(vue.contexteDoc, cdcBrouillon), [cdcBrouillon, vue.contexteDoc]);
  const docFiche = useMemo(
    () =>
      construireDocumentFicheDescriptive(vue.contexteDoc, vue.projet, parcoursBrouillon, vue.reponsesSubjectives, {
        avancement: vue.avancement,
        budgetConsommeCentimes: vue.budgetConsommeCentimes,
      }),
    [parcoursBrouillon, vue.avancement, vue.budgetConsommeCentimes, vue.contexteDoc, vue.projet, vue.reponsesSubjectives],
  );

  const completion = useMemo(
    () => calculerCompletionFicheDescriptive(vue.projet, parcoursBrouillon),
    [parcoursBrouillon, vue.projet],
  );

  const sauverSTB = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    startTransition(async () => {
      const res = await actionEnregistrerSTB(vue.projet.id, {
        dateEmission: dateEmission || null,
        delai,
        priorite,
        budget,
        division,
        specialite,
        poc,
        casUsage,
        contraintes,
        developpementP1,
        developpementP2,
        developpementP3,
        divers,
      });
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "STB enregistrée." });
        router.refresh();
      } else {
        setNotice({ type: "err", texte: res.message ?? "Impossible d'enregistrer la STB." });
      }
    });
  };

  const sauverCDC = (statutForce?: "EN_COURS" | "FINALISE" | "NON_REQUIS") => {
    setNotice(null);
    const cible = statutForce ?? cdcStatut;
    setCdcStatut(cible);
    startTransition(async () => {
      const res = await actionEnregistrerCDC(vue.projet.id, {
        statut: cible,
        perimetreFonctionnel,
        exigencesTechniques,
        livrablesAttendus,
        criteresValidation,
      });
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "CDC mis à jour." });
        router.refresh();
      } else {
        setNotice({ type: "err", texte: res.message ?? "Impossible d'enregistrer le CDC." });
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

      {/* Navigation document + Fiche récapitulative */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "stb" as const, libelle: "1. Besoin initial (STB)" },
            { id: "cdc" as const, libelle: "2. Cahier des charges (facultatif)" },
            { id: "fiche" as const, libelle: `Fiche récapitulative (${completion.pourcentage} %)` },
          ].map((t) => (
            <Button
              key={t.id}
              type="button"
              variant={ongletDoc === t.id ? "default" : "outline"}
              size="sm"
              onClick={() => setOngletDoc(t.id)}
            >
              {t.libelle}
            </Button>
          ))}
        </div>

        {vue.droitsParcours.peutTelechargerFicheDescriptive && (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={`/api/projets/${vue.projet.id}/documents/FICHE_DESCRIPTIVE?format=pdf`}>
                <Download className="size-3.5" aria-hidden /> Fiche (PDF)
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/projets/${vue.projet.id}/documents/FICHE_DESCRIPTIVE?format=odt`}>
                <Download className="size-3.5" aria-hidden /> Fiche (.odt)
              </a>
            </Button>
          </div>
        )}
      </div>

      {ongletDoc === "stb" &&
        (vue.droitsParcours.peutEditerSTB ? (
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Besoin initial (STB)</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Seul le porteur de projet peut modifier cette fiche. Les changements apparaissent en direct à droite.
                </p>
              </CardHeader>
              <CardContent>
                <form onSubmit={sauverSTB} className="flex flex-col gap-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-date">Date d&apos;émission</Label>
                      <Input
                        id="e-stb-date"
                        type="date"
                        value={dateEmission}
                        onChange={(e) => setDateEmission(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-delai">Délai</Label>
                      <Select id="e-stb-delai" value={delai} onChange={(e) => setDelai(e.target.value as DelaiSTB)}>
                        {DELAIS_STB.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-prio">Priorité</Label>
                      <Select id="e-stb-prio" value={priorite} onChange={(e) => setPriorite(e.target.value as PrioriteSTB)}>
                        {PRIORITES_STB.map((p) => (
                          <option key={p} value={p}>
                            {LIBELLE_PRIORITE_STB[p]}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-div">Division *</Label>
                      <Select id="e-stb-div" value={division} onChange={(e) => setDivision(e.target.value)} required>
                        {DIVISIONS_STB.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-spe">Spécialité</Label>
                      <Select id="e-stb-spe" value={specialite} onChange={(e) => setSpecialite(e.target.value)}>
                        <option value="">Aucune / non précisée</option>
                        {SPECIALITES_STB.map((sp) => (
                          <option key={sp} value={sp}>
                            {sp}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-poc">POC (contact)</Label>
                      <Input id="e-stb-poc" value={poc} onChange={(e) => setPoc(e.target.value)} />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-budget">Budget (si connu)</Label>
                    <Input
                      id="e-stb-budget"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      placeholder="Ex. : 15 000 €"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-cas">Cas d&apos;usage *</Label>
                    <Textarea
                      id="e-stb-cas"
                      className="min-h-24"
                      value={casUsage}
                      onChange={(e) => setCasUsage(e.target.value)}
                      required
                      minLength={5}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-ctr">Contraintes</Label>
                    <Textarea
                      id="e-stb-ctr"
                      className="min-h-20"
                      value={contraintes}
                      onChange={(e) => setContraintes(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-3 rounded-lg border bg-muted/20 p-3">
                    <p className="text-xs font-medium text-muted-foreground">Développement attendu</p>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-p1">P1 — Indispensable</Label>
                      <Textarea
                        id="e-stb-p1"
                        className="min-h-14"
                        value={developpementP1}
                        onChange={(e) => setDeveloppementP1(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-p2">P2 — Important</Label>
                      <Textarea
                        id="e-stb-p2"
                        className="min-h-14"
                        value={developpementP2}
                        onChange={(e) => setDeveloppementP2(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-p3">P3 — Bonus / plus tard</Label>
                      <Textarea
                        id="e-stb-p3"
                        className="min-h-14"
                        value={developpementP3}
                        onChange={(e) => setDeveloppementP3(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-div2">Divers</Label>
                    <Textarea
                      id="e-stb-div2"
                      className="min-h-16"
                      value={divers}
                      onChange={(e) => setDivers(e.target.value)}
                    />
                  </div>

                  <Button type="submit" disabled={enCours} className="w-fit">
                    <Save className="size-4" aria-hidden />
                    {enCours ? "Enregistrement…" : "Enregistrer la STB"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <ApercuDocument document={docSTB} urlEnregistreBase={`/api/projets/${vue.projet.id}/documents/STB`} />
          </div>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Besoin initial (STB)</CardTitle>
                {vue.parcours.stb.soumis ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" aria-hidden /> Soumise
                  </Badge>
                ) : (
                  <Badge variant="outline" className="gap-1">
                    <Clock className="size-3" aria-hidden /> En attente
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Document rédigé par le porteur de projet — consultation et téléchargement uniquement.
                {vue.parcours.stb.soumisLe && ` Soumise le ${formaterDate(vue.parcours.stb.soumisLe)}.`}
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {vue.parcours.stb.soumis || vue.parcours.stb.casUsage.trim().length > 0 ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${vue.projet.id}/documents/STB?format=pdf`}>
                        <Download className="size-3.5" aria-hidden /> Télécharger la STB (PDF)
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${vue.projet.id}/documents/STB?format=odt`}>
                        <Download className="size-3.5" aria-hidden /> LibreOffice (.odt)
                      </a>
                    </Button>
                  </div>

                  {docSTB.stbOfficiel && <FeuilleStbOfficielle stb={docSTB.stbOfficiel} />}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  La STB n&apos;a pas encore été déposée par le porteur de projet.
                </p>
              )}
            </CardContent>
          </Card>
        ))}

      {ongletDoc === "cdc" &&
        (vue.droitsParcours.peutEditerCDC ? (
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Cahier des Charges (CDC)</CardTitle>
                  <Badge variant={vue.parcours.cdc.statut === "FINALISE" ? "success" : "outline"}>
                    {vue.parcours.cdc.statut === "NON_REQUIS"
                      ? "Non requis"
                      : vue.parcours.cdc.statut === "FINALISE"
                        ? "Finalisé"
                        : vue.parcours.cdc.statut === "EN_COURS"
                          ? "En cours"
                          : "Non démarré"}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Document facultatif rédigé par la cellule si le besoin demande plus de précisions techniques avant de passer commande.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
                  <span className="text-xs font-medium text-muted-foreground">Choix rapide :</span>
                  <Button type="button" size="sm" variant="outline" disabled={enCours} onClick={() => sauverCDC("NON_REQUIS")}>
                    Pas besoin de CDC
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={enCours} onClick={() => sauverCDC("EN_COURS")}>
                    En cours de rédaction
                  </Button>
                  <Button type="button" size="sm" disabled={enCours} onClick={() => sauverCDC("FINALISE")}>
                    Finaliser le CDC
                  </Button>
                </div>

                <div className="flex flex-col gap-1">
                  <Label htmlFor="cdc-per">Périmètre du projet</Label>
                  <Textarea
                    id="cdc-per"
                    value={perimetreFonctionnel}
                    onChange={(e) => setPerimetreFonctionnel(e.target.value)}
                    disabled={cdcStatut === "NON_REQUIS"}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="cdc-exi">Exigences techniques</Label>
                  <Textarea
                    id="cdc-exi"
                    value={exigencesTechniques}
                    onChange={(e) => setExigencesTechniques(e.target.value)}
                    disabled={cdcStatut === "NON_REQUIS"}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="cdc-liv">Livrables attendus</Label>
                  <Textarea
                    id="cdc-liv"
                    value={livrablesAttendus}
                    onChange={(e) => setLivrablesAttendus(e.target.value)}
                    disabled={cdcStatut === "NON_REQUIS"}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="cdc-cri">Critères de validation</Label>
                  <Textarea
                    id="cdc-cri"
                    value={criteresValidation}
                    onChange={(e) => setCriteresValidation(e.target.value)}
                    disabled={cdcStatut === "NON_REQUIS"}
                  />
                </div>

                <Button type="button" disabled={enCours} onClick={() => sauverCDC()} className="w-fit">
                  <Save className="size-4" aria-hidden />
                  {enCours ? "Enregistrement…" : "Enregistrer le CDC"}
                </Button>
              </CardContent>
            </Card>

            <ApercuDocument document={docCDC} urlEnregistreBase={`/api/projets/${vue.projet.id}/documents/CDC`} />
          </div>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Cahier des Charges (CDC)</CardTitle>
                <Badge variant={vue.parcours.cdc.statut === "FINALISE" ? "success" : "outline"}>
                  {vue.parcours.cdc.statut === "NON_REQUIS"
                    ? "Non requis"
                    : vue.parcours.cdc.statut === "FINALISE"
                      ? "Finalisé par la cellule"
                      : vue.parcours.cdc.statut === "EN_COURS"
                        ? "En cours de rédaction"
                        : "Non démarré"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Document facultatif préparé par la cellule.
              </p>
            </CardHeader>
            <CardContent>
              {vue.parcours.cdc.statut === "EN_COURS" || vue.parcours.cdc.statut === "FINALISE" ? (
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/projets/${vue.projet.id}/documents/CDC?format=pdf`}>
                      <Download className="size-3.5" aria-hidden /> Télécharger le CDC (PDF)
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/projets/${vue.projet.id}/documents/CDC?format=odt`}>
                      <Download className="size-3.5" aria-hidden /> LibreOffice (.odt)
                    </a>
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {vue.parcours.cdc.statut === "NON_REQUIS"
                    ? "La cellule a indiqué qu'un cahier des charges n'est pas nécessaire pour ce projet."
                    : "Aucun cahier des charges disponible en téléchargement pour le moment."}
                </p>
              )}
            </CardContent>
          </Card>
        ))}

      {ongletDoc === "fiche" && (
        <div className={vue.droitsParcours.peutTelechargerFicheDescriptive ? "grid gap-6 xl:grid-cols-[0.85fr_1.15fr]" : "grid gap-6"}>
          <Card>
            <CardHeader>
              <CardTitle>Avancement automatique de la Fiche récapitulative</CardTitle>
              <p className="text-sm text-muted-foreground">
                Cette fiche se complète automatiquement tout au long du projet à chaque étape validée.
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div>
                <div className="mb-1 flex items-center justify-between text-sm font-medium">
                  <span>Complétion globale</span>
                  <span>
                    {completion.sectionsCompletes} / {completion.sectionsTotal} blocs ({completion.pourcentage} %)
                  </span>
                </div>
                <Progress valeur={completion.pourcentage} />
              </div>

              <ul className="divide-y rounded-lg border">
                {completion.details.map((d) => (
                  <li key={d.libelle} className="flex items-center justify-between px-3 py-2.5 text-sm">
                    <span>{d.libelle}</span>
                    {d.complete ? (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="size-3" aria-hidden /> Complété
                      </Badge>
                    ) : (
                      <Badge variant="outline">En attente</Badge>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {vue.droitsParcours.peutTelechargerFicheDescriptive && (
            <ApercuDocument
              document={docFiche}
              urlEnregistreBase={`/api/projets/${vue.projet.id}/documents/FICHE_DESCRIPTIVE`}
            />
          )}
        </div>
      )}
    </div>
  );
}
