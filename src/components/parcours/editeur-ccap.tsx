"use client";

import type { ReactNode } from "react";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import type { ChoixOuiNonCCAP, CleListeCCAP, ContenuCCAP, JalonCCAP, UniteDelaiCCAP } from "@/domain";
import {
  dureeDepuisJalons,
  formaterEuros,
  lireMontantEuros,
  montantEnLettres,
  type ValeursAutoCCAP,
} from "@/lib/documents/ccap";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { AideRedaction, ListeDeuxChamps, Rubrique, uid } from "./blocs-edition";
import { FormulaireEtapes, type EtapeFormulaire } from "./formulaire-etapes";

const CFG = CONFIG_ORGANISATION.ccap;

/** Étape du formulaire → section de l'aperçu, pour le défilement automatique. */
export const SECTION_APERCU_CCAP: Record<string, string> = {
  couverture: "couverture",
  facturation: "art-3",
  documents: "art-4",
  objet: "art-6",
  duree: "art-7",
  paiement: "art-8",
  livraison: "art-9",
  propriete: "art-14",
  garantie: "art-15",
  penalites: "art-16",
  nantissement: "art-21",
  signatures: "art-24",
};

/** Jalons du CCAP pré-remplis à partir du calendrier des postes du CCTP. */
export function jalonsDepuisCctp(auto: ValeursAutoCCAP): JalonCCAP[] {
  return auto.jalons.map((j) => ({ ...j, id: uid("jal") }));
}

function Champ({
  id,
  label,
  valeur,
  auto,
  aide,
  multiligne,
  type,
  disabled,
  className,
  onChange,
}: {
  id: string;
  label: string;
  valeur: string;
  /** Valeur reprise automatiquement tant que le champ est vide (affichée en gris). */
  auto?: string;
  aide?: string;
  multiligne?: boolean;
  type?: string;
  disabled?: boolean;
  className?: string;
  onChange: (v: string) => void;
}) {
  const placeholder = auto?.trim() ? auto : "À compléter";
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <Label htmlFor={id}>{label}</Label>
      {multiligne ? (
        <Textarea id={id} value={valeur} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input id={id} type={type} value={valeur} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      )}
      {aide && <p className="text-[11px] text-muted-foreground">{aide}</p>}
    </div>
  );
}

function ChoixOuiNon({
  label,
  valeur,
  disabled,
  onChange,
}: {
  label: string;
  valeur: ChoixOuiNonCCAP;
  disabled?: boolean;
  onChange: (v: ChoixOuiNonCCAP) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex gap-2" role="radiogroup" aria-label={label}>
        {(["non", "oui"] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={valeur === c}
            disabled={disabled}
            onClick={() => onChange(valeur === c ? null : c)}
            className={cn(
              "rounded-md border px-4 py-1.5 text-sm font-medium transition-colors disabled:opacity-50",
              valeur === c ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {c === "oui" ? "Oui" : "Non"}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">Sans choix, les deux cases restent vides dans le document.</p>
    </div>
  );
}

/** Éditeur du CCAP valant acte d'engagement (Section Administration), calqué sur le modèle officiel. */
export function EditeurCcap({
  contenu,
  auto,
  disabled,
  onChange,
  titre,
  badge,
  sousTitre,
  actions,
  onEtapeActive,
  className,
}: {
  contenu: ContenuCCAP;
  auto: ValeursAutoCCAP;
  disabled?: boolean;
  onChange: (c: ContenuCCAP) => void;
  titre: ReactNode;
  badge?: ReactNode;
  sousTitre?: ReactNode;
  actions?: ReactNode;
  onEtapeActive?: (id: string) => void;
  className?: string;
}) {
  const maj = <K extends keyof ContenuCCAP>(cle: K, v: ContenuCCAP[K]) => onChange({ ...contenu, [cle]: v });
  const majJalon = (id: string, patch: Partial<JalonCCAP>) =>
    maj("jalons", contenu.jalons.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  const dureeJalons = dureeDepuisJalons(contenu.jalons.length > 0 ? contenu.jalons : auto.jalons);
  const champ = (cle: keyof ContenuCCAP & string, label: string, opts: { auto?: string; aide?: string; multiligne?: boolean; type?: string; className?: string } = {}) => (
    <Champ
      id={`ccap-${cle}`}
      label={label}
      valeur={String(contenu[cle] ?? "")}
      disabled={disabled}
      onChange={(v) => maj(cle, v as never)}
      {...opts}
    />
  );
  const liste = (cle: CleListeCCAP, label: string, aide: string) => (
    <Champ
      id={`ccap-liste-${cle}`}
      label={label}
      valeur={contenu.listes[cle] ?? ""}
      auto={auto.listes[cle].join("\n")}
      aide={aide}
      multiligne
      disabled={disabled}
      onChange={(v) => maj("listes", { ...contenu.listes, [cle]: v })}
    />
  );

  // Montants : contrôle de cohérence entre l'échéancier et le montant du marché
  const montantHT = lireMontantEuros(contenu.montantHT) ?? auto.montantHT;
  const montantTTC =
    lireMontantEuros(contenu.montantTTC) ?? (montantHT !== null ? Math.round(montantHT * (1 + CFG.parDefaut.tvaPourcent / 100)) : null);
  const sommeEcheances = contenu.echeancier.reduce((s, e) => s + (lireMontantEuros(e.montantHT) ?? 0), 0);
  const echeancesSaisies = contenu.echeancier.some((e) => lireMontantEuros(e.montantHT) !== null);
  const montantInvalide = (s: string) => s.trim() !== "" && lireMontantEuros(s) === null;

  const etapes: EtapeFormulaire[] = [
    {
      id: "couverture",
      titre: "Couverture",
      description: "Titre, numéro du marché, titulaire et annexes. Les champs vides reprennent les informations déjà saisies (projet, CCTP, marché).",
      complete: Boolean((contenu.titulaireSociete || auto.titulaire) && contenu.devisNumero && contenu.devisDate),
      contenu: (
        <div className="flex flex-col gap-3">
          {champ("titreProjet", "Titre du marché (couverture)", { auto: auto.titreProjet })}
          {champ("procedurePassation", "Procédure de passation", {
            auto: CFG.procedurePassation,
            multiligne: true,
            aide: "Texte affiché sous le numéro du marché, sur la couverture.",
          })}
          <div className="grid gap-3 sm:grid-cols-2">
            {champ("numeroMarche", "Marché n°", { auto: auto.numeroMarche })}
            {champ("titulaireSociete", "Titulaire (société)", { auto: auto.titulaire, aide: "Repris du CCTP s'il est vide." })}
          </div>
          <Rubrique titre="Annexe 1 · Devis du titulaire">
            <div className="grid gap-3 sm:grid-cols-2">
              {champ("devisNumero", "Devis n°")}
              {champ("devisDate", "Date du devis", { type: "date" })}
            </div>
          </Rubrique>
          <Rubrique titre="Annexes supplémentaires">
            <p className="text-xs text-muted-foreground">L&apos;annexe 2 « Coordonnées bancaires du titulaire » est toujours présente.</p>
            <ListeDeuxChamps
              items={contenu.annexesSupplementaires}
              champs={["a", "b"]}
              placeholders={["Annexe 3", "Intitulé de l'annexe"]}
              largeurPremier="110px"
              libelleAjout="Ajouter une annexe"
              vide="Aucune annexe supplémentaire."
              disabled={disabled}
              creer={() => ({ id: uid("anx"), a: `Annexe ${contenu.annexesSupplementaires.length + 3}`, b: "" })}
              onChange={(v) => maj("annexesSupplementaires", v)}
            />
          </Rubrique>
        </div>
      ),
    },
    {
      id: "facturation",
      titre: "Facturation",
      description: "Article 3 · identifiants Chorus Pro du Service gestionnaire.",
      complete: Boolean(contenu.siret && contenu.codeServiceChorus && contenu.numeroEngagement && contenu.emailFactures),
      contenu: (
        <div className="grid gap-3 sm:grid-cols-2">
          {champ("siret", "Siret de l'établissement")}
          {champ("codeServiceChorus", "Code Service Chorus Pro")}
          {champ("numeroEngagement", "Numéro d'engagement")}
          {champ("emailFactures", "Adresse électronique des factures", { type: "email" })}
        </div>
      ),
    },
    {
      id: "documents",
      titre: "Documents & définitions",
      description: "Articles 4 et 5 · pièces de référence, accord de confidentialité et définitions.",
      complete: Boolean(contenu.ndaNumero),
      contenu: (
        <div className="flex flex-col gap-3">
          {champ("documentsReference", "Documents de référence du CCTP (4.2)", { auto: auto.documentsReference, aide: "Repris du CCTP s'il est vide." })}
          <div className="grid gap-3 sm:grid-cols-2">
            {champ("ndaNumero", "Accord de confidentialité : NDA n°")}
            {champ("ndaDate", "Signé le", { type: "date" })}
          </div>
          <Rubrique titre="Définitions propres au projet (article 5)">
            <p className="text-xs text-muted-foreground">
              Acheteur, Titulaire, Prestations, Fournitures, Jalon et Admission sont toujours définis.{" "}
              {contenu.definitions.length === 0 && auto.definitions.length > 0
                ? `Sans saisie, les ${auto.definitions.length} sigles et termes du CCTP sont repris.`
                : ""}
            </p>
            <ListeDeuxChamps
              items={contenu.definitions}
              champs={["a", "b"]}
              placeholders={["Terme", "Définition"]}
              libelleAjout="Ajouter une définition"
              vide={auto.definitions.length > 0 ? auto.definitions.map((d) => d.terme).join(", ") : "Aucune définition supplémentaire."}
              disabled={disabled}
              creer={() => ({ id: uid("def"), a: "", b: "" })}
              onChange={(v) => maj("definitions", v)}
            />
          </Rubrique>
          {champ("designationFournitures", "Fournitures attendues (art. 5 et 15.1)", { auto: auto.designationFournitures })}
        </div>
      ),
    },
    {
      id: "objet",
      titre: "Objet & montant",
      description: "Article 6 · objet du marché, prestations et prix global et forfaitaire.",
      complete: montantHT !== null,
      contenu: (
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {champ("beneficiaire", "Équipements destinés à", { auto: auto.beneficiaire })}
            {champ("designationProjet", "Dans le cadre du projet", { auto: auto.designationProjet })}
          </div>
          {liste("prestations", "Prestations (une par ligne)", "Reprises des fournitures du CCTP tant que la liste est vide.")}
          <div className="grid gap-3 sm:grid-cols-2">
            {champ("montantHT", "Montant HT (€)", {
              auto: auto.montantHT !== null ? formaterEuros(auto.montantHT) : "",
              aide: montantInvalide(contenu.montantHT) ? "Montant illisible (ex. 111 064,80)." : "Repris du montant engagé s'il est vide.",
            })}
            {champ("montantTTC", "Montant TTC (€)", {
              auto: montantHT !== null ? formaterEuros(Math.round(montantHT * (1 + CFG.parDefaut.tvaPourcent / 100))) : "",
              aide: montantInvalide(contenu.montantTTC) ? "Montant illisible (ex. 133 277,76)." : `Calculé avec une TVA de ${CFG.parDefaut.tvaPourcent} % s'il est vide.`,
            })}
          </div>
          {montantHT !== null && (
            <p className="rounded-md bg-muted/60 px-3 py-2 text-xs">
              Soit <strong>{montantEnLettres(montantHT)}</strong> hors taxes
              {montantTTC !== null && (
                <>
                  , et <strong>{montantEnLettres(montantTTC)}</strong> toutes taxes comprises
                </>
              )}
              .
            </p>
          )}
        </div>
      ),
    },
    {
      id: "duree",
      titre: "Durée & jalons",
      description: "Article 7 · durée prévisionnelle à compter de T0 et jalons contractuels.",
      complete: contenu.jalons.some((j) => j.delai.trim() && j.intitule.trim()),
      contenu: (
        <div className="flex flex-col gap-3">
          <Rubrique
            titre="Jalons contractuels (7.2)"
            action={
              auto.jalons.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => maj("jalons", jalonsDepuisCctp(auto))}
                >
                  <RotateCcw className="size-3.5" aria-hidden /> Reprendre le calendrier du CCTP
                </Button>
              ) : undefined
            }
          >
            {contenu.jalons.length === 0 ? (
              <p className="text-xs text-muted-foreground">Aucun jalon. Ajoutez-en un : choisissez son échéance à partir de T0, puis décrivez-le.</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {contenu.jalons.map((j, i) => (
                  <li key={j.id} className="grid items-center gap-2 sm:grid-cols-[auto_5rem_7.5rem_1fr_auto]">
                    <span className="text-xs font-medium text-muted-foreground">T0 +</span>
                    <Input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label={`Délai du jalon ${i + 1}`}
                      value={j.delai}
                      disabled={disabled}
                      onChange={(e) => majJalon(j.id, { delai: e.target.value })}
                    />
                    <select
                      aria-label={`Unité du délai du jalon ${i + 1}`}
                      className="h-9 rounded-md border bg-transparent px-2 text-sm disabled:opacity-50"
                      value={j.unite}
                      disabled={disabled}
                      onChange={(e) => majJalon(j.id, { unite: e.target.value as UniteDelaiCCAP })}
                    >
                      <option value="jours">jours</option>
                      <option value="semaines">semaines</option>
                      <option value="mois">mois</option>
                    </select>
                    <Input
                      aria-label={`Intitulé du jalon ${i + 1}`}
                      placeholder="Ex. Poste 1 : livraison du prototype"
                      value={j.intitule}
                      disabled={disabled}
                      onChange={(e) => majJalon(j.id, { intitule: e.target.value })}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={disabled}
                      aria-label={`Supprimer le jalon ${i + 1}`}
                      onClick={() => maj("jalons", contenu.jalons.filter((x) => x.id !== j.id))}
                    >
                      <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                    </Button>
                  </li>
                ))}
              </ol>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-fit"
              disabled={disabled}
              onClick={() => {
                const dernier = contenu.jalons[contenu.jalons.length - 1];
                maj("jalons", [...contenu.jalons, { id: uid("jal"), delai: "", unite: dernier?.unite ?? "mois", intitule: "" }]);
              }}
            >
              <Plus className="size-3.5" aria-hidden /> Ajouter un jalon
            </Button>
          </Rubrique>
          {champ("dureeMois", "Durée prévisionnelle (mois)", {
            auto: dureeJalons,
            className: "sm:max-w-xs",
            aide: dureeJalons ? `Calculée à partir du dernier jalon (${dureeJalons} mois) si elle est vide.` : "Calculée à partir du dernier jalon si elle est vide.",
          })}
        </div>
      ),
    },
    {
      id: "paiement",
      titre: "Paiement",
      description: "Article 8 · échéancier de paiement et délai global.",
      complete: echeancesSaisies,
      contenu: (
        <div className="flex flex-col gap-3">
          <Rubrique titre="Échéancier">
            <ListeDeuxChamps
              items={contenu.echeancier}
              champs={["libelle", "montantHT"]}
              placeholders={["Échéance", "Montant HT"]}
              largeurPremier="1fr"
              libelleAjout="Ajouter une échéance"
              vide="Aucune échéance : les trois échéances du modèle seront affichées sans montant."
              disabled={disabled}
              creer={() => ({ id: uid("ech"), libelle: "", montantHT: "" })}
              onChange={(v) => maj("echeancier", v)}
            />
            {echeancesSaisies && (
              <p className={cn("text-xs", montantHT !== null && sommeEcheances !== montantHT ? "text-amber-700" : "text-muted-foreground")}>
                Total de l&apos;échéancier : {formaterEuros(sommeEcheances)}
                {montantHT !== null && sommeEcheances !== montantHT && ` — différent du montant du marché (${formaterEuros(montantHT)} HT).`}
              </p>
            )}
          </Rubrique>
          {champ("delaiPaiementJours", "Délai global de paiement (jours)", { auto: auto.delaiPaiementJours, className: "sm:max-w-xs" })}
        </div>
      ),
    },
    {
      id: "livraison",
      titre: "Livraison & documentation",
      description: "Article 9 · adresse de livraison ; article 11.3 · documents techniques attendus.",
      complete: Boolean(contenu.livraisonAdresse || auto.livraisonAdresse.length > 0),
      contenu: (
        <div className="flex flex-col gap-3">
          {champ("livraisonDestinataire", "Destinataire", { auto: auto.livraisonDestinataire })}
          {champ("livraisonAdresse", "Adresse (une ligne par ligne d'adresse)", {
            auto: auto.livraisonAdresse.join("\n"),
            multiligne: true,
            aide: "Reprise du CCTP si elle est vide.",
          })}
          {champ("documentsTechniquesProjet", "Documents techniques remis (11.3)", { auto: auto.documentsTechniquesProjet })}
        </div>
      ),
    },
    {
      id: "propriete",
      titre: "Propriété intellectuelle",
      description: "Article 14 · listes reprises du modèle, à adapter si besoin (une ligne par puce).",
      contenu: (
        <div className="flex flex-col gap-3">
          {liste("resultats", "14.2 · Résultats réalisés dans le cadre du marché", "Texte du modèle tant que la liste est vide.")}
          {liste("cessionDroits", "14.2 · Droits cédés", "Texte du modèle tant que la liste est vide.")}
          {liste("documentsTechniques", "14.4 · Documents techniques remis", "Texte du modèle tant que la liste est vide.")}
        </div>
      ),
    },
    {
      id: "garantie",
      titre: "Garantie",
      description: "Article 15 · durée, défauts couverts et délais d'intervention.",
      complete: Boolean(contenu.delaiPriseEnChargeJours && contenu.delaiReparationJours),
      contenu: (
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {champ("garantieMois", "Durée de garantie (mois)", { auto: auto.garantieMois })}
            {champ("delaiPriseEnChargeJours", "Prise en charge (jours ouvrés)")}
            {champ("delaiReparationJours", "Réparation (jours ouvrés)")}
          </div>
          {liste("defautsCouverts", "15.2 · Défauts couverts", "Texte du modèle tant que la liste est vide.")}
        </div>
      ),
    },
    {
      id: "penalites",
      titre: "Pénalités",
      description: "Article 16 · taux, plafond, délai d'observations et tableau libre.",
      complete: Boolean(contenu.delaiObservationsJours),
      contenu: (
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {champ("penaliteTauxJour", "Pénalité par jour (% du HT)", { auto: auto.penaliteTauxJour })}
            {champ("penalitePlafond", "Plafond (% du HT total)", { auto: auto.penalitePlafond })}
            {champ("delaiObservationsJours", "Observations (jours ouvrés)")}
          </div>
          <Rubrique titre="Tableau libre (avant le 16.1)">
            <p className="text-xs text-muted-foreground">
              Le modèle prévoit un tableau de {CFG.parDefaut.tableauLibreLignes} lignes sur 2 colonnes, laissé vide s&apos;il n&apos;est pas renseigné.
            </p>
            <ListeDeuxChamps
              items={contenu.tableauLibre}
              champs={["a", "b"]}
              placeholders={["Colonne 1", "Colonne 2"]}
              largeurPremier="1fr"
              libelleAjout="Ajouter une ligne"
              vide="Tableau vide."
              disabled={disabled}
              creer={() => ({ id: uid("tl"), a: "", b: "" })}
              onChange={(v) => maj("tableauLibre", v)}
            />
          </Rubrique>
        </div>
      ),
    },
    {
      id: "nantissement",
      titre: "Nantissement",
      description: "Article 21 · coordonnées de la personne chargée des renseignements.",
      complete: Boolean(contenu.nantissementContact && contenu.nantissementCourriel),
      contenu: (
        <div className="flex flex-col gap-3">
          {champ("nantissementContact", "Coordonnées (une ligne par ligne)", { multiligne: true })}
          {champ("nantissementCourriel", "Courriel", { type: "email" })}
        </div>
      ),
    },
    {
      id: "signatures",
      titre: "Engagement & signatures",
      description: "Article 24 · choix du titulaire et signatures.",
      complete: contenu.avance !== null && contenu.reconduction !== null && Boolean(contenu.titulaireSignataire || auto.titulaireSignataire),
      contenu: (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <ChoixOuiNon label="Le titulaire renonce au bénéfice de l'avance" valeur={contenu.avance} disabled={disabled} onChange={(v) => maj("avance", v)} />
            <ChoixOuiNon label="Le marché est reconductible" valeur={contenu.reconduction} disabled={disabled} onChange={(v) => maj("reconduction", v)} />
          </div>
          <Rubrique titre="24.1 · Titulaire">
            <div className="grid gap-3 sm:grid-cols-2">
              {champ("titulaireSignataire", "Nom du signataire", { auto: auto.titulaireSignataire })}
              {champ("titulaireFonction", "Fonction")}
            </div>
            {champ("lieuDateTitulaire", "Lieu et date de la signature", { aide: "Peut rester vide : renseigné à la signature." })}
          </Rubrique>
          <Rubrique titre="24.2 · Pouvoir adjudicateur">
            {champ("lieuDateRPA", "Lieu et date de la signature")}
          </Rubrique>
          <AideRedaction texte={`Le représentant du pouvoir adjudicateur (${CFG.rpa.identite}, ${CFG.rpa.fonction}) et les mentions de l'organisation se règlent dans le fichier de configuration.`} />
        </div>
      ),
    },
  ];

  return (
    <FormulaireEtapes
      titre={titre}
      badge={badge}
      sousTitre={sousTitre}
      etapes={etapes}
      actions={actions}
      onEtapeActive={onEtapeActive}
      className={className}
    />
  );
}
