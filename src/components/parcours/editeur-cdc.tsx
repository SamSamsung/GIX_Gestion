"use client";

import { Save } from "lucide-react";
import {
  AIDES_REDACTION_CDC,
  PHASES_PLANNING_CDC_DEFAUT,
  type DonneesCDC,
  type SigleCDC,
} from "@/domain";
import { obtenirConfigCellule } from "@/config/organisation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

export function EditeurCdc({
  cdc,
  statutAffiche,
  nomProjet,
  celluleId,
  onChange,
  onEnregistrer,
  enCours,
}: {
  cdc: DonneesCDC;
  statutAffiche: DonneesCDC["statut"];
  nomProjet: string;
  celluleId?: string;
  onChange: (next: DonneesCDC) => void;
  onEnregistrer: (statutForce?: "EN_COURS" | "FINALISE" | "NON_REQUIS") => void;
  enCours: boolean;
}) {
  const nonRequis = cdc.statut === "NON_REQUIS";
  const cfg = obtenirConfigCellule(celluleId);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Cahier des Charges (CDC)</CardTitle>
          <Badge variant={statutAffiche === "FINALISE" ? "success" : "outline"}>
            {statutAffiche === "NON_REQUIS"
              ? "Non requis"
              : statutAffiche === "FINALISE"
                ? "Finalisé"
                : statutAffiche === "EN_COURS"
                  ? "En cours"
                  : "Non démarré"}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Gabarit officiel {cfg.identite.nomMarque} — complétez chaque section pour générer le Cahier des Charges.
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
          <span className="text-xs font-medium text-muted-foreground">Statut :</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={enCours}
            onClick={() => onEnregistrer("NON_REQUIS")}
          >
            Pas besoin de CDC
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={enCours}
            onClick={() => onEnregistrer("EN_COURS")}
          >
            En cours de rédaction
          </Button>
          <Button type="button" size="sm" disabled={enCours} onClick={() => onEnregistrer("FINALISE")}>
            Finaliser le CDC
          </Button>
        </div>

        {/* Couverture & 1. Objet */}
        <section className="flex flex-col gap-3 rounded-lg border p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Page de garde &amp; 1. Objet</h3>
            <span className="text-xs text-muted-foreground">Projet : {nomProjet}</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cdc-objet">Objet du projet</Label>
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
        </section>

        {/* 2. Documents de référence */}
        <section className="flex flex-col gap-1.5 rounded-lg border p-3.5">
          <Label htmlFor="cdc-docs-ref" className="text-sm font-semibold">
            2. Principaux documents de référence
          </Label>
          <AideRedaction texte={AIDES_REDACTION_CDC.documentsReference} />
          <Textarea
            id="cdc-docs-ref"
            rows={3}
            placeholder="Un document par ligne (ex. : STB, note de cadrage, norme technique…)"
            value={cdc.documentsReference}
            onChange={(e) => onChange({ ...cdc, documentsReference: e.target.value })}
            disabled={nonRequis}
          />
        </section>

        {/* 3. Terminologie, sigles et abréviations */}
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

        {/* 4. Contexte du besoin & 5. Correspondants */}
        <section className="flex flex-col gap-3 rounded-lg border p-3.5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cdc-contexte" className="text-sm font-semibold">
              4. Contexte du besoin
            </Label>
            <AideRedaction texte={AIDES_REDACTION_CDC.contexteBesoin} />
            <Textarea
              id="cdc-contexte"
              rows={3}
              value={cdc.contexteBesoin}
              onChange={(e) => onChange({ ...cdc, contexteBesoin: e.target.value })}
              disabled={nonRequis}
            />
          </div>

          <div className="flex flex-col gap-1.5 pt-1">
            <Label htmlFor="cdc-corresp" className="text-sm font-semibold">
              5. Correspondants
            </Label>
            <Textarea
              id="cdc-corresp"
              rows={3}
              placeholder="Interlocuteurs techniques, métier et suivi de marché…"
              value={cdc.correspondants}
              onChange={(e) => onChange({ ...cdc, correspondants: e.target.value })}
              disabled={nonRequis}
            />
          </div>
        </section>

        {/* 6. Exigences techniques */}
        <Rubrique titre="6. Exigences techniques">
          <AideRedaction texte={AIDES_REDACTION_CDC.rubriquesExigences} />
          <EditeurRubriquesExigences
            numeroSection={6}
            rubriques={cdc.rubriquesExigences}
            disabled={nonRequis}
            onChange={(r) => onChange({ ...cdc, rubriquesExigences: r })}
          />
        </Rubrique>

        {/* 7. Annexes */}
        <Rubrique titre="7. Annexes">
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
          <Label className="mt-2">7.2. Annexe 2 : Planning prévisionnel</Label>
          <EditeurPhasesPlanning
            phases={cdc.annexePlanningPhases}
            modele={PHASES_PLANNING_CDC_DEFAUT}
            disabled={nonRequis}
            onChange={(p) => onChange({ ...cdc, annexePlanningPhases: p })}
          />
        </Rubrique>

        <EditeurSignataires
          signataires={cdc.signataires ?? []}
          celluleId={celluleId}
          disabled={nonRequis}
          onChange={(sg) => onChange({ ...cdc, signataires: sg })}
        />


        <Button type="button" disabled={enCours} onClick={() => onEnregistrer()} className="w-fit">
          <Save className="size-4" aria-hidden />
          {enCours ? "Enregistrement…" : "Enregistrer le CDC"}
        </Button>
      </CardContent>
    </Card>
  );
}
