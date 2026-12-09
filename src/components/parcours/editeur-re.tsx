"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Equal, Plus, RotateCcw, Save, Sparkles, Trash2 } from "lucide-react";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import {
  AvisRapportEssai,
  creerContenuRapportVide,
  type CleComparatifRE,
  type CleSyntheseRE,
  type ContenuRapportEssai,
  type DossierParcours,
  type NiveauComparatifRE,
  type ReponseTestSubjectif,
} from "@/domain";
import { decisionEffectiveRE, formaterNoteRE } from "@/lib/documents/rapport-evaluation";
import { construireDocumentRapportEssai, type ContexteDocument } from "@/lib/documents/templates";
import type { DonneesDocumentRE } from "@/lib/documents/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { ApercuDocument } from "./apercu-document";
import { AideRedaction, ListeDeuxChamps, uid } from "./blocs-edition";
import { FormulaireEtapes, type EtapeFormulaire } from "./formulaire-etapes";

export interface DonneesSaveRE {
  conclusion: string;
  recommandation: AvisRapportEssai;
  finaliser: boolean;
  redaction: ContenuRapportEssai;
}

const RE = CONFIG_ORGANISATION.re;
const AIDES = RE.aidesRedaction;

/** Échelle cliquable de la partie 9 : remplace le « - / + » du gabarit. Un second clic efface le niveau. */
function EchelleNiveau({
  libelle,
  valeur,
  suggere,
  disabled,
  onChange,
}: {
  libelle: string;
  valeur: number | null;
  suggere?: boolean;
  disabled?: boolean;
  onChange: (n: NiveauComparatifRE | null) => void;
}) {
  return (
    <div role="radiogroup" aria-label={libelle} className="flex gap-1">
      {RE.echelleComparatif.map((e) => {
        const actif = valeur === e.valeur;
        return (
          <button
            key={e.valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            aria-label={`${libelle} : ${e.libelle}`}
            title={e.libelle}
            disabled={disabled}
            onClick={() => onChange(actif ? null : (e.valeur as NiveauComparatifRE))}
            className={cn(
              "h-8 min-w-9 rounded-md border px-1.5 text-xs font-bold transition-colors disabled:opacity-50",
              actif ? "text-white shadow-xs" : "bg-white text-slate-500 hover:bg-slate-50",
              actif && suggere && "ring-2 ring-offset-1 ring-sky-300",
            )}
            style={actif ? { backgroundColor: e.couleur, borderColor: e.couleur } : undefined}
          >
            {e.symbole}
          </button>
        );
      })}
    </div>
  );
}

type CritereRE = DonneesDocumentRE["categories"][number]["criteres"][number];

const fmt = (n: number, d = 2) => formaterNoteRE(n, d);

/** Notes prises en compte pour un critère et calcul de sa moyenne, pour vérification. */
function DetailNotesCritere({ notes, moyenne }: { notes: CritereRE["notes"]; moyenne: number | null }) {
  if (notes.length === 0) return <p className="text-[11px] text-muted-foreground">Pas encore de note pour ce critère.</p>;
  const somme = notes.reduce((s, n) => s + n.note, 0);
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
      <span>Notes :</span>
      {notes.map((n, i) => (
        <span key={`${n.cle}-${i}`} className="rounded border bg-white px-1 font-medium" style={{ color: n.couleur }}>
          {n.etiquette} {n.note}
        </span>
      ))}
      <span>
        →{" "}
        {notes.length > 1 ? `(${notes.map((n) => n.note).join(" + ")}) / ${notes.length} = ${fmt(somme / notes.length, 3)} ≈ ` : ""}
        <strong className="text-foreground">{moyenne !== null ? `${fmt(moyenne)}/5` : "—"}</strong>
        {notes[0]?.cle === "cellule" ? " (note de la cellule : les opérateurs ne notent pas ce critère)" : ""}
      </span>
    </p>
  );
}

/** Moyenne de catégorie = moyenne des moyennes des critères notés. */
function DetailMoyenneCategorie({ cat }: { cat: DonneesDocumentRE["categories"][number] }) {
  const notes = cat.criteres.map((c) => c.note).filter((n): n is number => n !== null);
  if (notes.length === 0) return null;
  return (
    <p className="rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-muted-foreground">
      Moyenne de la catégorie = moyenne des {notes.length} critère{notes.length > 1 ? "s" : ""} noté
      {notes.length > 1 ? "s" : ""} : ({notes.map((n) => fmt(n)).join(" + ")}) / {notes.length} ≈{" "}
      <strong className="text-foreground">{cat.moyenne !== null ? `${fmt(cat.moyenne)}/5` : "—"}</strong>
      {cat.moyenne !== null ? (
        <>
          {" "}
          → synthèse (partie 10) : {fmt(cat.moyenne)} × 2 ≈ <strong className="text-foreground">{fmt(Math.round((cat.moyenne * 2 + Number.EPSILON) * 10) / 10, 1)}/10</strong>
        </>
      ) : null}
    </p>
  );
}

function EcartComparatif({ actuel, nouveau }: { actuel: number | null; nouveau: number | null }) {
  if (actuel === null || nouveau === null) return <span className="text-xs text-muted-foreground">—</span>;
  const d = nouveau - actuel;
  if (d === 0)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
        <Equal className="size-3.5" aria-hidden /> Équivalent
      </span>
    );
  return d > 0 ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
      <ArrowUp className="size-3.5" aria-hidden /> Meilleur (+{d})
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
      <ArrowDown className="size-3.5" aria-hidden /> Moins bon ({d})
    </span>
  );
}

function NoteBadge({ note, sur }: { note: number | null; sur: number }) {
  if (note === null) return <Badge variant="secondary">—/{sur}</Badge>;
  const ratio = note / sur;
  return (
    <Badge
      variant="secondary"
      className={cn(
        "tabular-nums",
        ratio >= 0.8 ? "bg-emerald-100 text-emerald-900" : ratio >= 0.5 ? "bg-amber-100 text-amber-900" : "bg-rose-100 text-rose-900",
      )}
    >
      {formaterNoteRE(note)}/{sur}
    </Badge>
  );
}

function construireRe(
  contexteDoc: ContexteDocument,
  parcours: DossierParcours,
  reponses: readonly ReponseTestSubjectif[],
  noms: ReadonlyMap<string, string>,
  redaction: ContenuRapportEssai,
  decision: AvisRapportEssai | null,
  conclusion: string,
) {
  const rapportEssai = {
    ...parcours.rapportEssai,
    recommandation: decision ?? parcours.rapportEssai.recommandation,
    conclusion,
    redaction: { ...redaction, decisionChoisie: decision !== null },
  };
  return construireDocumentRapportEssai(
    contexteDoc,
    { ...parcours, rapportEssai: decision === null ? { ...rapportEssai, finalise: false } : rapportEssai },
    reponses,
    noms,
  );
}

export function EditeurRE({
  projetId,
  contexteDoc,
  parcours,
  reponses,
  peutModifier,
  enCours,
  onEnregistrer,
}: {
  projetId: string;
  contexteDoc: ContexteDocument;
  parcours: DossierParcours;
  reponses: (ReponseTestSubjectif & { participantNom: string })[];
  peutModifier: boolean;
  enCours: boolean;
  onEnregistrer: (d: DonneesSaveRE) => void;
}) {
  const rap = parcours.rapportEssai;
  const [redaction, setRedaction] = useState<ContenuRapportEssai>(() => ({
    ...creerContenuRapportVide(),
    ...(rap.redaction ?? {}),
  }));
  // Aucune carte n'est sélectionnée tant que la cellule n'a pas choisi : la FDP reste alors « En évaluation ».
  const [decision, setDecision] = useState<AvisRapportEssai | null>(() => decisionEffectiveRE(rap));
  const [justification, setJustification] = useState(rap.conclusion);
  const [etape, setEtape] = useState(0);
  const [section, setSection] = useState<string>();

  const noms = useMemo(() => new Map(reponses.map((r) => [r.participantId, r.participantNom])), [reponses]);
  const doc = useMemo(
    () => construireRe(contexteDoc, parcours, reponses, noms, redaction, decision, justification),
    [contexteDoc, parcours, reponses, noms, redaction, decision, justification],
  );
  /** Valeurs automatiques (PE, FE, marché) affichées en indication dans les champs vides. */
  const auto: DonneesDocumentRE = useMemo(
    () =>
      construireRe(contexteDoc, parcours, reponses, noms, creerContenuRapportVide(), null, "")
        .reOfficiel!,
    [contexteDoc, parcours, reponses, noms],
  );
  const re = doc.reOfficiel!;

  const maj = <K extends keyof ContenuRapportEssai>(cle: K, valeur: ContenuRapportEssai[K]) =>
    setRedaction((r) => ({ ...r, [cle]: valeur }));
  const off = !peutModifier;

  const champ = (
    cle: "auteur" | "numeroDocument" | "titreEvaluation" | "nomProduit" | "fabricant" | "referencesProduit" | "versionTestee" | "dateEssais" | "testeurs",
    libelle: string,
    indication: string,
    pleineLargeur = false,
  ) => (
    <div className={cn("flex flex-col gap-1", pleineLargeur && "sm:col-span-2")}>
      <Label htmlFor={`re-${cle}`}>{libelle}</Label>
      <Input
        id={`re-${cle}`}
        value={redaction[cle]}
        disabled={off}
        placeholder={indication}
        onChange={(e) => maj(cle, e.target.value)}
      />
    </div>
  );

  const zone = (
    cle: "destinatairesExternes" | "destinatairesInternes" | "referencesDoc" | "contexteGeneral" | "descriptionMateriel" | "introductionResultats" | "texteFournisseur" | "comparatifMarche" | "pointsForts" | "limites" | "preconisations" | "annexesTexte",
    libelle: string,
    indication: string,
    aide?: string,
    hauteur = "min-h-24",
  ) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`re-${cle}`}>{libelle}</Label>
      {aide && <AideRedaction texte={aide} />}
      <Textarea
        id={`re-${cle}`}
        className={hauteur}
        value={redaction[cle]}
        disabled={off}
        placeholder={indication}
        onChange={(e) => maj(cle, e.target.value)}
      />
    </div>
  );

  const etapesCategories: EtapeFormulaire[] = re.categories.map((cat, ci) => {
    const autoCat = auto.categories.find((c) => c.categorie === cat.categorie);
    return {
      id: `res-${cat.categorie}`,
      titre: `6.${ci + 1} ${cat.titre}`,
      description: `Notes reprises des tests, avec le détail du calcul. Tous les commentaires sont repris dans la colonne « ${cat.colonneLibre} », chacun dans la couleur de son auteur ; vous pouvez ajouter un résumé au-dessus.`,
      complete: cat.criteres.length > 0 && cat.criteres.every((c) => c.note !== null),
      contenu: (
        <>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`re-desc-${cat.categorie}`}>Description des résultats</Label>
            <Textarea
              id={`re-desc-${cat.categorie}`}
              className="min-h-20"
              value={redaction.descriptionsCategories[cat.categorie] ?? ""}
              disabled={off}
              placeholder={autoCat?.description || AIDES.descriptionCategorie}
              onChange={(e) =>
                maj("descriptionsCategories", { ...redaction.descriptionsCategories, [cat.categorie]: e.target.value })
              }
            />
          </div>
          <DetailMoyenneCategorie cat={cat} />
          {cat.criteres.length === 0 ? (
            <p className="text-sm italic text-muted-foreground">Aucun critère défini dans le PE pour cette catégorie.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {cat.criteres.map((cr) => {
                const autoCr = autoCat?.criteres.find((x) => x.id === cr.id);
                return (
                  <li key={cr.id} className="flex flex-col gap-1.5 rounded-lg border bg-slate-50/60 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{cr.intitule}</span>
                      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        {cr.nbNotes} note{cr.nbNotes > 1 ? "s" : ""}
                        <NoteBadge note={cr.note} sur={5} />
                      </span>
                    </div>
                    <DetailNotesCritere notes={cr.notes} moyenne={cr.note} />
                    {(autoCr?.commentaires ?? cr.commentaires).length > 0 ? (
                      <ul className="flex flex-col gap-0.5 rounded-md border bg-white px-2 py-1.5 text-xs">
                        {(autoCr?.commentaires ?? cr.commentaires).map((c, i) => (
                          <li key={`${c.cle}-${i}`} style={{ color: c.couleur }}>
                            <span className="font-semibold" title={c.auteur}>
                              {c.etiquette} :
                            </span>{" "}
                            {c.texte}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs italic text-muted-foreground">Aucun commentaire saisi pendant les tests.</p>
                    )}
                    <Textarea
                      aria-label={`Résumé des commentaires : ${cr.intitule}`}
                      className="min-h-10 text-sm"
                      value={redaction.commentairesCriteres[cr.id] ?? ""}
                      disabled={off}
                      placeholder="Résumé des commentaires (facultatif, affiché au-dessus des commentaires ; à terme proposé par l'IA)"
                      onChange={(e) =>
                        maj("commentairesCriteres", { ...redaction.commentairesCriteres, [cr.id]: e.target.value })
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ),
    };
  });

  const comparatifSaisi = (cle: CleComparatifRE) => redaction.comparatif[cle] ?? { actuel: null, nouveau: null };
  const majComparatif = (cle: CleComparatifRE, champ: "actuel" | "nouveau", n: NiveauComparatifRE | null) =>
    maj("comparatif", { ...redaction.comparatif, [cle]: { ...comparatifSaisi(cle), [champ]: n } });

  const etapes: EtapeFormulaire[] = [
    {
      id: "garde",
      titre: "Page de garde",
      description: "Pages 1 et 2 : reprises du PE. Un champ vide garde la valeur automatique affichée en gris.",
      complete: re.auteur !== "" && re.titreEvaluation !== "",
      contenu: (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {champ("titreEvaluation", "Intitulé de l'évaluation", auto.titreEvaluation, true)}
            {champ("auteur", "Auteur", auto.auteur || "Nom de l'auteur")}
            {champ("numeroDocument", "Numéro du rapport", auto.numeroDocument)}
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label>Évolution du document</Label>
              {peutModifier && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    maj("evolutions", [...redaction.evolutions, { id: uid("ev"), edition: "", date: "", nature: "" }])
                  }
                >
                  <Plus className="size-3.5" aria-hidden /> Ajouter une révision
                </Button>
              )}
            </div>
            {redaction.evolutions.length === 0 && (
              <p className="text-xs text-muted-foreground">Par défaut : édition 01, « Édition originale ».</p>
            )}
            {redaction.evolutions.map((ev, i) => (
              <div key={ev.id || i} className="grid gap-2 sm:grid-cols-[5rem_8rem_1fr_auto]">
                {(["edition", "date", "nature"] as const).map((k) => (
                  <Input
                    key={k}
                    aria-label={`${k} ${i + 1}`}
                    value={ev[k]}
                    disabled={off}
                    placeholder={k === "edition" ? "Édition" : k === "date" ? "Date" : "Nature de la modification"}
                    onChange={(e) =>
                      maj(
                        "evolutions",
                        redaction.evolutions.map((x, idx) => (idx === i ? { ...x, [k]: e.target.value } : x)),
                      )
                    }
                  />
                ))}
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={off}
                  aria-label={`Supprimer la révision ${i + 1}`}
                  onClick={() => maj("evolutions", redaction.evolutions.filter((_, idx) => idx !== i))}
                >
                  <Trash2 className="size-4 text-rose-600" aria-hidden />
                </Button>
              </div>
            ))}
          </div>
        </>
      ),
    },
    {
      id: "produit",
      titre: "Produit",
      description: "Page 3 : fiche matériel. Les photos sont celles du PE (reprises aussi dans la FDP).",
      complete: re.nomProduit !== "" && re.fabricant !== "",
      contenu: (
        <div className="grid gap-3 sm:grid-cols-2">
          {champ("nomProduit", "Nom du produit", auto.nomProduit)}
          {champ("fabricant", "Fabricant", auto.fabricant || "Nom du fabricant")}
          {champ("referencesProduit", "Références", auto.referencesProduit || "Référence fabricant")}
          {champ("versionTestee", "Version testée", auto.versionTestee || "Version précise du produit")}
          {champ("dateEssais", "Date des essais", auto.dateEssais || "jj / mm / aaaa")}
          {champ("testeurs", "Testeurs", auto.testeurs || "Noms des PAX ayant réalisé les tests")}
        </div>
      ),
    },
    {
      id: "diffusion",
      titre: "Destinataires & références",
      description: "Parties 1 à 3 (une ligne par destinataire ou référence).",
      complete: re.destinatairesExternes.length + re.destinatairesInternes.length > 0,
      contenu: (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {zone("destinatairesExternes", "1. Diffusion externe", auto.destinatairesExternes.join("\n") || "A REMPLIR", undefined, "min-h-20")}
            {zone("destinatairesInternes", "1. Diffusion interne", auto.destinatairesInternes.join("\n") || "A REMPLIR", undefined, "min-h-20")}
          </div>
          {zone("referencesDoc", "2. Références", auto.referencesDoc.join("\n") || "Présentation industrielle du jj/mm/aaaa", undefined, "min-h-16")}
          <div className="flex flex-col gap-1">
            <Label>3. Abréviations</Label>
            <ListeDeuxChamps
              items={redaction.abreviations}
              champs={["sigle", "signification"]}
              placeholders={["Sigle", "Signification"]}
              largeurPremier="120px"
              libelleAjout="Ajouter une abréviation"
              vide={
                auto.abreviations.length > 0
                  ? `Reprises du PE : ${auto.abreviations.map((a) => a.sigle).join(", ")}.`
                  : "Aucune abréviation."
              }
              disabled={off}
              creer={() => ({ id: uid("sig"), sigle: "", signification: "" })}
              onChange={(items) => maj("abreviations", items)}
            />
          </div>
        </>
      ),
    },
    {
      id: "contexte",
      titre: "Contexte & matériel",
      description: "Parties 4 et 5, reprises du PE par défaut.",
      complete: re.contexteGeneral !== "" && re.descriptionMateriel !== "",
      contenu: (
        <>
          {zone("contexteGeneral", "4. Contexte général", auto.contexteGeneral || AIDES.contexteGeneral)}
          {zone("descriptionMateriel", "5. Description du matériel", auto.descriptionMateriel || AIDES.descriptionMateriel)}
        </>
      ),
    },
    {
      id: "resultats",
      titre: "Résultats",
      description: "Partie 6 : les tableaux sont remplis automatiquement avec les notes des tests (FE).",
      complete: re.categories.some((c) => c.moyenne !== null),
      contenu: (
        <>
          {zone("introductionResultats", "6. Explication des tests et du déroulé", auto.introductionResultats || AIDES.resultats)}
          <div className="grid gap-2 sm:grid-cols-2">
            {re.categories.map((c, ci) => (
              <button
                key={c.categorie}
                type="button"
                onClick={() => setEtape(5 + ci)}
                className="flex items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm hover:bg-muted/40"
              >
                <span>
                  <span className="font-medium">
                    6.{ci + 1} {c.titre}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    {c.criteres.length} critère{c.criteres.length > 1 ? "s" : ""}
                  </span>
                </span>
                <NoteBadge note={c.moyenne} sur={5} />
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {re.nbRepondants} avis opérateur{re.nbRepondants > 1 ? "s" : ""} pris en compte. Les notes évoluent automatiquement
            si de nouveaux tests sont saisis.
          </p>
        </>
      ),
    },
    ...etapesCategories,
    {
      id: "fournisseur",
      titre: "Fournisseur / Coût / MCO",
      description: "Partie 7 : titulaire du marché et montant engagé repris automatiquement (et transmis à la FDP).",
      complete: re.fournisseur.every((f) => f.valeur !== ""),
      contenu: (
        <>
          {zone("texteFournisseur", "Description", AIDES.fournisseur, undefined, "min-h-16")}
          <div className="grid gap-3 sm:grid-cols-2">
            {RE.champsFournisseur.map((f) => (
              <div key={f.cle} className={cn("flex flex-col gap-1", f.cle === "adresse" && "sm:col-span-2")}>
                <Label htmlFor={`re-f-${f.cle}`}>
                  {f.libelle}
                  {f.cle === "prixTTC" ? " (TTC)" : ""}
                </Label>
                <Input
                  id={`re-f-${f.cle}`}
                  value={redaction.fournisseur[f.cle]}
                  disabled={off}
                  placeholder={auto.fournisseur.find((x) => x.cle === f.cle)?.valeur || f.libelle}
                  onChange={(e) => maj("fournisseur", { ...redaction.fournisseur, [f.cle]: e.target.value })}
                />
              </div>
            ))}
          </div>
        </>
      ),
    },
    {
      id: "marche",
      titre: "Comparatif marché/prix",
      description: "Partie 8 : positionnement du prix face à la concurrence.",
      complete: re.comparatifMarche !== "",
      contenu: zone("comparatifMarche", "8. Comparatif marché/prix", "Ex. Prix dans la moyenne basse du marché…", AIDES.comparatifMarche, "min-h-40"),
    },
    {
      id: "comparatif",
      titre: "Analyse comparative",
      description: "Partie 9 : cliquez un niveau pour chaque critère. Le nouveau matériel est pré-rempli depuis les notes des tests.",
      complete: re.comparatif.lignes.every((l) => l.nouveau !== null),
      contenu: (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">Un matériel équivalent est-il déjà en dotation ?</span>
            <div className="flex gap-1" role="radiogroup" aria-label="Matériel déjà en dotation">
              {[
                { v: false, l: "Oui" },
                { v: true, l: "Non" },
              ].map((o) => (
                <Button
                  key={o.l}
                  type="button"
                  size="sm"
                  role="radio"
                  aria-checked={redaction.sansMaterielActuel === o.v}
                  variant={redaction.sansMaterielActuel === o.v ? "default" : "outline"}
                  disabled={off}
                  onClick={() => maj("sansMaterielActuel", o.v)}
                >
                  {o.l}
                </Button>
              ))}
            </div>
          </div>
          {!redaction.sansMaterielActuel && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="re-mat-actuel">Matériel actuel</Label>
              <Input
                id="re-mat-actuel"
                value={redaction.materielActuel}
                disabled={off}
                placeholder="Nom du matériel actuellement utilisé"
                onChange={(e) => maj("materielActuel", e.target.value)}
              />
            </div>
          )}
          <div className="flex flex-col divide-y rounded-lg border">
            {re.comparatif.lignes.map((l) => {
              const cle = l.cle as CleComparatifRE;
              return (
                <div key={cle} className="flex flex-col gap-2 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{l.libelle}</span>
                    {!redaction.sansMaterielActuel && <EcartComparatif actuel={l.actuel} nouveau={l.nouveau} />}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {!redaction.sansMaterielActuel && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Matériel actuel</span>
                        <EchelleNiveau
                          libelle={`${l.libelle}, matériel actuel`}
                          valeur={l.actuel}
                          disabled={off}
                          onChange={(n) => majComparatif(cle, "actuel", n)}
                        />
                      </div>
                    )}
                    <div className="flex flex-col gap-1">
                      <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Nouveau matériel
                        {l.nouveauAuto && (
                          <span className="inline-flex items-center gap-0.5 normal-case tracking-normal text-sky-700">
                            <Sparkles className="size-3" aria-hidden /> suggéré par les tests
                          </span>
                        )}
                      </span>
                      <EchelleNiveau
                        libelle={`${l.libelle}, nouveau matériel`}
                        valeur={l.nouveau}
                        suggere={l.nouveauAuto}
                        disabled={off}
                        onChange={(n) => majComparatif(cle, "nouveau", n)}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {RE.echelleComparatif.map((e) => (
              <span key={e.valeur}>
                <b style={{ color: e.couleur }}>{e.symbole}</b> {e.libelle}
              </span>
            ))}
          </p>
        </>
      ),
    },
    {
      id: "synthese",
      titre: "Synthèse des notes",
      description: "Partie 10 : notes sur 10. Les catégories sont calculées depuis les tests ; notez la garantie et le rapport qualité/prix.",
      complete: re.synthese.lignes.every((l) => l.note !== null),
      contenu: (
        <>
          <div className="flex flex-col divide-y rounded-lg border">
            {re.synthese.lignes.map((l) => {
              const cle = l.cle as CleSyntheseRE;
              const saisie = redaction.notesSynthese[cle];
              const ligneAuto = auto.synthese.lignes.find((x) => x.cle === l.cle);
              const calculee = RE.lignesSynthese.find((x) => x.cle === l.cle)?.auto;
              return (
                <div key={l.cle} className="flex flex-wrap items-center gap-3 p-2.5">
                  <span className="min-w-40 flex-1 text-sm font-medium">
                    {l.libelle}
                    {calculee && (
                      <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                        {l.auto
                          ? `calculée : ${fmt(re.categories.find((c) => c.categorie === l.cle)?.moyenne ?? 0)}/5 × 2`
                          : typeof saisie === "number"
                            ? "note corrigée"
                            : "en attente des tests"}
                      </span>
                    )}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    aria-label={`${l.libelle} sur 10`}
                    disabled={off}
                    value={l.note ?? 0}
                    onChange={(e) => maj("notesSynthese", { ...redaction.notesSynthese, [cle]: Number(e.target.value) })}
                    className={cn("w-36 accent-[#355269]", l.note === null && "opacity-40")}
                  />
                  <NoteBadge note={l.note} sur={10} />
                  {typeof saisie === "number" && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={off}
                      aria-label={`Rétablir la note automatique de ${l.libelle}`}
                      title={calculee && ligneAuto?.note !== null ? `Rétablir ${formaterNoteRE(ligneAuto?.note ?? null)}/10` : "Effacer"}
                      onClick={() => {
                        const suite = { ...redaction.notesSynthese };
                        delete suite[cle];
                        maj("notesSynthese", suite);
                      }}
                    >
                      <RotateCcw className="size-3.5" aria-hidden />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between rounded-lg border-2 border-[#355269]/30 bg-slate-50 px-3 py-2">
            <span className="text-sm font-semibold">Note finale</span>
            <span className="text-lg font-bold tabular-nums text-[#355269]">
              {re.synthese.noteFinale !== null ? `${formaterNoteRE(re.synthese.noteFinale)}/10` : "—"}
            </span>
          </div>
          {(() => {
            const renseignees = re.synthese.lignes.filter((l) => l.note !== null);
            const vides = re.synthese.lignes.filter((l) => l.note === null);
            if (renseignees.length === 0) return null;
            const somme = renseignees.reduce((s2, l) => s2 + (l.note ?? 0), 0);
            return (
              <p className="text-xs text-muted-foreground">
                Calcul : ({renseignees.map((l) => fmt(l.note ?? 0, 1)).join(" + ")}) / {renseignees.length} ={" "}
                {fmt(somme / renseignees.length, 3)} ≈ <strong className="text-foreground">{fmt(re.synthese.noteFinale ?? 0, 1)}/10</strong>
                {vides.length > 0 ? ` — ${vides.map((l) => l.libelle).join(", ")} non noté${vides.length > 1 ? "s" : ""}, donc ignoré${vides.length > 1 ? "s" : ""}.` : "."}
              </p>
            );
          })()}
        </>
      ),
    },
    {
      id: "conclusion",
      titre: "Conclusion & décision",
      description: "Partie 11 : points forts et limites pré-remplis depuis les tests (une ligne par point), puis la décision.",
      complete: decision !== null && justification.trim().length >= 15,
      contenu: (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {zone("pointsForts", "Points forts", auto.pointsForts.join("\n") || AIDES.pointsForts, undefined, "min-h-24")}
            {zone("limites", "Limites", auto.limites.join("\n") || AIDES.limites, undefined, "min-h-24")}
          </div>
          {zone("preconisations", "Préconisations", AIDES.preconisations, undefined, "min-h-16")}
          <div className="flex flex-col gap-1.5">
            <Label>Décision</Label>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Décision">
              {(Object.keys(RE.decisions) as AvisRapportEssai[]).map((cle) => {
                const d = RE.decisions[cle];
                const actif = decision === cle;
                return (
                  <button
                    key={cle}
                    type="button"
                    role="radio"
                    aria-checked={actif}
                    disabled={off}
                    onClick={() => setDecision(actif ? null : cle)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border-2 px-3 py-2 text-left text-sm font-medium transition-colors",
                      actif ? "bg-white shadow-xs" : "border-transparent bg-muted/50 text-muted-foreground hover:bg-muted",
                    )}
                    style={actif ? { borderColor: d.couleur } : undefined}
                  >
                    <span className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: d.couleur }} />
                    {d.libelle}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {decision ? (
                <>
                  Statut repris dans la fiche descriptive produit :{" "}
                  <strong style={{ color: RE.decisions[decision].couleur }}>{RE.decisions[decision].libelle}</strong>
                  {" "}(après enregistrement).
                </>
              ) : (
                "Aucune décision choisie : la fiche descriptive produit affiche « En évaluation »."
              )}
            </p>
            <Textarea
              aria-label="Justification de la décision"
              className="min-h-16"
              value={justification}
              disabled={off}
              placeholder={AIDES.decision}
              onChange={(e) => setJustification(e.target.value)}
            />
          </div>
        </>
      ),
    },
    {
      id: "annexes",
      titre: "Annexes",
      description: "Partie 12, puis finalisation du rapport (transmis au porteur et à la FDP).",
      complete: rap.finalise,
      contenu: (
        <>
          {zone("annexesTexte", "12. Annexes", auto.annexesTexte || "Liste des annexes…", undefined, "min-h-28")}
          {rap.finalise && (
            <p className="flex items-center gap-1.5 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" aria-hidden /> Rapport déjà finalisé : vous pouvez encore le mettre à jour.
            </p>
          )}
        </>
      ),
    },
  ];

  const enregistrer = (finaliser: boolean) =>
    onEnregistrer({
      conclusion: justification,
      recommandation: decision ?? rap.recommandation,
      finaliser,
      redaction: { ...redaction, decisionChoisie: decision !== null },
    });

  return (
    <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
      <FormulaireEtapes
        titre="Rapport d'Évaluation (RE)"
        badge={
          <Badge variant={rap.finalise ? "success" : "secondary"}>{rap.finalise ? "Finalisé" : "En rédaction"}</Badge>
        }
        sousTitre="Les résultats des tests sont repris automatiquement (parties 6 et 10) ; complétez les parties de la cellule. L'aperçu suit la catégorie en cours."
        etapes={etapes}
        etape={etape}
        onEtapeChange={setEtape}
        onEtapeActive={setSection}
        actions={
          peutModifier && (
            <Button type="button" size="sm" variant="outline" disabled={enCours} onClick={() => enregistrer(false)}>
              <Save className="size-4" aria-hidden /> Enregistrer
            </Button>
          )
        }
        actionFinale={
          peutModifier && (
            <Button
              type="button"
              size="sm"
              disabled={enCours || decision === null}
              title={decision === null ? "Choisissez d'abord une décision (étape Conclusion & décision)" : undefined}
              onClick={() => enregistrer(true)}
            >
              <CheckCircle2 className="size-4" aria-hidden /> {rap.finalise ? "Mettre à jour" : "Finaliser le RE"}
            </Button>
          )
        }
      />

      <ApercuDocument
        document={doc}
        section={section}
        urlEnregistreBase={`/api/projets/${projetId}/documents/RAPPORT_ESSAI`}
      />
    </div>
  );
}
