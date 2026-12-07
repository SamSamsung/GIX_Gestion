"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Send } from "lucide-react";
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
  const [serviceDemandeur, setServiceDemandeur] = useState("");
  const [contexte, setContexte] = useState("");
  const [besoinFonctionnel, setBesoinFonctionnel] = useState("");
  const [utilisateursCibles, setUtilisateursCibles] = useState("");
  const [contraintesTechniques, setContraintesTechniques] = useState("");
  const [urgence, setUrgence] = useState<"NORMALE" | "PRIORITAIRE" | "CRITIQUE">("NORMALE");
  const [dateSouhaitee, setDateSouhaitee] = useState("");

  const celluleNom = cellules.find((c) => c.id === celluleId)?.libelle ?? "Cellule";
  const progNom = programmes.find((p) => p.id === programmeId)?.nom ?? null;

  const documentApercu = useMemo(
    () =>
      construireDocumentSTB(
        {
          projetCode: "NOUVEAU",
          projetNom: nom.trim() || "Nouveau projet (en cours de saisie)",
          celluleNom,
          programmeNom: progNom,
          porteurNom: demandeurNom,
        },
        {
          soumis: false,
          soumisParId: null,
          soumisLe: null,
          serviceDemandeur,
          contexte,
          besoinFonctionnel,
          utilisateursCibles,
          contraintesTechniques,
          urgence,
          dateSouhaitee: dateSouhaitee || null,
        },
      ),
    [
      besoinFonctionnel,
      celluleNom,
      contexte,
      contraintesTechniques,
      dateSouhaitee,
      demandeurNom,
      nom,
      progNom,
      serviceDemandeur,
      urgence,
      utilisateursCibles,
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
        serviceDemandeur,
        contexte,
        besoinFonctionnel,
        utilisateursCibles,
        contraintesTechniques,
        urgence,
        dateSouhaitee: dateSouhaitee || null,
      });
      if (res.statut === "erreur") {
        setErreur(res.message);
      } else {
        router.push(`/projets/${res.projetId}`);
      }
    });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1.15fr_0.95fr]">
      <Card>
        <CardHeader>
          <CardTitle>Nouveau projet · Expression de besoin (STB)</CardTitle>
          <p className="text-sm text-muted-foreground">
            Créer un projet commence par sa STB. L&apos;aperçu se met à jour en direct à droite (téléchargeable en PDF ou LibreOffice) et vous devenez automatiquement porteur du projet.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={soumettre} className="flex flex-col gap-4">
            {erreur && (
              <Alert variant="erreur">
                <p>{erreur}</p>
              </Alert>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="stb-nom">Intitulé du projet / besoin *</Label>
                <Input
                  id="stb-nom"
                  required
                  minLength={3}
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  placeholder="Ex. : Automatisation des demandes de matériel"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stb-cellule">Cellule sollicitée *</Label>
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
                <Label htmlFor="stb-service">Service demandeur *</Label>
                <Input
                  id="stb-service"
                  required
                  minLength={2}
                  value={serviceDemandeur}
                  onChange={(e) => setServiceDemandeur(e.target.value)}
                  placeholder="Ex. : Service Logistique / Atelier B"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stb-programme">Programme (optionnel)</Label>
                <Select id="stb-programme" value={programmeId} onChange={(e) => setProgrammeId(e.target.value)}>
                  <option value="">Hors programme / à affecter</option>
                  {programmes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nom}
                    </option>
                  ))}
                </Select>
              </div>

              {peutChoisirSuiveur && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-suiveur">Suiveur de projet (optionnel)</Label>
                  <Select id="stb-suiveur" value={suiveurId} onChange={(e) => setSuiveurId(e.target.value)}>
                    <option value="">— Automatique (par défaut dans la cellule) —</option>
                    {(cellules.find((c) => c.id === celluleId)?.suiveurs ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nom}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {modeles.length > 1 && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="stb-modele">Modèle de cycle</Label>
                  <Select id="stb-modele" value={modeleId} onChange={(e) => setModeleId(e.target.value)}>
                    {modeles.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nom}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stb-urgence">Priorité</Label>
                <Select
                  id="stb-urgence"
                  value={urgence}
                  onChange={(e) => setUrgence(e.target.value as "NORMALE" | "PRIORITAIRE" | "CRITIQUE")}
                >
                  <option value="NORMALE">Normale</option>
                  <option value="PRIORITAIRE">Prioritaire</option>
                  <option value="CRITIQUE">Critique</option>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stb-date">Échéance souhaitée</Label>
                <Input id="stb-date" type="date" value={dateSouhaitee} onChange={(e) => setDateSouhaitee(e.target.value)} />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="stb-contexte">Contexte et situation actuelle</Label>
              <Textarea
                id="stb-contexte"
                value={contexte}
                onChange={(e) => setContexte(e.target.value)}
                placeholder="Décrivez le constat terrain, les irritants ou les enjeux."
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="stb-besoin">Besoin fonctionnel exprimé *</Label>
              <Textarea
                id="stb-besoin"
                required
                minLength={10}
                className="min-h-28"
                value={besoinFonctionnel}
                onChange={(e) => setBesoinFonctionnel(e.target.value)}
                placeholder="Que doit permettre la solution attendue ? Quels résultats concrets ?"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="stb-cibles">Utilisateurs cibles / services concernés</Label>
              <Input
                id="stb-cibles"
                value={utilisateursCibles}
                onChange={(e) => setUtilisateursCibles(e.target.value)}
                placeholder="Ex. : Opérateurs de terrain, chefs d'équipe…"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="stb-contraintes">Contraintes particulières (délais, sécurité, environnement)</Label>
              <Textarea
                id="stb-contraintes"
                value={contraintesTechniques}
                onChange={(e) => setContraintesTechniques(e.target.value)}
                placeholder="Ex. : Utilisation sans connexion réseau, compatibilité matériel…"
              />
            </div>

            <Button type="submit" disabled={enCours} className="w-fit">
              <Send className="size-4" aria-hidden />
              {enCours ? "Création du projet…" : "Créer le projet et soumettre la STB"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <ApercuDocument document={documentApercu} className="xl:sticky xl:top-6 xl:self-start" />
    </div>
  );
}
