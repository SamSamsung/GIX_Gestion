"use client";

import { Save } from "lucide-react";
import { AIDES_REDACTION_CDC, PHASES_PLANNING_CDC_DEFAUT, type DonneesCDC, type SigleCDC } from "@/domain";
import { obtenirConfigCellule } from "@/config/organisation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import {
  AideRedaction,
  ChampImage,
  EditeurModifications,
  EditeurPhasesPlanning,
  EditeurRubriquesExigences,
  EditeurSignataires,
  ListeDeuxChamps,
  Rubrique,
  uid,
} from "./blocs-edition";
import { FormulaireEtapes, type EtapeFormulaire } from "./formulaire-etapes";

export function EditeurCdc({
  cdc,
  statutAffiche,
  nomProjet,
  celluleId,
  onChange,
  onEnregistrer,
  enCours,
  onEtapeActive,
}: {
  cdc: DonneesCDC;
  statutAffiche: DonneesCDC["statut"];
  nomProjet: string;
  celluleId?: string;
  onChange: (next: DonneesCDC) => void;
  onEnregistrer: (statutForce?: "EN_COURS" | "FINALISE" | "NON_REQUIS") => void;
  enCours: boolean;
  /** Identifiant de l’étape affichée, pour synchroniser l’aperçu. */
  onEtapeActive?: (id: string) => void;
}) {
  const nonRequis = cdc.statut === "NON_REQUIS";
  const cfg = obtenirConfigCellule(celluleId);

  const badge = (
    <Badge variant={statutAffiche === "FINALISE" ? "success" : "outline"}>
      {statutAffiche === "NON_REQUIS"
        ? "Non requis"
        : statutAffiche === "FINALISE"
          ? "Finalisé"
          : statutAffiche === "EN_COURS"
            ? "En cours"
            : "Non démarré"}
    </Badge>
  );

  const entete = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-muted-foreground">Statut :</span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 px-2.5 text-xs"
        disabled={enCours}
        onClick={() => onEnregistrer("NON_REQUIS")}
      >
        Pas besoin de CDC
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 px-2.5 text-xs"
        disabled={enCours}
        onClick={() => onEnregistrer("EN_COURS")}
      >
        En cours de rédaction
      </Button>
      <Button
        type="button"
        size="sm"
        className="h-7 px-2.5 text-xs"
        disabled={enCours}
        onClick={() => onEnregistrer("FINALISE")}
      >
        Finaliser le CDC
      </Button>
    </div>
  );

  const etapes: EtapeFormulaire[] = [
    {
      id: "objet",
      titre: "Objet",
      description: `Page de garde et objet du cahier des charges — projet : ${nomProjet}.`,
      complete: cdc.objet.trim() !== "",
      contenu: (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cdc-objet">1. Objet du projet</Label>
            <AideRedaction texte={AIDES_REDACTION_CDC.objet} />
            <Textarea
              id="cdc-objet"
              rows={3}
              value={cdc.objet}
              onChange={(e) => onChange({ ...cdc, objet: e.target.value })}
              disabled={nonRequis}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_190px]">
            <div className="flex flex-col gap-1">
              <Label htmlFor="cdc-justif">Justification du besoin</Label>
              <Textarea
                id="cdc-justif"
                rows={2}
                value={cdc.justificationBesoin}
                onChange={(e) => onChange({ ...cdc, justificationBesoin: e.target.value })}
                disabled={nonRequis}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="cdc-annee">Année prévue de notification</Label>
              <Input
                id="cdc-annee"
                value={cdc.anneeNotificationMarche}
                placeholder="Ex. : 2027"
                onChange={(e) => onChange({ ...cdc, anneeNotificationMarche: e.target.value })}
                disabled={nonRequis}
              />
            </div>
          </div>

          <EditeurModifications
            modifications={cdc.modifications}
            disabled={nonRequis}
            onChange={(m) => onChange({ ...cdc, modifications: m })}
          />
        </>
      ),
    },
    {
      id: "references",
      titre: "Références & sigles",
      description: "Sections 2 et 3 : documents de référence, terminologie et abréviations.",
      complete: cdc.documentsReference.trim() !== "" || cdc.sigles.length > 0,
      contenu: (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cdc-docs-ref">2. Principaux documents de référence</Label>
            <AideRedaction texte={AIDES_REDACTION_CDC.documentsReference} />
            <Textarea
              id="cdc-docs-ref"
              rows={3}
              placeholder="Un document par ligne (ex. : STB, note de cadrage, norme technique…)"
              value={cdc.documentsReference}
              onChange={(e) => onChange({ ...cdc, documentsReference: e.target.value })}
              disabled={nonRequis}
            />
          </div>
          <Rubrique titre="3. Terminologie, sigles et abréviations">
            <ListeDeuxChamps<SigleCDC>
              items={cdc.sigles}
              champs={["sigle", "signification"]}
              placeholders={["Sigle", "Signification"]}
              libelleAjout="Ajouter un sigle"
              vide="Aucun sigle saisi."
              disabled={nonRequis}
              creer={() => ({ id: uid("sig"), sigle: "", signification: "" })}
              onChange={(v) => onChange({ ...cdc, sigles: v })}
            />
          </Rubrique>
        </>
      ),
    },
    {
      id: "contexte",
      titre: "Contexte & correspondants",
      description: "Sections 4 et 5.",
      complete: cdc.contexteBesoin.trim() !== "",
      contenu: (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cdc-contexte">4. Contexte du besoin</Label>
            <AideRedaction texte={AIDES_REDACTION_CDC.contexteBesoin} />
            <Textarea
              id="cdc-contexte"
              rows={4}
              value={cdc.contexteBesoin}
              onChange={(e) => onChange({ ...cdc, contexteBesoin: e.target.value })}
              disabled={nonRequis}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cdc-corresp">5. Correspondants</Label>
            <Textarea
              id="cdc-corresp"
              rows={3}
              placeholder="Interlocuteurs techniques, métier et suivi de marché…"
              value={cdc.correspondants}
              onChange={(e) => onChange({ ...cdc, correspondants: e.target.value })}
              disabled={nonRequis}
            />
          </div>
        </>
      ),
    },
    {
      id: "exigences",
      titre: "Exigences",
      description: "Section 6 : exigences techniques regroupées par rubrique.",
      complete: cdc.rubriquesExigences.some((r) => r.exigences.some((e) => e.description.trim() !== "")),
      contenu: (
        <>
          <AideRedaction texte={AIDES_REDACTION_CDC.rubriquesExigences} />
          <EditeurRubriquesExigences
            numeroSection={6}
            rubriques={cdc.rubriquesExigences}
            disabled={nonRequis}
            onChange={(r) => onChange({ ...cdc, rubriquesExigences: r })}
          />
        </>
      ),
    },
    {
      id: "annexes",
      titre: "Annexes",
      description: "Section 7 : schéma générique et planning prévisionnel.",
      complete: !!cdc.annexeSchemaImageDataUrl || cdc.annexePlanningPhases.length > 0,
      contenu: (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="cdc-schema-desc">7.1. Annexe 1 : Schéma générique</Label>
            <ChampImage
              dataUrl={cdc.annexeSchemaImageDataUrl}
              nom={cdc.annexeSchemaImageNom}
              libelleAjout="Ajouter un schéma"
              disabled={nonRequis}
              onChange={(url, nom) => onChange({ ...cdc, annexeSchemaImageDataUrl: url, annexeSchemaImageNom: nom })}
            />
            <Textarea
              id="cdc-schema-desc"
              rows={2}
              placeholder="Légende ou précisions du schéma générique (facultatif)…"
              value={cdc.annexeSchemaDescription}
              onChange={(e) => onChange({ ...cdc, annexeSchemaDescription: e.target.value })}
              disabled={nonRequis}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>7.2. Annexe 2 : Planning prévisionnel</Label>
            <EditeurPhasesPlanning
              phases={cdc.annexePlanningPhases}
              modele={PHASES_PLANNING_CDC_DEFAUT}
              disabled={nonRequis}
              onChange={(p) => onChange({ ...cdc, annexePlanningPhases: p })}
            />
          </div>
        </>
      ),
    },
    {
      id: "signataires",
      titre: "Signataires",
      complete: (cdc.signataires ?? []).length > 0,
      contenu: (
        <EditeurSignataires
          signataires={cdc.signataires ?? []}
          celluleId={celluleId}
          disabled={nonRequis}
          onChange={(sg) => onChange({ ...cdc, signataires: sg })}
        />
      ),
    },
  ];

  return (
    <FormulaireEtapes
      onEtapeActive={onEtapeActive}
      titre="Cahier des Charges (CDC)"
      badge={badge}
      sousTitre={`Gabarit officiel ${cfg.identite.nomMarque} — une catégorie à la fois, passez à la suivante avec la flèche.`}
      entete={entete}
      etapes={etapes}
      actions={
        <Button type="button" size="sm" disabled={enCours} onClick={() => onEnregistrer()}>
          <Save className="size-4" aria-hidden />
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </Button>
      }
    />
  );
}
