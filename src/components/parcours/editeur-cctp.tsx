"use client";

import type { ReactNode } from "react";
import { FileInput, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  AIDES_REDACTION_CCTP,
  clauseEditable,
  importerCdcDansCctp,
  type ClauseCCTP,
  type ContenuCCTP,
  type DonneesCDC,
  type FournitureCCTP,
  type PosteCCTP,
  type SigleCDC,
  type TermeCCTP,
} from "@/domain";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import {
  AideRedaction,
  ChampImage,
  EditeurClause,
  EditeurModifications,
  EditeurPhasesPlanning,
  EditeurRubriquesExigences,
  EditeurSignataires,
  ListeDeuxChamps,
  Rubrique,
  uid,
} from "./blocs-edition";
import { FormulaireEtapes, type EtapeFormulaire } from "./formulaire-etapes";

const CFG = CONFIG_ORGANISATION.cctp;
const AIDES = AIDES_REDACTION_CCTP;
const SDMAQ_DEFAUT = CFG.sdmaqParDefaut.map(clauseEditable);

/** Éditeur du CCTP, calqué sur le gabarit officiel (sections 1 à 13). */
export function EditeurCctp({
  contenu,
  nomProjet,
  celluleId,
  cdc,
  disabled,
  onChange,
  titre = "Cahier des Clauses Techniques Particulières (CCTP)",
  badge,
  sousTitre,
  actions,
  etapesApres = [],
  onEtapeActive,
}: {
  contenu: ContenuCCTP;
  nomProjet: string;
  celluleId?: string;
  cdc?: DonneesCDC | null;
  disabled?: boolean;
  onChange: (c: ContenuCCTP) => void;
  titre?: ReactNode;
  badge?: ReactNode;
  sousTitre?: ReactNode;
  actions?: ReactNode;
  /** Catégories ajoutées après les sections du gabarit (ex. envoi à la SA). */
  etapesApres?: EtapeFormulaire[];
  /** Identifiant de l’étape affichée, pour synchroniser l’aperçu. */
  onEtapeActive?: (id: string) => void;
}) {
  const c = contenu;
  const set = <K extends keyof ContenuCCTP>(k: K, v: ContenuCCTP[K]) => onChange({ ...c, [k]: v });
  const cdcExploitable =
    !!cdc &&
    cdc.statut !== "NON_REQUIS" &&
    (cdc.objet.trim() !== "" || cdc.rubriquesExigences.some((r) => r.exigences.some((e) => e.description.trim())));

  const majPoste = (id: string, f: (p: PosteCCTP) => PosteCCTP) =>
    set(
      "postes",
      c.postes.map((p) => (p.id === id ? f(p) : p)),
    );

  const entete = (
    <>
      {cdc !== undefined && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">
            Reprendre l’objet, le contexte, les documents, sigles, exigences, annexes et signataires du CDC.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || !cdcExploitable}
            title={cdcExploitable ? undefined : "Aucun CDC renseigné pour ce projet."}
            onClick={() => cdc && onChange(importerCdcDansCctp(c, cdc))}
          >
            <FileInput className="size-3.5" aria-hidden /> Importer depuis le CDC
          </Button>
        </div>
      )}
    </>
  );

  const etapes: EtapeFormulaire[] = [
    {
      id: "objet",
      titre: "Objet",
      description: "Page de garde et section 1.",
      complete: c.objet.trim() !== "",
      contenu: (
        <>
          {/* Page de garde & 1. Objet */}
          <Rubrique
            titre="Page de garde & 1. Objet"
            action={<span className="text-xs text-muted-foreground">Projet : {nomProjet}</span>}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cctp-objet">Objet *</Label>
              <AideRedaction texte={AIDES.objet} />
              <Textarea
                id="cctp-objet"
                rows={3}
                value={c.objet}
                disabled={disabled}
                onChange={(e) => set("objet", e.target.value)}
              />
            </div>
            <div className="grid gap-3 md:grid-cols-[1fr_190px]">
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-justif">Justification du besoin</Label>
                <Textarea
                  id="cctp-justif"
                  rows={2}
                  value={c.justificationBesoin}
                  disabled={disabled}
                  onChange={(e) => set("justificationBesoin", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-annee">Année prévue de notification</Label>
                <Input
                  id="cctp-annee"
                  value={c.anneeNotificationMarche}
                  placeholder="Ex. : 2027"
                  disabled={disabled}
                  onChange={(e) => set("anneeNotificationMarche", e.target.value)}
                />
              </div>
            </div>
            <EditeurModifications
              modifications={c.modifications}
              disabled={disabled}
              onChange={(m) => set("modifications", m)}
            />
          </Rubrique>
        </>
      ),
    },
    {
      id: "references",
      titre: "Références & terminologie",
      description: "Sections 2 et 3.",
      complete: c.documentsReference.trim() !== "" || c.termes.length > 0 || c.sigles.length > 0,
      contenu: (
        <>
          {/* 2. Documents de référence */}
          <Rubrique titre="2. Principaux documents de référence">
            <AideRedaction texte={AIDES.documentsReference} />
            <Textarea
              aria-label="Documents de référence"
              rows={3}
              placeholder="Un document par ligne"
              value={c.documentsReference}
              disabled={disabled}
              onChange={(e) => set("documentsReference", e.target.value)}
            />
          </Rubrique>

          {/* 3. Terminologie */}
          <Rubrique titre="3. Terminologie, sigles et abréviations">
            <Label className="text-xs">Termes</Label>
            <AideRedaction texte={AIDES.termes} />
            <ListeDeuxChamps<TermeCCTP>
              items={c.termes}
              champs={["terme", "definition"]}
              placeholders={["Terme", "Définition"]}
              libelleAjout="Ajouter un terme"
              vide="Aucun terme saisi."
              disabled={disabled}
              creer={() => ({ id: uid("ter"), terme: "", definition: "" })}
              onChange={(v) => set("termes", v)}
            />
            <Label className="mt-2 text-xs">Sigles</Label>
            <AideRedaction texte={AIDES.sigles} />
            <ListeDeuxChamps<SigleCDC>
              items={c.sigles}
              champs={["sigle", "signification"]}
              placeholders={["Sigle", "Signification"]}
              libelleAjout="Ajouter un sigle"
              vide="Aucun sigle saisi."
              disabled={disabled}
              creer={() => ({ id: uid("sig"), sigle: "", signification: "" })}
              onChange={(v) => set("sigles", v)}
            />
          </Rubrique>
        </>
      ),
    },
    {
      id: "contexte",
      titre: "Contexte & acteurs",
      description: "Sections 4 à 6 : contexte, parties prenantes et correspondants.",
      complete: c.contexteBesoin.trim() !== "",
      contenu: (
        <>
          {/* 4. Contexte */}
          <Rubrique titre="4. Contexte du besoin">
            <AideRedaction texte={AIDES.contexteBesoin} />
            <Textarea
              aria-label="Contexte du besoin"
              rows={3}
              value={c.contexteBesoin}
              disabled={disabled}
              onChange={(e) => set("contexteBesoin", e.target.value)}
            />
          </Rubrique>

          {/* 5. Parties prenantes & 6. Correspondants */}
          <Rubrique titre="5. Parties prenantes & 6. Correspondants">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-pa">5.1 Pouvoir adjudicateur</Label>
                <Input
                  id="cctp-pa"
                  value={c.pouvoirAdjudicateurNom}
                  disabled={disabled}
                  onChange={(e) => set("pouvoirAdjudicateurNom", e.target.value)}
                />
                <Input
                  aria-label="Adresse du pouvoir adjudicateur"
                  placeholder="Adresse (facultative)"
                  value={c.pouvoirAdjudicateurAdresse}
                  disabled={disabled}
                  onChange={(e) => set("pouvoirAdjudicateurAdresse", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-tit">5.2 Partenaire du projet (titulaire)</Label>
                <Input
                  id="cctp-tit"
                  placeholder="Laisser vide si non encore connu"
                  value={c.titulaireSociete}
                  disabled={disabled}
                  onChange={(e) => set("titulaireSociete", e.target.value)}
                />
                <Input
                  aria-label="Adresse du titulaire"
                  placeholder="Adresse du titulaire"
                  value={c.titulaireAdresse}
                  disabled={disabled}
                  onChange={(e) => set("titulaireAdresse", e.target.value)}
                />
              </div>
            </div>
            <AideRedaction texte={AIDES.correspondants} />
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-corr-a">Pour l’acheteur</Label>
                <Input
                  id="cctp-corr-a"
                  placeholder="Nom — organisme"
                  value={c.correspondantAcheteur}
                  disabled={disabled}
                  onChange={(e) => set("correspondantAcheteur", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="cctp-corr-t">Pour le titulaire</Label>
                <Input
                  id="cctp-corr-t"
                  placeholder="Nom — organisme"
                  value={c.correspondantTitulaire}
                  disabled={disabled}
                  onChange={(e) => set("correspondantTitulaire", e.target.value)}
                />
              </div>
            </div>
          </Rubrique>
        </>
      ),
    },
    {
      id: "exigences",
      titre: "Exigences",
      description: "Section 7 : exigences techniques regroupées par rubrique.",
      complete: c.rubriquesExigences.some((r) => r.exigences.some((e) => e.description.trim() !== "")),
      contenu: (
        <>
          {/* 7. Exigences */}
          <Rubrique titre="7. Exigences techniques">
            <AideRedaction texte={AIDES.rubriquesExigences} />
            <EditeurRubriquesExigences
              numeroSection={7}
              rubriques={c.rubriquesExigences}
              disabled={disabled}
              onChange={(r) => set("rubriquesExigences", r)}
            />
          </Rubrique>
        </>
      ),
    },
    {
      id: "execution",
      titre: "Exécution",
      description: "Section 8 : postes, échéances et fournitures.",
      complete: c.postes.some((p) => p.echeances.some((e) => e.activite.trim() !== "")),
      contenu: (
        <>
          {/* 8. Conditions d'exécution */}
          <Rubrique titre="8. Conditions d’exécution">
            <Label className="text-xs">8.1 Conditions d’exécution et de réalisation</Label>
            <AideRedaction texte={AIDES.postes} />
            {c.postes.map((p, pi) => (
              <div key={p.id} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
                <div className="flex items-center gap-2">
                  <Input
                    className="flex-1 font-medium"
                    aria-label={`Titre du poste ${pi + 1}`}
                    value={p.titre}
                    disabled={disabled}
                    onChange={(e) => majPoste(p.id, (x) => ({ ...x, titre: e.target.value }))}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={disabled}
                    aria-label={`Supprimer ${p.titre || `le poste ${pi + 1}`}`}
                    onClick={() =>
                      set(
                        "postes",
                        c.postes.filter((x) => x.id !== p.id),
                      )
                    }
                  >
                    <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                  </Button>
                </div>
                <ListeDeuxChamps
                  items={p.echeances}
                  champs={["echeance", "activite"]}
                  placeholders={["Échéance (ex. T0 + 6 semaines)", "Activité / livrable"]}
                  largeurPremier="200px"
                  libelleAjout="Ajouter une échéance"
                  vide="Aucune échéance."
                  disabled={disabled}
                  creer={() => ({ id: uid("ech"), echeance: "", activite: "" })}
                  onChange={(v) => majPoste(p.id, (x) => ({ ...x, echeances: v }))}
                />
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-fit"
              disabled={disabled}
              onClick={() =>
                set("postes", [
                  ...c.postes,
                  {
                    id: uid("poste"),
                    titre: `Poste ${c.postes.length + 1}`,
                    echeances: [{ id: uid("ech"), echeance: "", activite: "" }],
                  },
                ])
              }
            >
              <Plus className="size-3.5" aria-hidden /> Ajouter un poste
            </Button>

            <Label className="mt-2 text-xs" htmlFor="cctp-fourn-base">
              8.2 Fournitures attendues
            </Label>
            <Input
              id="cctp-fourn-base"
              value={c.clauseFournitureBase}
              disabled={disabled}
              onChange={(e) => set("clauseFournitureBase", e.target.value)}
            />
            <AideRedaction texte={AIDES.fournitures} />
            <ListeDeuxChamps<FournitureCCTP>
              items={c.fournitures}
              champs={["intitule", "description"]}
              placeholders={["Fourniture", "Description"]}
              largeurPremier="200px"
              libelleAjout="Ajouter une fourniture"
              vide="Aucune fourniture complémentaire."
              disabled={disabled}
              creer={() => ({ id: uid("four"), intitule: "", description: "" })}
              onChange={(v) => set("fournitures", v)}
            />
          </Rubrique>
        </>
      ),
    },
    {
      id: "qualite",
      titre: "Qualité",
      description: "Section 9 : management et assurance qualité.",
      complete: c.sdmaq.length > 0,
      contenu: (
        <>
          {/* 9. SDMAQ */}
          <Rubrique
            titre="9. Suivi de la démarche de management et assurance qualité"
            action={
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() =>
                  set(
                    "sdmaq",
                    SDMAQ_DEFAUT.map((x) => ({ ...x })),
                  )
                }
              >
                <RotateCcw className="size-3.5" aria-hidden /> Clauses standard
              </Button>
            }
          >
            <AideRedaction texte={AIDES.clausesModifiables} />
            {c.sdmaq.map((cl, i) => (
              <EditeurClause
                key={cl.id}
                libelle={`Clause ${i + 1}`}
                clause={cl}
                defaut={SDMAQ_DEFAUT.find((d) => d.id === cl.id)}
                disabled={disabled}
                onChange={(v) =>
                  set(
                    "sdmaq",
                    c.sdmaq.map((x) => (x.id === cl.id ? v : x)),
                  )
                }
                onSupprimer={() =>
                  set(
                    "sdmaq",
                    c.sdmaq.filter((x) => x.id !== cl.id),
                  )
                }
              />
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-fit"
              disabled={disabled}
              onClick={() =>
                set("sdmaq", [...c.sdmaq, { id: uid("sdmaq"), texte: "", points: "" } satisfies ClauseCCTP])
              }
            >
              <Plus className="size-3.5" aria-hidden /> Ajouter une clause
            </Button>
          </Rubrique>
        </>
      ),
    },
    {
      id: "livraison",
      titre: "Livraison & acceptation",
      description: "Sections 10 à 12.",
      complete: c.livraisonAdresse.trim() !== "" || c.livraisonReceveur.trim() !== "",
      contenu: (
        <>
          {/* 10. Livraison */}
          <Rubrique titre="10. Livraison">
            <Label className="text-xs">10.1 Conditions matérielles de livraison</Label>
            <div className="grid gap-2 md:grid-cols-3">
              <Input
                aria-label="Receveur"
                placeholder="Receveur"
                value={c.livraisonReceveur}
                disabled={disabled}
                onChange={(e) => set("livraisonReceveur", e.target.value)}
              />
              <Input
                aria-label="Adresse de livraison"
                placeholder="Adresse"
                value={c.livraisonAdresse}
                disabled={disabled}
                onChange={(e) => set("livraisonAdresse", e.target.value)}
              />
              <Input
                aria-label="Ville de livraison"
                placeholder="Code postal et ville"
                value={c.livraisonVille}
                disabled={disabled}
                onChange={(e) => set("livraisonVille", e.target.value)}
              />
            </div>
            <EditeurClause
              libelle="10.2 Bordereau de livraison"
              clause={c.bordereauLivraison}
              defaut={clauseEditable(CFG.bordereauLivraisonParDefaut)}
              disabled={disabled}
              onChange={(v) => set("bordereauLivraison", v)}
            />
          </Rubrique>

          {/* 11. Acceptation */}
          <Rubrique titre="11. Conditions d’acceptation">
            <EditeurClause
              libelle="11.1 Critères d’acceptation"
              clause={c.criteresAcceptation}
              defaut={clauseEditable(CFG.criteresAcceptationParDefaut)}
              disabled={disabled}
              onChange={(v) => set("criteresAcceptation", v)}
            />
            <EditeurClause
              libelle="11.2 Opérations de vérification"
              clause={c.operationsVerification}
              defaut={clauseEditable(CFG.operationsVerificationParDefaut)}
              disabled={disabled}
              onChange={(v) => set("operationsVerification", v)}
            />
            <div className="flex flex-col gap-1">
              <Label htmlFor="cctp-decisions" className="text-xs">
                11.3 Décisions à la suite des vérifications
              </Label>
              <Textarea
                id="cctp-decisions"
                rows={3}
                value={c.decisionsVerification}
                disabled={disabled}
                onChange={(e) => set("decisionsVerification", e.target.value)}
              />
            </div>
          </Rubrique>

          {/* 12. Garantie */}
          <Rubrique titre="12. Garantie">
            <Input
              aria-label="Garantie"
              value={c.garantie}
              disabled={disabled}
              onChange={(e) => set("garantie", e.target.value)}
            />
          </Rubrique>
        </>
      ),
    },
    {
      id: "annexes",
      titre: "Annexes & signataires",
      description: "Section 13 et signatures.",
      complete: c.signataires.length > 0,
      contenu: (
        <>
          {/* 13. Annexes */}
          <Rubrique titre="13. Annexes">
            <Label className="text-xs">13.1 Annexe 1 : Schéma générique</Label>
            <ChampImage
              dataUrl={c.annexeSchemaImageDataUrl}
              nom={c.annexeSchemaImageNom}
              libelleAjout="Ajouter un schéma"
              disabled={disabled}
              onChange={(url, nom) => onChange({ ...c, annexeSchemaImageDataUrl: url, annexeSchemaImageNom: nom })}
            />
            <Textarea
              aria-label="Légende du schéma"
              rows={2}
              placeholder="Légende ou précisions du schéma (facultatif)…"
              value={c.annexeSchemaDescription}
              disabled={disabled}
              onChange={(e) => set("annexeSchemaDescription", e.target.value)}
            />
            <Label className="mt-2 text-xs">13.2 Annexe 2 : Planning prévisionnel</Label>
            <EditeurPhasesPlanning
              phases={c.annexePlanningPhases}
              modele={CFG.phasesPlanningParDefaut}
              disabled={disabled}
              onChange={(p) => set("annexePlanningPhases", p)}
            />
          </Rubrique>

          <EditeurSignataires
            signataires={c.signataires}
            celluleId={celluleId}
            disabled={disabled}
            onChange={(s) => set("signataires", s)}
          />
        </>
      ),
    },
    ...etapesApres,
  ];

  return (
    <FormulaireEtapes
      onEtapeActive={onEtapeActive}
      titre={titre}
      badge={badge}
      sousTitre={sousTitre ?? `Projet : ${nomProjet} — une catégorie à la fois, passez à la suivante avec la flèche.`}
      entete={entete}
      etapes={etapes}
      actions={actions}
    />
  );
}
