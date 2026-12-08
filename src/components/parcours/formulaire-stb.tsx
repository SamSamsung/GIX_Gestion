"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ChevronDown, Send } from "lucide-react";
import {
  DELAIS_STB,
  DIVISIONS_STB,
  LIBELLE_PRIORITE_STB,
  PRIORITES_STB,
  SPECIALITES_STB,
  type DelaiSTB,
  type PrioriteSTB,
} from "@/domain";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { construireDocumentSTB } from "@/lib/documents/templates";
import { actionSoumettreBesoinSTB } from "@/app/(app)/projets/parcours-actions";
import { ApercuDocument } from "./apercu-document";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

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

  const [dateEmission, setDateEmission] = useState(() => new Date().toISOString().slice(0, 10));
  const [delai, setDelai] = useState<DelaiSTB>(CONFIG_ORGANISATION.stb.delaiParDefaut);
  const [priorite, setPriorite] = useState<PrioriteSTB>(CONFIG_ORGANISATION.stb.prioriteParDefaut);
  const [budget, setBudget] = useState("");
  const [division, setDivision] = useState<string>(DIVISIONS_STB[0] ?? "");
  const [specialite, setSpecialite] = useState("");
  const [poc, setPoc] = useState(demandeurNom);

  const [casUsage, setCasUsage] = useState("");
  const [contraintes, setContraintes] = useState("");
  const [developpementP1, setDeveloppementP1] = useState("");
  const [developpementP2, setDeveloppementP2] = useState("");
  const [developpementP3, setDeveloppementP3] = useState("");
  const [divers, setDivers] = useState("");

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
          dateEmission: dateEmission || null,
          delai,
          priorite,
          budget,
          division,
          specialite,
          poc,
          casUsage,
          contraintes,
          developpementP1,
          developpementP2,
          developpementP3,
          divers,
        },
      ),
    [
      budget,
      casUsage,
      celluleId,
      celluleNom,
      contraintes,
      dateEmission,
      delai,
      demandeurNom,
      developpementP1,
      developpementP2,
      developpementP3,
      divers,
      division,
      nom,
      poc,
      priorite,
      progNom,
      specialite,
    ],
  );

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    startTransition(async () => {
      const res = await actionSoumettreBesoinSTB({
        nom,
        celluleId,
        programmeId: programmeId || null,
        modeleId: modeleId || null,
        suiveurId: suiveurId || null,
        dateEmission: dateEmission || null,
        delai,
        priorite,
        budget,
        division,
        specialite,
        poc,
        casUsage,
        contraintes,
        developpementP1,
        developpementP2,
        developpementP3,
        divers,
      });
      if (res.statut === "erreur") {
        setErreur(res.message);
      } else {
        router.push(`/projets/${res.projetId}`);
      }
    });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Formulaire STB</CardTitle>
          <p className="text-sm text-muted-foreground">
            Remplissez les informations utiles ci-dessous. Votre document officiel se met en forme automatiquement à droite.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={soumettre} className="flex flex-col gap-6">
            {erreur && (
              <Alert variant="erreur">
                <p>{erreur}</p>
              </Alert>
            )}

            {/* Bloc 1 : Le projet */}
            <section className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-foreground">1. Le projet</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <Label htmlFor="stb-nom">Nom du projet *</Label>
                  <Input
                    id="stb-nom"
                    required
                    minLength={3}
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
                    required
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
                    value={dateEmission}
                    onChange={(e) => setDateEmission(e.target.value)}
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
            </section>

            {/* Bloc 2 : En-tête de la fiche */}
            <section className="flex flex-col gap-4 border-t pt-5">
              <h3 className="text-sm font-semibold text-foreground">2. Repères clés</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-delai">Délai</Label>
                  <Select id="stb-delai" value={delai} onChange={(e) => setDelai(e.target.value as DelaiSTB)}>
                    {DELAIS_STB.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-priorite">Priorité</Label>
                  <Select
                    id="stb-priorite"
                    value={priorite}
                    onChange={(e) => setPriorite(e.target.value as PrioriteSTB)}
                  >
                    {PRIORITES_STB.map((p) => (
                      <option key={p} value={p}>
                        {LIBELLE_PRIORITE_STB[p] ?? p}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-budget">Budget (si connu)</Label>
                  <Input
                    id="stb-budget"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="Ex. : 15 000 €"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-division">Division *</Label>
                  <Select
                    id="stb-division"
                    value={division}
                    onChange={(e) => setDivision(e.target.value)}
                    required
                  >
                    {DIVISIONS_STB.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-specialite">Spécialité</Label>
                  <Select id="stb-specialite" value={specialite} onChange={(e) => setSpecialite(e.target.value)}>
                    <option value="">Aucune / non précisée</option>
                    {SPECIALITES_STB.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-poc">POC (personne contact)</Label>
                  <Input
                    id="stb-poc"
                    value={poc}
                    onChange={(e) => setPoc(e.target.value)}
                    placeholder="Nom ou trigramme"
                  />
                </div>
              </div>
            </section>

            {/* Bloc 3 : Contenu du besoin */}
            <section className="flex flex-col gap-4 border-t pt-5">
              <h3 className="text-sm font-semibold text-foreground">3. Description du besoin</h3>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stb-cas">Cas d&apos;usage *</Label>
                <p className="text-xs text-muted-foreground">
                  Expliquez simplement à quoi va servir ce projet au quotidien.
                </p>
                <Textarea
                  id="stb-cas"
                  required
                  minLength={5}
                  value={casUsage}
                  onChange={(e) => setCasUsage(e.target.value)}
                  placeholder="Ex. : Permettre aux équipes d'atelier de suivre les lots sans ressaisie papier."
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stb-contraintes">Contraintes</Label>
                <p className="text-xs text-muted-foreground">
                  Matériel existant, règles de sécurité, environnement ou limites à respecter.
                </p>
                <Textarea
                  id="stb-contraintes"
                  value={contraintes}
                  onChange={(e) => setContraintes(e.target.value)}
                  placeholder="Ex. : Utilisable avec des gants, sans accès internet externe."
                />
              </div>

              <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3.5">
                <div>
                  <p className="text-sm font-medium text-foreground">Développement souhaité</p>
                  <p className="text-xs text-muted-foreground">
                    Classez ce que vous attendez par ordre d&apos;importance (facultatif pour P2 et P3).
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-p1">P1 — Indispensable</Label>
                  <Textarea
                    id="stb-p1"
                    className="min-h-16"
                    value={developpementP1}
                    onChange={(e) => setDeveloppementP1(e.target.value)}
                    placeholder="Ce dont vous avez absolument besoin dès le départ."
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-p2">P2 — Important</Label>
                  <Textarea
                    id="stb-p2"
                    className="min-h-16"
                    value={developpementP2}
                    onChange={(e) => setDeveloppementP2(e.target.value)}
                    placeholder="Ce qui améliorera fortement l'usage dans un second temps."
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-p3">P3 — Bonus / plus tard</Label>
                  <Textarea
                    id="stb-p3"
                    className="min-h-16"
                    value={developpementP3}
                    onChange={(e) => setDeveloppementP3(e.target.value)}
                    placeholder="Les idées supplémentaires si le temps et le budget le permettent."
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stb-divers">Divers (facultatif)</Label>
                <Textarea
                  id="stb-divers"
                  className="min-h-16"
                  value={divers}
                  onChange={(e) => setDivers(e.target.value)}
                  placeholder="Toute autre information utile pour démarrer."
                />
              </div>
            </section>

            <Button type="submit" disabled={enCours} className="w-fit">
              <Send className="size-4" aria-hidden />
              {enCours ? "Création en cours…" : "Créer le projet et déposer la STB"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <ApercuDocument document={documentApercu} className="xl:sticky xl:top-20 xl:self-start" />
    </div>
  );
}
