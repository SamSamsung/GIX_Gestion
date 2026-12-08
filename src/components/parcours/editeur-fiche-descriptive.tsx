"use client";

import { RotateCcw } from "lucide-react";
import type { DonneesFicheDescriptive, NoteEvaluationFDP } from "@/domain";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import type { DonneesDocumentFDP } from "@/lib/documents/types";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { AideRedaction, ChampImage, Rubrique } from "./blocs-edition";

const FDP = CONFIG_ORGANISATION.fdp;
const NOTES = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

type CleTexte = {
  [K in keyof DonneesFicheDescriptive]: DonneesFicheDescriptive[K] extends string ? K : never;
}[keyof DonneesFicheDescriptive];

/**
 * Compléments de la Fiche Descriptive Produit.
 * Les valeurs automatiques (issues de la STB, du CDC, du CCTP, du marché et des essais)
 * s'affichent en grisé : un champ laissé vide les conserve, une saisie les remplace.
 * Pour les listes, les lignes saisies s'ajoutent en tête des éléments automatiques.
 */
export function EditeurFicheDescriptive({
  fiche,
  auto,
  disabled,
  onChange,
}: {
  fiche: DonneesFicheDescriptive;
  auto: DonneesDocumentFDP;
  disabled?: boolean;
  onChange: (f: DonneesFicheDescriptive) => void;
}) {
  const set = <K extends keyof DonneesFicheDescriptive>(k: K, v: DonneesFicheDescriptive[K]) =>
    onChange({ ...fiche, [k]: v });

  const champ = (k: CleTexte, libelle: string, valeurAuto: string) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`fdp-${k}`} className="text-xs">
        {libelle}
      </Label>
      <Input
        id={`fdp-${k}`}
        value={fiche[k] as string}
        placeholder={valeurAuto || "—"}
        disabled={disabled}
        onChange={(e) => set(k, e.target.value)}
      />
    </div>
  );

  const zone = (k: CleTexte, libelle: string, valeurAuto: string, aide?: string, liste = false) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`fdp-${k}`} className="text-xs">
        {libelle}
      </Label>
      {aide && <AideRedaction texte={aide} />}
      <Textarea
        id={`fdp-${k}`}
        rows={3}
        value={fiche[k] as string}
        placeholder={
          liste
            ? `Une ligne par élément, ajoutée en tête des éléments automatiques.${valeurAuto ? `\nAuto : ${valeurAuto}` : ""}`
            : valeurAuto || "—"
        }
        disabled={disabled}
        onChange={(e) => set(k, e.target.value)}
      />
    </div>
  );

  const note = (k: "ergonomie" | "robustesse" | "performances", libelle: string, i: number) => {
    const val: NoteEvaluationFDP = fiche[k];
    const a = auto.evaluations[i];
    return (
      <div className="grid gap-2 sm:grid-cols-[110px_150px_1fr] sm:items-center">
        <span className="text-xs font-medium">{libelle}</span>
        <Select
          aria-label={`Note ${libelle}`}
          value={val.note === null ? "" : String(val.note)}
          disabled={disabled}
          onChange={(e) => set(k, { ...val, note: e.target.value === "" ? null : Number(e.target.value) })}
        >
          <option value="">Auto ({a?.note ?? "—"}/5)</option>
          {NOTES.map((n) => (
            <option key={n} value={n}>
              {n} / 5
            </option>
          ))}
        </Select>
        <Input
          aria-label={`Commentaire ${libelle}`}
          value={val.commentaire}
          placeholder={a?.commentaire || "Commentaire"}
          disabled={disabled}
          onChange={(e) => set(k, { ...val, commentaire: e.target.value })}
        />
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        Les valeurs grisées sont reprises automatiquement des autres fiches. Laissez un champ vide pour les conserver.
      </p>

      <Rubrique titre="Photo & 1. Identification">
        <ChampImage
          dataUrl={fiche.photoDataUrl}
          nom={fiche.photoNom}
          libelleAjout="Ajouter une photo du produit"
          maxCote={800}
          disabled={disabled}
          onChange={(url, nom) => onChange({ ...fiche, photoDataUrl: url, photoNom: nom })}
        />
        <div className="grid gap-2 sm:grid-cols-2">
          {champ("nomMateriel", "Nom du matériel", auto.identification.nomMateriel)}
          {champ("reference", "Référence", auto.identification.reference)}
          {champ("version", "Version", auto.identification.version)}
          {champ("categorie", "Catégorie", auto.identification.categorie)}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="fdp-statut" className="text-xs">
            Statut
          </Label>
          <Select
            id="fdp-statut"
            value={fiche.statut}
            disabled={disabled}
            onChange={(e) => set("statut", e.target.value as DonneesFicheDescriptive["statut"])}
          >
            <option value="">Automatique ({FDP.statuts[auto.statut].libelle})</option>
            {(Object.keys(FDP.statuts) as (keyof typeof FDP.statuts)[]).map((s) => (
              <option key={s} value={s}>
                {FDP.statuts[s].libelle}
              </option>
            ))}
          </Select>
        </div>
      </Rubrique>

      <Rubrique titre="2. Fabricant & 3. Point de contact">
        <div className="grid gap-2 sm:grid-cols-2">
          {champ("fabricantNom", "Fabricant", auto.fabricant.nom)}
          {champ("fabricantPays", "Pays", auto.fabricant.pays)}
          {champ("fabricantSite", "Site internet", auto.fabricant.site)}
          {champ("fabricantGarantie", "Garantie", auto.fabricant.garantie)}
          {champ("fabricantSupport", "Support technique", auto.fabricant.support)}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {champ("contactDistributeur", "Distributeur", auto.contact.distributeur)}
          {champ("contactSite", "Site internet (contact)", auto.contact.site)}
          {champ("contactNom", "Nom du contact", auto.contact.nom)}
          {champ("contactFonction", "Fonction", auto.contact.fonction)}
          {champ("contactTelephone", "Téléphone", auto.contact.telephone)}
          {champ("contactEmail", "E-mail", auto.contact.email)}
        </div>
      </Rubrique>

      <Rubrique titre="4. Domaines, 5. Présentation & 6. Caractéristiques">
        {zone("domaines", "Domaines", auto.domaines.join(" · "), undefined, true)}
        {zone("presentation", "Présentation", auto.presentation, FDP.aidesRedaction.presentation)}
        {zone("caracteristiques", "Caractéristiques techniques", auto.caracteristiques.join(" · "), FDP.aidesRedaction.caracteristiques, true)}
      </Rubrique>

      <Rubrique
        titre="7. Résultats de l’évaluation"
        action={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() =>
              onChange({
                ...fiche,
                ergonomie: { note: null, commentaire: "" },
                robustesse: { note: null, commentaire: "" },
                performances: { note: null, commentaire: "" },
              })
            }
          >
            <RotateCcw className="size-3.5" aria-hidden /> Notes automatiques
          </Button>
        }
      >
        {note("ergonomie", "Ergonomie", 0)}
        {note("robustesse", "Robustesse", 1)}
        {note("performances", "Performances", 2)}
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          {champ("prix", "Prix", auto.prix.montant)}
          {champ("prixCommentaire", "Commentaire prix", auto.prix.commentaire)}
        </div>
      </Rubrique>

      <Rubrique titre="8. Points forts, 9. Limites & 10. Conditions d’emploi">
        {zone("pointsForts", "Points forts", auto.pointsForts.join(" · "), undefined, true)}
        {zone("limites", "Limites", auto.limites.join(" · "), undefined, true)}
        {zone("conditionsEmploi", "Conditions d’emploi", auto.conditionsEmploi.join(" · "), undefined, true)}
      </Rubrique>

      <Rubrique titre="11. Retour opérateurs & 12. Avis cellule">
        {zone("retourOperateurs", "Retour d’expérience des opérateurs", auto.retourOperateurs)}
        {zone("avisCellule", "Avis cellule", auto.avisCellule)}
      </Rubrique>

      <Rubrique titre="13. Documents associés">
        <div className="grid gap-2 sm:grid-cols-2">
          {champ("noticeUtilisateur", "Notice utilisateur", auto.documents.noticeUtilisateur)}
          {champ("autresDocuments", "Autres documents (séparés par des virgules)", auto.documents.autres.join(", "))}
        </div>
      </Rubrique>
    </div>
  );
}
