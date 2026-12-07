"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Clock, Download, Save } from "lucide-react";
import { calculerCompletionFicheDescriptive } from "@/domain";
import {
  construireDocumentCDC,
  construireDocumentFicheDescriptive,
  construireDocumentSTB,
} from "@/lib/documents/templates";
import { actionEnregistrerCDC, actionEnregistrerSTB } from "@/app/(app)/projets/parcours-actions";
import type { ParcoursProjetVue } from "@/server/services/parcours";
import { ApercuDocument } from "./apercu-document";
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

  // État STB
  const [serviceDemandeur, setServiceDemandeur] = useState(vue.parcours.stb.serviceDemandeur);
  const [contexte, setContexte] = useState(vue.parcours.stb.contexte);
  const [besoinFonctionnel, setBesoinFonctionnel] = useState(vue.parcours.stb.besoinFonctionnel);
  const [utilisateursCibles, setUtilisateursCibles] = useState(vue.parcours.stb.utilisateursCibles);
  const [contraintesTechniques, setContraintesTechniques] = useState(vue.parcours.stb.contraintesTechniques);
  const [urgence, setUrgence] = useState<"NORMALE" | "PRIORITAIRE" | "CRITIQUE">(vue.parcours.stb.urgence);
  const [dateSouhaitee, setDateSouhaitee] = useState(vue.parcours.stb.dateSouhaitee ?? "");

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
      serviceDemandeur,
      contexte,
      besoinFonctionnel,
      utilisateursCibles,
      contraintesTechniques,
      urgence,
      dateSouhaitee: dateSouhaitee || null,
    }),
    [besoinFonctionnel, contexte, contraintesTechniques, dateSouhaitee, serviceDemandeur, urgence, utilisateursCibles, vue.parcours.stb],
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
        serviceDemandeur,
        contexte,
        besoinFonctionnel,
        utilisateursCibles,
        contraintesTechniques,
        urgence,
        dateSouhaitee: dateSouhaitee || null,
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

      {/* Navigation document + Fiche descriptive progressive */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "stb" as const, libelle: "1. Besoin opérateur (STB)" },
            { id: "cdc" as const, libelle: "2. Cahier des charges (facultatif)" },
            { id: "fiche" as const, libelle: `Fiche descriptive (${completion.pourcentage} %)` },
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
                <Download className="size-3.5" aria-hidden /> Fiche descriptive PDF
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/projets/${vue.projet.id}/documents/FICHE_DESCRIPTIVE?format=odt`}>
                <Download className="size-3.5" aria-hidden /> Fiche LibreOffice (.odt)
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
                <CardTitle>Spécification Technique de Besoin (STB)</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Formulaire d&apos;expression de besoin initial, modifiable uniquement par le porteur de projet (ou le créateur du projet).
                </p>
              </CardHeader>
              <CardContent>
                <form onSubmit={sauverSTB} className="flex flex-col gap-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-srv">Service demandeur</Label>
                      <Input
                        id="e-stb-srv"
                        value={serviceDemandeur}
                        onChange={(e) => setServiceDemandeur(e.target.value)}
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="e-stb-urg">Priorité</Label>
                      <Select
                        id="e-stb-urg"
                        value={urgence}
                        onChange={(e) => setUrgence(e.target.value as "NORMALE" | "PRIORITAIRE" | "CRITIQUE")}
                      >
                        <option value="NORMALE">Normale</option>
                        <option value="PRIORITAIRE">Prioritaire</option>
                        <option value="CRITIQUE">Critique</option>
                      </Select>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-date">Échéance souhaitée</Label>
                    <Input
                      id="e-stb-date"
                      type="date"
                      value={dateSouhaitee}
                      onChange={(e) => setDateSouhaitee(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-ctx">Contexte</Label>
                    <Textarea
                      id="e-stb-ctx"
                      value={contexte}
                      onChange={(e) => setContexte(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-bes">Besoin fonctionnel</Label>
                    <Textarea
                      id="e-stb-bes"
                      className="min-h-24"
                      value={besoinFonctionnel}
                      onChange={(e) => setBesoinFonctionnel(e.target.value)}
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-cib">Utilisateurs cibles</Label>
                    <Input
                      id="e-stb-cib"
                      value={utilisateursCibles}
                      onChange={(e) => setUtilisateursCibles(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="e-stb-ctr">Contraintes techniques</Label>
                    <Textarea
                      id="e-stb-ctr"
                      value={contraintesTechniques}
                      onChange={(e) => setContraintesTechniques(e.target.value)}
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
                <CardTitle>Spécification Technique de Besoin (STB)</CardTitle>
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
                Document rédigé par le porteur de projet (ou le créateur du projet) — consultation et téléchargement seuls.
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {vue.parcours.stb.soumis || vue.parcours.stb.besoinFonctionnel.trim().length > 0 ? (
                <>
                  <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-sm text-muted-foreground">
                    {vue.contexteDoc.porteurNom && (
                      <span>
                        Porteur : <span className="font-medium text-foreground">{vue.contexteDoc.porteurNom}</span>
                      </span>
                    )}
                    {vue.parcours.stb.serviceDemandeur && (
                      <span>
                        Service demandeur :{" "}
                        <span className="font-medium text-foreground">{vue.parcours.stb.serviceDemandeur}</span>
                      </span>
                    )}
                    <span>
                      Priorité :{" "}
                      <span className="font-medium text-foreground">
                        {vue.parcours.stb.urgence === "CRITIQUE"
                          ? "Critique"
                          : vue.parcours.stb.urgence === "PRIORITAIRE"
                            ? "Prioritaire"
                            : "Normale"}
                      </span>
                    </span>
                    {vue.parcours.stb.dateSouhaitee && (
                      <span>
                        Échéance souhaitée :{" "}
                        <span className="font-medium text-foreground">{formaterDate(vue.parcours.stb.dateSouhaitee)}</span>
                      </span>
                    )}
                    {vue.parcours.stb.soumisLe && (
                      <span>
                        Soumise le :{" "}
                        <span className="font-medium text-foreground">{formaterDate(vue.parcours.stb.soumisLe)}</span>
                      </span>
                    )}
                  </div>

                  {(vue.parcours.stb.contexte.trim() ||
                    vue.parcours.stb.besoinFonctionnel.trim() ||
                    vue.parcours.stb.utilisateursCibles.trim() ||
                    vue.parcours.stb.contraintesTechniques.trim()) && (
                    <dl className="grid gap-3 rounded-lg border bg-muted/20 p-4 text-sm">
                      {vue.parcours.stb.contexte.trim() && (
                        <div>
                          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Contexte
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-line text-foreground">{vue.parcours.stb.contexte}</dd>
                        </div>
                      )}
                      {vue.parcours.stb.besoinFonctionnel.trim() && (
                        <div>
                          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Besoin fonctionnel
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-line text-foreground">
                            {vue.parcours.stb.besoinFonctionnel}
                          </dd>
                        </div>
                      )}
                      {vue.parcours.stb.utilisateursCibles.trim() && (
                        <div>
                          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Utilisateurs cibles
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-line text-foreground">
                            {vue.parcours.stb.utilisateursCibles}
                          </dd>
                        </div>
                      )}
                      {vue.parcours.stb.contraintesTechniques.trim() && (
                        <div>
                          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Contraintes techniques
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-line text-foreground">
                            {vue.parcours.stb.contraintesTechniques}
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}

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
                  Document facultatif rédigé par la cellule à partir de la STB, téléchargeable en LibreOffice (.odt) ou PDF.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
                  <span className="text-xs font-medium text-muted-foreground">Statut rapide :</span>
                  <Button type="button" size="sm" variant="outline" disabled={enCours} onClick={() => sauverCDC("NON_REQUIS")}>
                    Marquer non requis
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={enCours} onClick={() => sauverCDC("EN_COURS")}>
                    En cours de rédaction
                  </Button>
                  <Button type="button" size="sm" disabled={enCours} onClick={() => sauverCDC("FINALISE")}>
                    Finaliser le CDC
                  </Button>
                </div>

                <div className="flex flex-col gap-1">
                  <Label htmlFor="cdc-per">Périmètre fonctionnel détaillé</Label>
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
                Document facultatif géré par la cellule technique.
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
              <CardTitle>Avancement automatique de la Fiche descriptive</CardTitle>
              <p className="text-sm text-muted-foreground">
                La fiche descriptive se remplit automatiquement dès le début du projet avec chaque étape validée.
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
