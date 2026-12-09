"use client";

import {
  DELAIS_STB,
  DIVISIONS_STB,
  LIBELLE_PRIORITE_STB,
  PRIORITES_STB,
  SPECIALITES_STB,
  type DelaiSTB,
  type PrioriteSTB,
} from "@/domain";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import type { EtapeFormulaire } from "./formulaire-etapes";

/** Champs saisis dans la STB (création comme modification). */
export interface SaisieSTB {
  dateEmission: string;
  delai: DelaiSTB;
  priorite: PrioriteSTB;
  budget: string;
  division: string;
  specialite: string;
  poc: string;
  casUsage: string;
  contraintes: string;
  developpementP1: string;
  developpementP2: string;
  developpementP3: string;
  divers: string;
}

export const LONGUEUR_MIN_CAS_USAGE = 5;

/**
 * Catégories communes de la STB : repères clés, description du besoin, développement souhaité.
 * `avecDate` ajoute la date d'émission aux repères (quand elle n'est pas saisie ailleurs).
 */
export function etapesSTB({
  valeur,
  onChange,
  prefixe,
  avecDate = false,
}: {
  valeur: SaisieSTB;
  onChange: (v: SaisieSTB) => void;
  prefixe: string;
  avecDate?: boolean;
}): EtapeFormulaire[] {
  const v = valeur;
  const set = <K extends keyof SaisieSTB>(k: K, val: SaisieSTB[K]) => onChange({ ...v, [k]: val });
  const id = (s: string) => `${prefixe}-${s}`;

  return [
    {
      id: "reperes",
      titre: "Repères clés",
      description: "Délai, priorité et rattachement de la demande.",
      complete: v.division.trim() !== "",
      contenu: (
        <div className="grid gap-4 sm:grid-cols-2">
          {avecDate && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={id("date")}>Date d&apos;émission</Label>
              <Input
                id={id("date")}
                type="date"
                value={v.dateEmission}
                onChange={(e) => set("dateEmission", e.target.value)}
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("delai")}>Délai</Label>
            <Select id={id("delai")} value={v.delai} onChange={(e) => set("delai", e.target.value as DelaiSTB)}>
              {v.delai && !DELAIS_STB.includes(v.delai) && <option value={v.delai}>{v.delai}</option>}
              {DELAIS_STB.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("priorite")}>Priorité</Label>
            <Select
              id={id("priorite")}
              value={v.priorite}
              onChange={(e) => set("priorite", e.target.value as PrioriteSTB)}
            >
              {v.priorite && !PRIORITES_STB.includes(v.priorite) && (
                <option value={v.priorite}>{LIBELLE_PRIORITE_STB[v.priorite] ?? v.priorite}</option>
              )}
              {PRIORITES_STB.map((p) => (
                <option key={p} value={p}>
                  {LIBELLE_PRIORITE_STB[p] ?? p}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("budget")}>Budget (si connu)</Label>
            <Input
              id={id("budget")}
              value={v.budget}
              onChange={(e) => set("budget", e.target.value)}
              placeholder="Ex. : 15 000 €"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("division")}>Division *</Label>
            <Select id={id("division")} value={v.division} onChange={(e) => set("division", e.target.value)}>
              {v.division && !DIVISIONS_STB.includes(v.division) && <option value={v.division}>{v.division}</option>}
              {DIVISIONS_STB.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("specialite")}>Spécialité</Label>
            <Select id={id("specialite")} value={v.specialite} onChange={(e) => set("specialite", e.target.value)}>
              <option value="">Aucune / non précisée</option>
              {v.specialite && !SPECIALITES_STB.includes(v.specialite) && (
                <option value={v.specialite}>{v.specialite}</option>
              )}
              {SPECIALITES_STB.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("poc")}>POC (personne contact)</Label>
            <Input
              id={id("poc")}
              value={v.poc}
              onChange={(e) => set("poc", e.target.value)}
              placeholder="Nom ou trigramme"
            />
          </div>
        </div>
      ),
    },
    {
      id: "besoin",
      titre: "Le besoin",
      description: "À quoi va servir le projet et dans quel cadre.",
      complete: v.casUsage.trim().length >= LONGUEUR_MIN_CAS_USAGE,
      contenu: (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("cas")}>Cas d&apos;usage *</Label>
            <p className="text-xs text-muted-foreground">
              Expliquez simplement à quoi va servir ce projet au quotidien.
            </p>
            <Textarea
              id={id("cas")}
              className="min-h-28"
              value={v.casUsage}
              onChange={(e) => set("casUsage", e.target.value)}
              placeholder="Ex. : Permettre aux équipes d'atelier de suivre les lots sans ressaisie papier."
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("contraintes")}>Contraintes</Label>
            <p className="text-xs text-muted-foreground">
              Matériel existant, règles de sécurité, environnement ou limites à respecter.
            </p>
            <Textarea
              id={id("contraintes")}
              className="min-h-24"
              value={v.contraintes}
              onChange={(e) => set("contraintes", e.target.value)}
              placeholder="Ex. : Utilisable avec des gants, sans accès internet externe."
            />
          </div>
        </>
      ),
    },
    {
      id: "developpement",
      titre: "Développement souhaité",
      description: "Classez vos attentes par ordre d'importance (P2 et P3 facultatifs).",
      complete: v.developpementP1.trim() !== "",
      contenu: (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("p1")}>P1 — Indispensable</Label>
            <Textarea
              id={id("p1")}
              className="min-h-16"
              value={v.developpementP1}
              onChange={(e) => set("developpementP1", e.target.value)}
              placeholder="Ce dont vous avez absolument besoin dès le départ."
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("p2")}>P2 — Important</Label>
            <Textarea
              id={id("p2")}
              className="min-h-16"
              value={v.developpementP2}
              onChange={(e) => set("developpementP2", e.target.value)}
              placeholder="Ce qui améliorera fortement l'usage dans un second temps."
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("p3")}>P3 — Bonus / plus tard</Label>
            <Textarea
              id={id("p3")}
              className="min-h-16"
              value={v.developpementP3}
              onChange={(e) => set("developpementP3", e.target.value)}
              placeholder="Les idées supplémentaires si le temps et le budget le permettent."
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id("divers")}>Divers (facultatif)</Label>
            <Textarea
              id={id("divers")}
              className="min-h-16"
              value={v.divers}
              onChange={(e) => set("divers", e.target.value)}
              placeholder="Toute autre information utile pour démarrer."
            />
          </div>
        </>
      ),
    },
  ];
}
