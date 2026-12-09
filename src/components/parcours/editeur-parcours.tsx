"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Clock, Download, Save } from "lucide-react";
import {
  DIVISIONS_STB,
  PHASES_PLANNING_CDC_DEFAUT,
  calculerCompletionFicheDescriptive,
  creerFicheDescriptiveVide,
  type DonneesFicheDescriptive,
  type DonneesCDC,
} from "@/domain";
import { clonerSignatairesParDefaut } from "@/config/organisation";
import {
  construireDocumentCDC,
  construireDocumentFicheDescriptive,
  construireDocumentSTB,
} from "@/lib/documents/templates";
import {
  actionEnregistrerCDC,
  actionEnregistrerFicheDescriptive,
  actionEnregistrerSTB,
} from "@/app/(app)/projets/parcours-actions";
import { resoudreFicheProduit } from "@/lib/documents/fiche-produit";
import { EditeurFicheDescriptive } from "./editeur-fiche-descriptive";
import type { ParcoursProjetVue } from "@/server/services/parcours";
import { ApercuDocument, FeuilleStbOfficielle } from "./apercu-document";
import { EditeurCdc } from "./editeur-cdc";
import { LONGUEUR_MIN_CAS_USAGE, etapesSTB, type SaisieSTB } from "./champs-stb";
import { FormulaireEtapes } from "./formulaire-etapes";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formaterDate } from "@/lib/utils";

export function EditeurParcours({ vue }: { vue: ParcoursProjetVue }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);
  const [ongletDoc, setOngletDoc] = useState<"stb" | "cdc" | "fiche">("stb");

  // État STB officiel
  const [saisieStb, setSaisieStb] = useState<SaisieSTB>(() => ({
    dateEmission: vue.parcours.stb.dateEmission ?? "",
    delai: vue.parcours.stb.delai,
    priorite: vue.parcours.stb.priorite,
    budget: vue.parcours.stb.budget,
    division: vue.parcours.stb.division || DIVISIONS_STB[0] || "",
    specialite: vue.parcours.stb.specialite,
    poc: vue.parcours.stb.poc,
    casUsage: vue.parcours.stb.casUsage,
    contraintes: vue.parcours.stb.contraintes,
    developpementP1: vue.parcours.stb.developpementP1,
    developpementP2: vue.parcours.stb.developpementP2,
    developpementP3: vue.parcours.stb.developpementP3,
    divers: vue.parcours.stb.divers,
  }));
  const [etapeStb, setEtapeStb] = useState(0);
  // Étape affichée dans chaque formulaire : l’aperçu défile jusqu’à la section correspondante.
  const [sectionStb, setSectionStb] = useState<string>();
  const [sectionCdc, setSectionCdc] = useState<string>();
  const [sectionFiche, setSectionFiche] = useState<string>();

  // Compléments de la Fiche Descriptive Produit
  const [fiche, setFiche] = useState<DonneesFicheDescriptive>(
    () => vue.parcours.ficheDescriptive ?? creerFicheDescriptiveVide(),
  );

  // État CDC officiel (facultatif)
  const [cdcDraft, setCdcDraft] = useState<DonneesCDC>(() => ({
    ...vue.parcours.cdc,
    statut: vue.parcours.cdc.statut === "NON_DEMARRE" ? "EN_COURS" : vue.parcours.cdc.statut,
    rubriquesExigences:
      vue.parcours.cdc.rubriquesExigences.length > 0
        ? vue.parcours.cdc.rubriquesExigences
        : [{ id: "rub_1", titre: "", exigences: [{ id: "exi_1_1", priorite: "P", description: "" }] }],
    annexePlanningPhases:
      vue.parcours.cdc.annexePlanningPhases.length > 0
        ? vue.parcours.cdc.annexePlanningPhases
        : PHASES_PLANNING_CDC_DEFAUT.map((p) => ({ ...p })),
    signataires:
      vue.parcours.cdc.signataires && vue.parcours.cdc.signataires.length > 0
        ? vue.parcours.cdc.signataires
        : clonerSignatairesParDefaut(vue.projet.celluleId),
  }));

  const stbBrouillon = useMemo(
    () => ({ ...vue.parcours.stb, ...saisieStb, dateEmission: saisieStb.dateEmission || null }),
    [saisieStb, vue.parcours.stb],
  );

  const parcoursBrouillon = useMemo(
    () => ({ ...vue.parcours, stb: stbBrouillon, cdc: cdcDraft, ficheDescriptive: fiche }),
    [cdcDraft, fiche, stbBrouillon, vue.parcours],
  );

  const docSTB = useMemo(() => construireDocumentSTB(vue.contexteDoc, stbBrouillon), [stbBrouillon, vue.contexteDoc]);
  const docCDC = useMemo(() => construireDocumentCDC(vue.contexteDoc, cdcDraft), [cdcDraft, vue.contexteDoc]);
  const docFiche = useMemo(
    () =>
      construireDocumentFicheDescriptive(vue.contexteDoc, vue.projet, parcoursBrouillon, vue.reponsesSubjectives, {
        avancement: vue.avancement,
        budgetConsommeCentimes: vue.budgetConsommeCentimes,
      }),
    [
      parcoursBrouillon,
      vue.avancement,
      vue.budgetConsommeCentimes,
      vue.contexteDoc,
      vue.projet,
      vue.reponsesSubjectives,
    ],
  );

  const ficheAuto = useMemo(
    () =>
      resoudreFicheProduit(
        {
          projet: vue.projet,
          parcours: parcoursBrouillon,
          reponses: vue.reponsesSubjectives,
          celluleNom: vue.contexteDoc.celluleNom,
          programmeNom: vue.contexteDoc.programmeNom,
        },
        creerFicheDescriptiveVide(),
      ),
    [parcoursBrouillon, vue.contexteDoc, vue.projet, vue.reponsesSubjectives],
  );

  const sauverFiche = () => {
    setNotice(null);
    startTransition(async () => {
      const { redigeParId: _r, derniereMajLe: _d, ...contenu } = fiche;
      const res = await actionEnregistrerFicheDescriptive(vue.projet.id, contenu);
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "Fiche mise à jour." });
        router.refresh();
      } else {
        setNotice({ type: "err", texte: res.message ?? "Impossible d'enregistrer la fiche." });
      }
    });
  };

  const completion = useMemo(
    () => calculerCompletionFicheDescriptive(vue.projet, parcoursBrouillon),
    [parcoursBrouillon, vue.projet],
  );

  const sauverSTB = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (saisieStb.casUsage.trim().length < LONGUEUR_MIN_CAS_USAGE) {
      setNotice({ type: "err", texte: "Décrivez le cas d'usage du projet." });
      setEtapeStb(1);
      return;
    }
    startTransition(async () => {
      const res = await actionEnregistrerSTB(vue.projet.id, {
        ...saisieStb,
        dateEmission: saisieStb.dateEmission || null,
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
    const cible = statutForce ?? (cdcDraft.statut === "NON_DEMARRE" ? "EN_COURS" : cdcDraft.statut);
    const prochainCdc: DonneesCDC = { ...cdcDraft, statut: cible };
    setCdcDraft(prochainCdc);
    startTransition(async () => {
      const res = await actionEnregistrerCDC(vue.projet.id, {
        statut: cible,
        objet: prochainCdc.objet,
        justificationBesoin: prochainCdc.justificationBesoin,
        anneeNotificationMarche: prochainCdc.anneeNotificationMarche,
        modifications: prochainCdc.modifications,
        documentsReference: prochainCdc.documentsReference,
        sigles: prochainCdc.sigles,
        contexteBesoin: prochainCdc.contexteBesoin,
        correspondants: prochainCdc.correspondants,
        rubriquesExigences: prochainCdc.rubriquesExigences,
        annexeSchemaDescription: prochainCdc.annexeSchemaDescription,
        annexeSchemaImageDataUrl: prochainCdc.annexeSchemaImageDataUrl,
        annexeSchemaImageNom: prochainCdc.annexeSchemaImageNom,
        annexePlanningPhases: prochainCdc.annexePlanningPhases,
        signataires: prochainCdc.signataires,
      });
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "CDC mis à jour." });
        router.refresh();
      } else {
        setNotice({ type: "err", texte: res.message ?? "Impossible d'enregistrer le CDC." });
      }
    });
  };

  const avancementFiche = (
    <>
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
    </>
  );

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
            { id: "fiche" as const, libelle: `Fiche descriptive produit (${completion.pourcentage} %)` },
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
            <FormulaireEtapes
              titre="Besoin initial (STB)"
              sousTitre="Seul le porteur de projet peut modifier cette fiche. Les changements apparaissent en direct à droite."
              etape={etapeStb}
              onEtapeChange={setEtapeStb}
              onEtapeActive={setSectionStb}
              onSubmit={sauverSTB}
              etapes={etapesSTB({ valeur: saisieStb, onChange: setSaisieStb, prefixe: "e-stb", avecDate: true })}
              actions={
                <Button type="submit" size="sm" disabled={enCours}>
                  <Save className="size-4" aria-hidden />
                  {enCours ? "Enregistrement…" : "Enregistrer la STB"}
                </Button>
              }
            />

            <ApercuDocument
              document={docSTB}
              section={sectionStb}
              urlEnregistreBase={`/api/projets/${vue.projet.id}/documents/STB`}
            />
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
                      <a href={`/api/projets/${vue.projet.id}/documents/STB?format=ods`}>
                        <Download className="size-3.5" aria-hidden /> LibreOffice (.ods)
                      </a>
                    </Button>
                  </div>

                  {docSTB.stbOfficiel && (
                    <FeuilleStbOfficielle stb={docSTB.stbOfficiel} celluleId={vue.projet.celluleId} />
                  )}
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
            <EditeurCdc
              cdc={cdcDraft}
              statutAffiche={vue.parcours.cdc.statut}
              nomProjet={vue.projet.nom}
              celluleId={vue.projet.celluleId}
              onChange={setCdcDraft}
              onEnregistrer={sauverCDC}
              enCours={enCours}
              onEtapeActive={setSectionCdc}
            />

            <ApercuDocument
              document={docCDC}
              section={sectionCdc}
              urlEnregistreBase={`/api/projets/${vue.projet.id}/documents/CDC`}
            />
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
              <p className="text-sm text-muted-foreground">Document facultatif préparé par la cellule.</p>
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
        <div
          className={
            vue.droitsParcours.peutTelechargerFicheDescriptive
              ? "grid gap-6 xl:grid-cols-[0.95fr_1.05fr]"
              : "grid gap-6"
          }
        >
          {vue.droitsParcours.peutEditerFicheDescriptive ? (
            <EditeurFicheDescriptive
              fiche={fiche}
              auto={ficheAuto}
              disabled={enCours}
              onChange={setFiche}
              onEtapeActive={setSectionFiche}
              etapesAvant={[
                {
                  id: "avancement",
                  titre: "Avancement",
                  description: "La fiche se complète automatiquement à chaque étape validée du projet.",
                  complete: completion.pourcentage === 100,
                  contenu: avancementFiche,
                },
              ]}
              actions={
                <Button type="button" size="sm" disabled={enCours} onClick={sauverFiche}>
                  <Save className="size-4" aria-hidden />
                  {enCours ? "Enregistrement…" : "Enregistrer la fiche"}
                </Button>
              }
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Avancement automatique de la Fiche descriptive produit</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Cette fiche se complète automatiquement tout au long du projet à chaque étape validée.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">{avancementFiche}</CardContent>
            </Card>
          )}

          {vue.droitsParcours.peutTelechargerFicheDescriptive && (
            <ApercuDocument
              document={docFiche}
              section={sectionFiche}
              urlEnregistreBase={`/api/projets/${vue.projet.id}/documents/FICHE_DESCRIPTIVE`}
            />
          )}
        </div>
      )}
    </div>
  );
}
