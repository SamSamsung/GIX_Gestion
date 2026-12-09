"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ChevronDown, Send } from "lucide-react";
import { DIVISIONS_STB } from "@/domain";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { construireDocumentSTB } from "@/lib/documents/templates";
import { actionSoumettreBesoinSTB } from "@/app/(app)/projets/parcours-actions";
import { ApercuDocument } from "./apercu-document";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { LONGUEUR_MIN_CAS_USAGE, etapesSTB, type SaisieSTB } from "./champs-stb";
import { FormulaireEtapes, type EtapeFormulaire } from "./formulaire-etapes";

export function FormulaireNouveauBesoinSTB({
  cellules,
  programmes,
  modeles,
  demandeurNom,
  peutChoisirSuiveur = false,
}: {
  cellules: { id: string; libelle: string; suiveurs?: { id: string; nom: string }[] }[];
  programmes: { id: string; nom: string }[];
  modeles: { id: string; nom: string }[];
  demandeurNom: string;
  peutChoisirSuiveur?: boolean;
}) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  const [nom, setNom] = useState("");
  const [celluleId, setCelluleId] = useState(cellules[0]?.id ?? "");
  const [programmeId, setProgrammeId] = useState("");
  const [modeleId, setModeleId] = useState(modeles[0]?.id ?? "");
  const [suiveurId, setSuiveurId] = useState("");

  const [saisie, setSaisie] = useState<SaisieSTB>(() => ({
    dateEmission: new Date().toISOString().slice(0, 10),
    delai: CONFIG_ORGANISATION.stb.delaiParDefaut,
    priorite: CONFIG_ORGANISATION.stb.prioriteParDefaut,
    budget: "",
    division: DIVISIONS_STB[0] ?? "",
    specialite: "",
    poc: demandeurNom,
    casUsage: "",
    contraintes: "",
    developpementP1: "",
    developpementP2: "",
    developpementP3: "",
    divers: "",
  }));
  const [etape, setEtape] = useState(0);
  const [sectionApercu, setSectionApercu] = useState<string>();

  const celluleNom = cellules.find((c) => c.id === celluleId)?.libelle ?? "Cellule";
  const progNom = programmes.find((p) => p.id === programmeId)?.nom ?? null;
  const suiveursCellule = cellules.find((c) => c.id === celluleId)?.suiveurs ?? [];
  const aOptionsClassement = programmes.length > 0 || peutChoisirSuiveur || modeles.length > 1;

  const documentApercu = useMemo(
    () =>
      construireDocumentSTB(
        {
          projetCode: "NOUVEAU",
          projetNom: nom.trim() || "NOM DU PROJET",
          celluleId,
          celluleNom,
          programmeNom: progNom,
          porteurNom: demandeurNom,
        },
        {
          soumis: false,
          soumisParId: null,
          soumisLe: null,
          ...saisie,
          dateEmission: saisie.dateEmission || null,
        },
      ),
    [celluleId, celluleNom, demandeurNom, nom, progNom, saisie],
  );

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    if (nom.trim().length < 3) {
      setErreur("Indiquez un nom de projet (3 caractères minimum).");
      setEtape(0);
      return;
    }
    if (saisie.casUsage.trim().length < LONGUEUR_MIN_CAS_USAGE) {
      setErreur("Décrivez le cas d'usage du projet.");
      setEtape(2);
      return;
    }
    startTransition(async () => {
      const res = await actionSoumettreBesoinSTB({
        nom,
        celluleId,
        programmeId: programmeId || null,
        modeleId: modeleId || null,
        suiveurId: suiveurId || null,
        ...saisie,
        dateEmission: saisie.dateEmission || null,
      });
      if (res.statut === "erreur") {
        setErreur(res.message);
      } else {
        router.push(`/projets/${res.projetId}`);
      }
    });
  };

  const etapeProjet: EtapeFormulaire = {
    id: "projet",
    titre: "Le projet",
    description: "Nom du projet et cellule qui traitera la demande.",
    complete: nom.trim().length >= 3 && celluleId !== "",
    contenu: (
      <>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="stb-nom">Nom du projet *</Label>
            <Input
              id="stb-nom"
              autoFocus
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder={CONFIG_ORGANISATION.identite.placeholderNomProjetStb}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stb-cellule">Cellule qui traite la demande *</Label>
            <Select
              id="stb-cellule"
              value={celluleId}
              onChange={(e) => {
                setCelluleId(e.target.value);
                setSuiveurId("");
              }}
            >
              {cellules.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.libelle}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stb-date">Date d&apos;émission</Label>
            <Input
              id="stb-date"
              type="date"
              value={saisie.dateEmission}
              onChange={(e) => setSaisie({ ...saisie, dateEmission: e.target.value })}
            />
          </div>
        </div>

        {aOptionsClassement && (
          <details className="rounded-lg border bg-muted/20 px-3.5 py-2.5 text-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-muted-foreground hover:text-foreground">
              <span>Options de classement (facultatif)</span>
              <ChevronDown className="size-4" aria-hidden />
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {programmes.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-programme">Programme</Label>
                  <Select id="stb-programme" value={programmeId} onChange={(e) => setProgrammeId(e.target.value)}>
                    <option value="">Hors programme / à classer</option>
                    {programmes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nom}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {peutChoisirSuiveur && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-suiveur">Suiveur dans la cellule</Label>
                  <Select id="stb-suiveur" value={suiveurId} onChange={(e) => setSuiveurId(e.target.value)}>
                    <option value="">Automatique (par défaut)</option>
                    {suiveursCellule.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nom}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {modeles.length > 1 && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-modele">Parcours type</Label>
                  <Select id="stb-modele" value={modeleId} onChange={(e) => setModeleId(e.target.value)}>
                    {modeles.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nom}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>
          </details>
        )}
      </>
    ),
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
      <FormulaireEtapes
        titre="Formulaire STB"
        sousTitre="Remplissez chaque catégorie puis passez à la suivante avec la flèche. Le document officiel se met en forme à droite."
        etape={etape}
        onEtapeChange={setEtape}
        onEtapeActive={setSectionApercu}
        onSubmit={soumettre}
        entete={
          erreur && (
            <Alert variant="erreur">
              <p>{erreur}</p>
            </Alert>
          )
        }
        etapes={[etapeProjet, ...etapesSTB({ valeur: saisie, onChange: setSaisie, prefixe: "stb" })]}
        actionFinale={
          <Button type="submit" size="sm" disabled={enCours}>
            <Send className="size-4" aria-hidden />
            {enCours ? "Création en cours…" : "Créer le projet et déposer la STB"}
          </Button>
        }
      />

      <ApercuDocument document={documentApercu} section={sectionApercu} />
    </div>
  );
}
