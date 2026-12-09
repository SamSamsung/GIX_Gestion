"use client";

import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import type { DonneesFicheDescriptive, NoteEvaluationFDP } from "@/domain";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import type { DonneesDocumentFDP } from "@/lib/documents/types";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { AideRedaction, ChampImage, Rubrique } from "./blocs-edition";
import { FormulaireEtapes, type EtapeFormulaire } from "./formulaire-etapes";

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
  etapesAvant = [],
  actions,
  onEtapeActive,
}: {
  fiche: DonneesFicheDescriptive;
  auto: DonneesDocumentFDP;
  disabled?: boolean;
  onChange: (f: DonneesFicheDescriptive) => void;
  /** Catégories affichées avant les compléments (ex. avancement automatique). */
  etapesAvant?: EtapeFormulaire[];
  actions?: ReactNode;
  /** Identifiant de l’étape affichée, pour synchroniser l’aperçu. */
  onEtapeActive?: (id: string) => void;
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

  const rempli = (...cles: CleTexte[]) => cles.some((k) => (fiche[k] as string).trim() !== "");

  const etapes: EtapeFormulaire[] = [
    ...etapesAvant,
    {
      id: "identification",
      titre: "Identification",
      description:
        "Photo et section 1. Les valeurs grisées sont reprises automatiquement : laissez vide pour les conserver.",
      complete: !!fiche.photoDataUrl || rempli("nomMateriel", "reference", "version", "categorie"),
      contenu: (
        <>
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
        </>
      ),
    },
    {
      id: "fabricant",
      titre: "Fabricant & contact",
      description: "Sections 2 et 3.",
      complete: rempli("fabricantNom", "contactNom", "contactDistributeur"),
      contenu: (
        <>
          <Rubrique titre="2. Fabricant">
            <div className="grid gap-2 sm:grid-cols-2">
              {champ("fabricantNom", "Fabricant", auto.fabricant.nom)}
              {champ("fabricantPays", "Pays", auto.fabricant.pays)}
              {champ("fabricantSite", "Site internet", auto.fabricant.site)}
              {champ("fabricantGarantie", "Garantie", auto.fabricant.garantie)}
              {champ("fabricantSupport", "Support technique", auto.fabricant.support)}
            </div>
          </Rubrique>
          <Rubrique titre="3. Point de contact">
            <div className="grid gap-2 sm:grid-cols-2">
              {champ("contactDistributeur", "Distributeur", auto.contact.distributeur)}
              {champ("contactSite", "Site internet (contact)", auto.contact.site)}
              {champ("contactNom", "Nom du contact", auto.contact.nom)}
              {champ("contactFonction", "Fonction", auto.contact.fonction)}
              {champ("contactTelephone", "Téléphone", auto.contact.telephone)}
              {champ("contactEmail", "E-mail", auto.contact.email)}
            </div>
          </Rubrique>
        </>
      ),
    },
    {
      id: "description",
      titre: "Description",
      description: "Sections 4 à 6 : domaines, présentation et caractéristiques.",
      complete: rempli("domaines", "presentation", "caracteristiques"),
      contenu: (
        <>
          {zone("domaines", "4. Domaines", auto.domaines.join(" · "), undefined, true)}
          {zone("presentation", "5. Présentation", auto.presentation, FDP.aidesRedaction.presentation)}
          {zone(
            "caracteristiques",
            "6. Caractéristiques techniques",
            auto.caracteristiques.join(" · "),
            FDP.aidesRedaction.caracteristiques,
            true,
          )}
        </>
      ),
    },
    {
      id: "evaluation",
      titre: "Évaluation",
      description: "Section 7 : notes reprises de la Fiche d'Évaluation, modifiables.",
      complete:
        fiche.ergonomie.note !== null ||
        fiche.robustesse.note !== null ||
        fiche.performances.note !== null ||
        rempli("prix"),
      contenu: (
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
      ),
    },
    {
      id: "bilan",
      titre: "Points forts & limites",
      description: "Sections 8 à 10.",
      complete: rempli("pointsForts", "limites", "conditionsEmploi"),
      contenu: (
        <>
          {zone("pointsForts", "8. Points forts", auto.pointsForts.join(" · "), undefined, true)}
          {zone("limites", "9. Limites", auto.limites.join(" · "), undefined, true)}
          {zone("conditionsEmploi", "10. Conditions d’emploi", auto.conditionsEmploi.join(" · "), undefined, true)}
        </>
      ),
    },
    {
      id: "retours",
      titre: "Retours & documents",
      description: "Sections 11 à 13.",
      complete: rempli("retourOperateurs", "avisCellule", "noticeUtilisateur", "autresDocuments"),
      contenu: (
        <>
          {zone("retourOperateurs", "11. Retour d’expérience des opérateurs", auto.retourOperateurs)}
          {zone("avisCellule", "12. Avis cellule", auto.avisCellule)}
          <div className="grid gap-2 sm:grid-cols-2">
            {champ("noticeUtilisateur", "13. Notice utilisateur", auto.documents.noticeUtilisateur)}
            {champ("autresDocuments", "Autres documents (séparés par des virgules)", auto.documents.autres.join(", "))}
          </div>
        </>
      ),
    },
  ];

  return (
    <FormulaireEtapes
      onEtapeActive={onEtapeActive}
      titre="Fiche descriptive produit"
      sousTitre="Se complète automatiquement au fil du projet ; ajoutez ici vos compléments catégorie par catégorie."
      etapes={etapes}
      actions={actions}
    />
  );
}
