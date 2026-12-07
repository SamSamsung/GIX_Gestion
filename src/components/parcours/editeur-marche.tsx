"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, Check, CheckCircle2, Clock, Download, Lock, RotateCcw, Save, Send, ShieldCheck } from "lucide-react";
import type { EtatAction } from "@/lib/etat-action";
import { LIBELLE_STATUT_ADMIN, StatutBrancheAdmin } from "@/domain";
import { construireDocumentCCAP, construireDocumentCCTP } from "@/lib/documents/templates";
import { formaterDate, formaterMontant } from "@/lib/utils";
import {
  actionDeposerCCAPSigne,
  actionEnregistrerCCAP,
  actionEnregistrerCCTP,
  actionRelireCCTP,
  actionValiderDepotMarche,
} from "@/app/(app)/projets/parcours-actions";
import type { ParcoursProjetVue } from "@/server/services/parcours";
import { ApercuDocument } from "./apercu-document";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";

export function EditeurMarche({ vue }: { vue: ParcoursProjetVue }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);

  const { parcours, projet, droitsParcours } = vue;
  const st = parcours.statutAdmin;

  // CCTP (cellule)
  const [objetMarche, setObjetMarche] = useState(parcours.cctp.objetMarche);
  const [descriptionTechnique, setDescriptionTechnique] = useState(parcours.cctp.descriptionTechnique);
  const [clausesTechniques, setClausesTechniques] = useState(parcours.cctp.clausesTechniques);
  const [delaisExecution, setDelaisExecution] = useState(parcours.cctp.delaisExecution);
  const [criteresAttribution, setCriteresAttribution] = useState(parcours.cctp.criteresAttribution);
  const [commentaireSoumission, setCommentaireSoumission] = useState("");

  // Relecture SA
  const [commentaireSA, setCommentaireSA] = useState("");

  // CCAP (SA)
  const [clausesAdministratives, setClausesAdministratives] = useState(parcours.ccap.clausesAdministratives);
  const [penalitesRetard, setPenalitesRetard] = useState(parcours.ccap.penalitesRetard);
  const [modalitesPaiement, setModalitesPaiement] = useState(parcours.ccap.modalitesPaiement);
  const [garantiesAssurances, setGarantiesAssurances] = useState(parcours.ccap.garantiesAssurances);

  // Dépôt marché + Acte d'engagement signé (SA)
  const [referenceMarche, setReferenceMarche] = useState(parcours.marche.referenceMarche);
  const [dateDepot, setDateDepot] = useState(parcours.marche.dateDepot ?? new Date().toISOString().slice(0, 10));
  const [ccapSigneNomFichier, setCcapSigneNomFichier] = useState(parcours.marche.ccapSigneNomFichier ?? "");
  const [dateSignatureActe, setDateSignatureActe] = useState(
    parcours.marche.dateSignatureActe ?? new Date().toISOString().slice(0, 10),
  );
  const [montantEngageEuros, setMontantEngageEuros] = useState(
    parcours.marche.montantEngageCentimes !== null ? String(Math.round(parcours.marche.montantEngageCentimes / 100)) : "",
  );
  const [commentaireActe, setCommentaireActe] = useState(parcours.marche.commentaireActe);

  const parcoursCCTPBrouillon = useMemo(
    () => ({
      ...parcours,
      cctp: {
        ...parcours.cctp,
        objetMarche,
        descriptionTechnique,
        clausesTechniques,
        delaisExecution,
        criteresAttribution,
      },
    }),
    [clausesTechniques, criteresAttribution, delaisExecution, descriptionTechnique, objetMarche, parcours],
  );

  const parcoursCCAPBrouillon = useMemo(
    () => ({
      ...parcoursCCTPBrouillon,
      ccap: {
        ...parcours.ccap,
        clausesAdministratives,
        penalitesRetard,
        modalitesPaiement,
        garantiesAssurances,
      },
    }),
    [clausesAdministratives, garantiesAssurances, modalitesPaiement, parcours.ccap, parcoursCCTPBrouillon, penalitesRetard],
  );

  const docCCTP = useMemo(() => construireDocumentCCTP(vue.contexteDoc, parcoursCCTPBrouillon), [parcoursCCTPBrouillon, vue.contexteDoc]);
  const docCCAP = useMemo(() => construireDocumentCCAP(vue.contexteDoc, parcoursCCAPBrouillon), [parcoursCCAPBrouillon, vue.contexteDoc]);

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

  const ccapEditableParSA =
    droitsParcours.peutGererSA &&
    (st === StatutBrancheAdmin.CCTP_VALIDE || st === StatutBrancheAdmin.CCAP_REDIGE);
  const depotValideParSA =
    droitsParcours.peutGererSA &&
    (st === StatutBrancheAdmin.CCAP_REDIGE || st === StatutBrancheAdmin.MARCHE_DEPOSE);
  const acteSignableParSA = droitsParcours.peutGererSA && st === StatutBrancheAdmin.MARCHE_DEPOSE;

  const cctpValideParSA =
    st === StatutBrancheAdmin.CCTP_VALIDE ||
    st === StatutBrancheAdmin.CCAP_REDIGE ||
    st === StatutBrancheAdmin.MARCHE_DEPOSE ||
    st === StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE;
  const cctpTelechargeable =
    parcours.cctp.version > 0 || parcours.cctp.descriptionTechnique.trim().length > 0;
  const ccapValide =
    st === StatutBrancheAdmin.CCAP_REDIGE ||
    st === StatutBrancheAdmin.MARCHE_DEPOSE ||
    st === StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE;

  return (
    <div className="flex flex-col gap-6">
      {notice && (
        <Alert variant={notice.type === "ok" ? "succes" : "erreur"}>
          <p>{notice.texte}</p>
        </Alert>
      )}

      {vue.pointNonRetour && (
        <Alert variant="succes" className="border-emerald-600/60 bg-emerald-50 text-emerald-950">
          <Lock className="size-4" aria-hidden />
          <div>
            <p className="font-semibold">
              Acte d&apos;engagement signé — Point de non-retour sur le financement atteint
            </p>
            <p className="mt-1 text-sm">
              Le CCAP signé ({parcours.marche.ccapSigneNomFichier ?? "pièce déposée"}) a été enregistré le{" "}
              {formaterDate(parcours.marche.dateSignatureActe)}
              {parcours.marche.montantEngageCentimes !== null
                ? ` pour un montant engagé de ${formaterMontant(parcours.marche.montantEngageCentimes)}`
                : ""}
              . Le projet ne peut plus être supprimé et le budget engagé ne peut plus être abaissé sous ce seuil.
            </p>
          </div>
        </Alert>
      )}

      {st === StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES && (
        <Alert variant="attention">
          <AlertTriangle className="size-4" aria-hidden />
          <div>
            <p className="font-semibold">La Section Administration demande des modifications sur le CCTP</p>
            <p className="mt-1 text-sm">
              Consultez les remarques ci-dessous, mettez à jour le CCTP puis soumettez la nouvelle version à la SA.
            </p>
          </div>
        </Alert>
      )}

      {/* Bandeau statut de la branche admin */}
      <Card className="py-4">
        <CardContent className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-sm font-semibold">État courant :</span>
          <Badge
            variant={st === StatutBrancheAdmin.CCTP_SOUMIS_SA ? "warning" : "secondary"}
            className={
              vue.pointNonRetour
                ? "border-emerald-800/30 bg-emerald-800 text-white hover:bg-emerald-800"
                : undefined
            }
          >
            {LIBELLE_STATUT_ADMIN[st]}
          </Badge>
          {parcours.marche.referenceMarche && (
            <span className="text-muted-foreground">Référence marché : {parcours.marche.referenceMarche}</span>
          )}
        </CardContent>
      </Card>

      {/* 1. CCTP (Cellule + boucle SA) */}
      {droitsParcours.peutEditerCCTP ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>1. Rédaction du CCTP (Cellule)</CardTitle>
                <Badge variant="outline">Version {Math.max(1, parcours.cctp.version)}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Cahier des Clauses Techniques Particulières rédigé par la cellule puis relu par la Section Administration (SA) jusqu&apos;à validation.
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-obj">Objet du marché *</Label>
                <Input
                  id="cctp-obj"
                  value={objetMarche}
                  onChange={(e) => setObjetMarche(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-desc">Description technique des besoins *</Label>
                <Textarea
                  id="cctp-desc"
                  className="min-h-24"
                  value={descriptionTechnique}
                  onChange={(e) => setDescriptionTechnique(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-clauses">Clauses techniques et normes applicables</Label>
                <Textarea
                  id="cctp-clauses"
                  value={clausesTechniques}
                  onChange={(e) => setClausesTechniques(e.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="cctp-delais">Délais d&apos;exécution</Label>
                  <Input
                    id="cctp-delais"
                    value={delaisExecution}
                    onChange={(e) => setDelaisExecution(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="cctp-crit">Critères d&apos;attribution</Label>
                  <Input
                    id="cctp-crit"
                    value={criteresAttribution}
                    onChange={(e) => setCriteresAttribution(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-note">Note à l&apos;attention de la SA (facultative)</Label>
                <Input
                  id="cctp-note"
                  value={commentaireSoumission}
                  onChange={(e) => setCommentaireSoumission(e.target.value)}
                  placeholder="Précisez les corrections apportées pour la SA…"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={enCours}
                  onClick={() =>
                    lancer(() =>
                      actionEnregistrerCCTP(
                        projet.id,
                        {
                          objetMarche,
                          descriptionTechnique,
                          clausesTechniques,
                          delaisExecution,
                          criteresAttribution,
                        },
                        false,
                      ),
                    )
                  }
                >
                  <Save className="size-4" aria-hidden /> Enregistrer brouillon
                </Button>
                <Button
                  type="button"
                  disabled={enCours}
                  onClick={() =>
                    lancer(() =>
                      actionEnregistrerCCTP(
                        projet.id,
                        {
                          objetMarche,
                          descriptionTechnique,
                          clausesTechniques,
                          delaisExecution,
                          criteresAttribution,
                          commentaireSoumission,
                        },
                        true,
                      ),
                    )
                  }
                >
                  <Send className="size-4" aria-hidden />
                  {st === StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES
                    ? "Resoumettre à la SA"
                    : "Soumettre à la SA pour relecture"}
                </Button>
              </div>

              {parcours.cctp.historiqueSA.length > 0 && (
                <div className="mt-2">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Historique de relecture (Cellule ⇄ SA)
                  </p>
                  <ul className="divide-y rounded-lg border text-xs">
                    {parcours.cctp.historiqueSA.map((h) => (
                      <li key={h.id} className="p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">
                            v{h.version} · {h.auteurNom}
                          </span>
                          <Badge
                            variant={
                              h.decision === "VALIDE"
                                ? "success"
                                : h.decision === "MODIFICATIONS_DEMANDEES"
                                  ? "danger"
                                  : "outline"
                            }
                          >
                            {h.decision === "VALIDE"
                              ? "Validé par SA"
                              : h.decision === "MODIFICATIONS_DEMANDEES"
                                ? "Modifications demandées"
                                : "Soumis"}
                          </Badge>
                        </div>
                        <p className="mt-1 text-muted-foreground">{h.commentaire}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{formaterDate(h.date)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <ApercuDocument document={docCCTP} urlEnregistreBase={`/api/projets/${projet.id}/documents/CCTP`} />
        </div>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>1. CCTP (Cellule)</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                {parcours.cctp.version > 0 && <Badge variant="outline">Version {parcours.cctp.version}</Badge>}
                {cctpValideParSA ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" aria-hidden /> Validé par la SA
                  </Badge>
                ) : st === StatutBrancheAdmin.CCTP_SOUMIS_SA ? (
                  <Badge variant="warning" className="gap-1">
                    <Clock className="size-3" aria-hidden /> Soumis à la SA (v{parcours.cctp.version})
                  </Badge>
                ) : st === StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES ? (
                  <Badge variant="danger">Modifications demandées</Badge>
                ) : (
                  <Badge variant="outline">En attente de soumission cellule</Badge>
                )}
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Cahier des Clauses Techniques Particulières rédigé par la cellule.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3.5 text-sm">
              <div className="flex flex-col gap-0.5">
                <p className="font-medium">{parcours.cctp.objetMarche || projet.nom}</p>
                <p className="text-xs text-muted-foreground">
                  {parcours.cctp.soumisLe
                    ? `Dernière soumission le ${formaterDate(parcours.cctp.soumisLe)}`
                    : "Brouillon non encore soumis à la SA"}
                </p>
              </div>
              {cctpTelechargeable && (
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/projets/${projet.id}/documents/CCTP?format=pdf`}>
                      <Download className="size-3.5" aria-hidden /> Télécharger le CCTP (PDF)
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/projets/${projet.id}/documents/CCTP?format=odt`}>
                      <Download className="size-3.5" aria-hidden /> LibreOffice (.odt)
                    </a>
                  </Button>
                </div>
              )}
            </div>

            {droitsParcours.peutGererSA && st === StatutBrancheAdmin.CCTP_SOUMIS_SA && (
              <div className="rounded-lg border-2 border-primary/40 bg-primary/5 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                  <ShieldCheck className="size-4 text-primary" aria-hidden /> Décision Section Administration (relecture CCTP)
                </p>
                <Label htmlFor="sa-comment">Commentaire / modifications demandées à la cellule</Label>
                <Textarea
                  id="sa-comment"
                  className="mt-1"
                  value={commentaireSA}
                  onChange={(e) => setCommentaireSA(e.target.value)}
                  placeholder="Obligatoire si vous demandez des modifications (10 caractères min.)."
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={enCours}
                    onClick={() => lancer(() => actionRelireCCTP(projet.id, "VALIDE", commentaireSA))}
                  >
                    <Check className="size-4" aria-hidden /> Valider le CCTP
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={enCours}
                    onClick={() => lancer(() => actionRelireCCTP(projet.id, "MODIFICATIONS_DEMANDEES", commentaireSA))}
                  >
                    <RotateCcw className="size-4" aria-hidden /> Demander des modifications
                  </Button>
                </div>
              </div>
            )}

            {parcours.cctp.historiqueSA.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Historique de relecture (Cellule ⇄ SA)
                </p>
                <ul className="divide-y rounded-lg border text-xs">
                  {parcours.cctp.historiqueSA.map((h) => (
                    <li key={h.id} className="p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">
                          v{h.version} · {h.auteurNom}
                        </span>
                        <Badge
                          variant={
                            h.decision === "VALIDE"
                              ? "success"
                              : h.decision === "MODIFICATIONS_DEMANDEES"
                                ? "danger"
                                : "outline"
                          }
                        >
                          {h.decision === "VALIDE"
                            ? "Validé par SA"
                            : h.decision === "MODIFICATIONS_DEMANDEES"
                              ? "Modifications demandées"
                              : "Soumis"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-muted-foreground">{h.commentaire}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{formaterDate(h.date)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 2. CCAP, Dépôt du marché & Acte d'engagement (SA) */}
      {droitsParcours.peutGererSA ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle>2. Rédaction du CCAP (Section Administration)</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Débloqué une fois le CCTP validé par la SA. Rédigé par la SA avant dépôt du marché.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="ccap-clauses">Clauses administratives particulières *</Label>
                  <Textarea
                    id="ccap-clauses"
                    value={clausesAdministratives}
                    onChange={(e) => setClausesAdministratives(e.target.value)}
                    disabled={!ccapEditableParSA}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="ccap-paiement">Modalités de paiement</Label>
                  <Input
                    id="ccap-paiement"
                    value={modalitesPaiement}
                    onChange={(e) => setModalitesPaiement(e.target.value)}
                    disabled={!ccapEditableParSA}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="ccap-penalites">Pénalités de retard</Label>
                    <Input
                      id="ccap-penalites"
                      value={penalitesRetard}
                      onChange={(e) => setPenalitesRetard(e.target.value)}
                      disabled={!ccapEditableParSA}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="ccap-garanties">Garanties et assurances</Label>
                    <Input
                      id="ccap-garanties"
                      value={garantiesAssurances}
                      onChange={(e) => setGarantiesAssurances(e.target.value)}
                      disabled={!ccapEditableParSA}
                    />
                  </div>
                </div>
                {ccapEditableParSA && (
                  <Button
                    type="button"
                    disabled={enCours}
                    className="w-fit"
                    onClick={() =>
                      lancer(() =>
                        actionEnregistrerCCAP(projet.id, {
                          clausesAdministratives,
                          penalitesRetard,
                          modalitesPaiement,
                          garantiesAssurances,
                        }),
                      )
                    }
                  >
                    <Save className="size-4" aria-hidden /> Enregistrer le CCAP
                  </Button>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>3. Dépôt du marché &amp; CCAP signé (Acte d&apos;engagement)</CardTitle>
                <p className="text-sm text-muted-foreground">
                  La SA valide ici le dépôt effectué sur son logiciel de marchés, puis dépose le CCAP signé qui vaut engagement financier ferme (point de non-retour).
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <div className="flex flex-col gap-3 rounded-lg border p-3.5">
                  <p className="text-sm font-semibold">Étape 3a · Validation du dépôt du marché (SA)</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="marche-ref">Référence marché</Label>
                      <Input
                        id="marche-ref"
                        value={referenceMarche}
                        onChange={(e) => setReferenceMarche(e.target.value)}
                        disabled={!depotValideParSA}
                        placeholder="Ex. : M-2026-089"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="marche-date">Date de dépôt</Label>
                      <Input
                        id="marche-date"
                        type="date"
                        value={dateDepot}
                        onChange={(e) => setDateDepot(e.target.value)}
                        disabled={!depotValideParSA}
                      />
                    </div>
                  </div>
                  {depotValideParSA && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={enCours}
                      className="w-fit"
                      onClick={() =>
                        lancer(() => actionValiderDepotMarche(projet.id, { referenceMarche, dateDepot }))
                      }
                    >
                      <Check className="size-4" aria-hidden /> Valider le dépôt du marché
                    </Button>
                  )}
                </div>

                <div className="flex flex-col gap-3 rounded-lg border border-emerald-600/40 bg-emerald-50/60 p-3.5">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
                    <Lock className="size-4" aria-hidden /> Étape 3b · Dépôt du CCAP signé (Acte d&apos;engagement)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="acte-file">Nom / pièce du CCAP signé *</Label>
                      <Input
                        id="acte-file"
                        value={ccapSigneNomFichier}
                        onChange={(e) => setCcapSigneNomFichier(e.target.value)}
                        disabled={!acteSignableParSA}
                        placeholder="Ex. : CCAP-M-2026-089-signe.pdf"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="acte-date">Date de signature *</Label>
                      <Input
                        id="acte-date"
                        type="date"
                        value={dateSignatureActe}
                        onChange={(e) => setDateSignatureActe(e.target.value)}
                        disabled={!acteSignableParSA}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="acte-montant">Montant engagé (€)</Label>
                      <Input
                        id="acte-montant"
                        type="number"
                        min={0}
                        value={montantEngageEuros}
                        onChange={(e) => setMontantEngageEuros(e.target.value)}
                        disabled={!acteSignableParSA}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="acte-note">Commentaire</Label>
                      <Input
                        id="acte-note"
                        value={commentaireActe}
                        onChange={(e) => setCommentaireActe(e.target.value)}
                        disabled={!acteSignableParSA}
                      />
                    </div>
                  </div>
                  {acteSignableParSA && (
                    <Button
                      type="button"
                      disabled={enCours}
                      className="w-fit bg-emerald-800 text-white hover:bg-emerald-900"
                      onClick={() =>
                        lancer(() =>
                          actionDeposerCCAPSigne(projet.id, {
                            ccapSigneNomFichier,
                            dateSignatureActe,
                            montantEngageEuros: montantEngageEuros.trim() ? Number(montantEngageEuros) : null,
                            commentaireActe,
                          }),
                        )
                      }
                    >
                      <Lock className="size-4" aria-hidden /> Enregistrer le CCAP signé et notifier la cellule
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <ApercuDocument document={docCCAP} urlEnregistreBase={`/api/projets/${projet.id}/documents/CCAP`} />
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>2. CCAP (Section Administration)</CardTitle>
                {ccapValide ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" aria-hidden /> Rédigé par la SA
                  </Badge>
                ) : st === StatutBrancheAdmin.CCTP_VALIDE ? (
                  <Badge variant="warning" className="gap-1">
                    <Clock className="size-3" aria-hidden /> En cours de rédaction par la SA
                  </Badge>
                ) : (
                  <Badge variant="outline">En attente de validation du CCTP</Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Ce document relève exclusivement de la Section Administration.
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {ccapValide ? (
                <>
                  <p className="text-xs text-muted-foreground">
                    {parcours.ccap.redigeLe
                      ? `Rédigé et enregistré par la SA le ${formaterDate(parcours.ccap.redigeLe)}.`
                      : "Document validé par la Section Administration."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${projet.id}/documents/CCAP?format=pdf`}>
                        <Download className="size-3.5" aria-hidden /> Télécharger le CCAP (PDF)
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${projet.id}/documents/CCAP?format=odt`}>
                        <Download className="size-3.5" aria-hidden /> LibreOffice (.odt)
                      </a>
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Le lien de téléchargement apparaîtra ici dès que le CCAP aura été enregistré par la Section Administration.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Dépôt du marché &amp; CCAP signé (Section Administration)</CardTitle>
              <p className="text-sm text-muted-foreground">
                Suivi des validations administratives réalisées par la SA.
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div>
                  <p className="font-medium">Étape 3a · Dépôt du marché</p>
                  {parcours.marche.depotValide && (
                    <p className="text-xs text-muted-foreground">
                      Réf. {parcours.marche.referenceMarche || "—"} · déposé le {formaterDate(parcours.marche.dateDepot)}
                    </p>
                  )}
                </div>
                {parcours.marche.depotValide ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" aria-hidden /> Validé
                  </Badge>
                ) : (
                  <Badge variant="outline">En attente</Badge>
                )}
              </div>

              <div
                className={`flex flex-col gap-2.5 rounded-lg border p-3 ${
                  vue.pointNonRetour ? "border-emerald-500/60 bg-emerald-100/60" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">Étape 3b · CCAP signé (Acte d&apos;engagement)</p>
                    {vue.pointNonRetour && (
                      <p className="text-xs text-muted-foreground">
                        Pièce : {parcours.marche.ccapSigneNomFichier ?? "CCAP signé"} · signé le{" "}
                        {formaterDate(parcours.marche.dateSignatureActe)}
                        {parcours.marche.montantEngageCentimes !== null
                          ? ` (${formaterMontant(parcours.marche.montantEngageCentimes)} engagés)`
                          : ""}
                      </p>
                    )}
                  </div>
                  {vue.pointNonRetour ? (
                    <Badge className="gap-1 border-emerald-800/30 bg-emerald-800 text-white hover:bg-emerald-800">
                      <Lock className="size-3" aria-hidden /> Signé et déposé — Point de non-retour
                    </Badge>
                  ) : (
                    <Badge variant="outline">En attente de signature</Badge>
                  )}
                </div>

                {vue.pointNonRetour && (
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${projet.id}/documents/CCAP?format=pdf`}>
                        <Download className="size-3.5" aria-hidden /> CCAP / Acte (PDF)
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/projets/${projet.id}/documents/CCAP?format=odt`}>
                        <Download className="size-3.5" aria-hidden /> LibreOffice (.odt)
                      </a>
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
