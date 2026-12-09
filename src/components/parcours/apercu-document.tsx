"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText } from "lucide-react";
import { formaterCodeExigenceCdc } from "@/domain";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { DocumentModele, DonneesDocumentCDC, DonneesDocumentSTB } from "@/lib/documents/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  FeuilleCcapOfficielle,
  FeuilleContractuelleOfficielle,
  FeuilleFdpOfficielle,
  FeuilleFeOfficielle,
  FeuillePeOfficielle,
  FeuilleReOfficielle,
} from "./feuilles-officielles";

function lignesPuces(texte: string): string[] {
  const propre = texte.replaceAll("\r\n", "\n").trim();
  if (!propre) return ["-"];
  return propre
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (l.startsWith("-") || l.startsWith("•") ? l : `- ${l}`));
}

/**
 * Feuille fidèle au gabarit officiel STB :
 * tableau 3 colonnes à en-têtes bleus et corps structuré sur filigrane discret configuré.
 */
export function FeuilleStbOfficielle({ stb, celluleId }: { stb: DonneesDocumentSTB; celluleId?: string }) {
  const cfg = obtenirConfigCellule(celluleId);
  return (
    <div className="overflow-hidden rounded-lg border border-slate-700/80 bg-white text-slate-900 shadow-xs">
      <div data-section="projet reperes" className="grid grid-cols-3 text-center text-xs">
        <div className="col-span-3 border-b border-slate-800/80 bg-[#2a6099] px-3 py-1.5 font-medium tracking-wide text-white">
          SPECIFICATION TECHNIQUE DU BESOIN
        </div>

        <div className="col-span-2 flex items-center justify-center border-r border-b border-slate-800/80 bg-[#2a6099] px-3 py-2 text-sm font-bold text-white">
          {stb.nomProjet.trim() || "NOM DU PROJET"}
        </div>
        <div className="flex items-center justify-center border-b border-slate-800/80 bg-[#2a6099] px-2.5 py-2 text-[11px] text-white">
          Date d’émission : {stb.dateEmission || "jj/mm/aaaa"}
        </div>

        <div className="border-r border-b border-slate-800/80 bg-[#2a6099] px-2 py-1 font-medium text-white">Délai</div>
        <div className="border-r border-b border-slate-800/80 bg-[#2a6099] px-2 py-1 font-medium text-white">Priorité</div>
        <div className="border-b border-slate-800/80 bg-[#2a6099] px-2 py-1 font-medium text-white">Budget</div>

        <div className="border-r border-b border-slate-800/80 bg-white px-2 py-1.5 text-slate-800">
          {stb.delai || "—"}
        </div>
        <div className="border-r border-b border-slate-800/80 bg-white px-2 py-1.5 text-slate-800">
          {stb.priorite || "—"}
        </div>
        <div className="border-b border-slate-800/80 bg-white px-2 py-1.5 text-slate-800">
          {stb.budget.trim() || "\u00a0"}
        </div>

        <div className="border-r border-b border-slate-800/80 bg-[#2a6099] px-2 py-1 font-medium text-white">
          Division
        </div>
        <div className="border-r border-b border-slate-800/80 bg-[#2a6099] px-2 py-1 font-medium text-white">
          Spécialité
        </div>
        <div className="border-b border-slate-800/80 bg-[#2a6099] px-2 py-1 font-medium text-white">POC</div>

        <div className="border-r border-b border-slate-800/80 bg-white px-2 py-1.5 text-slate-800">
          {stb.division.trim() || "—"}
        </div>
        <div className="border-r border-b border-slate-800/80 bg-white px-2 py-1.5 text-slate-800">
          {stb.specialite.trim() || "\u00a0"}
        </div>
        <div className="border-b border-slate-800/80 bg-white px-2 py-1.5 text-slate-800">
          {stb.poc.trim() || "—"}
        </div>
      </div>

      <div className="relative min-h-[380px] p-4 sm:p-5 text-xs leading-relaxed text-slate-800">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-4 m-auto aspect-square w-full max-w-[340px] bg-contain bg-center bg-no-repeat opacity-[0.11] select-none"
          style={{ backgroundImage: `url('${cfg.images.stbFiligraneWeb}')` }}
        />

        <div className="relative z-10 flex flex-col gap-4">
          <div data-section="besoin">
            <p className="font-medium italic text-slate-500">CAS USAGE :</p>
            <div className="mt-1 flex flex-col gap-0.5 text-slate-800">
              {lignesPuces(stb.casUsage).map((l, idx) => (
                <p key={idx} className="whitespace-pre-line">
                  {l}
                </p>
              ))}
            </div>
          </div>

          <div>
            <p className="font-medium italic text-slate-500">CONTRAINTES :</p>
            <div className="mt-1 flex flex-col gap-0.5 text-slate-800">
              {lignesPuces(stb.contraintes).map((l, idx) => (
                <p key={idx} className="whitespace-pre-line">
                  {l}
                </p>
              ))}
            </div>
          </div>

          <div data-section="developpement">
            <p className="font-medium italic text-slate-500">DEVELOPPEMENT :</p>
            <div className="mt-1 flex flex-col gap-2 text-slate-800">
              <p className="whitespace-pre-line">
                <span className="font-medium text-slate-600">P1 :</span> {stb.developpementP1.trim() || ""}
              </p>
              <p className="whitespace-pre-line">
                <span className="font-medium text-slate-600">P2 :</span> {stb.developpementP2.trim() || ""}
              </p>
              <p className="whitespace-pre-line">
                <span className="font-medium text-slate-600">P3 :</span> {stb.developpementP3.trim() || ""}
              </p>
            </div>
          </div>

          <div>
            <p className="font-medium italic text-slate-500">DIVERS :</p>
            <div className="mt-1 flex flex-col gap-0.5 text-slate-800">
              {lignesPuces(stb.divers).map((l, idx) => (
                <p key={idx} className="whitespace-pre-line">
                  {l}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Aperçu fidèle au modèle officiel de Cahier des Charges (CDC) :
 * mention d'en-tête, logos, couverture, sommaire, sections 1 à 7 et signataires configurés.
 */
export function FeuilleCdcOfficielle({ cdc, celluleId }: { cdc: DonneesDocumentCDC; celluleId?: string }) {
  const cfg = obtenirConfigCellule(celluleId);
  const modRows = [...cdc.modifications];
  while (modRows.length < 3) modRows.push({ indiceDate: "", descriptif: "", partiesConcernees: "" });
  const sigleRows = [...cdc.sigles];
  while (sigleRows.length < 3) sigleRows.push({ sigle: "", signification: "" });
  const signataires =
    cdc.signataires && cdc.signataires.length > 0 ? cdc.signataires : cfg.signatairesParDefaut;
  const colsClasse =
    signataires.length === 1
      ? "grid-cols-1"
      : signataires.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-3";

  return (
    <div className="flex flex-col gap-5 overflow-hidden rounded-lg border border-slate-300 bg-white p-5 text-xs text-slate-900 shadow-xs">
      {/* Mention en-tête officielle */}
      <div className="border border-[#ff420e] py-1 text-center text-sm font-bold tracking-wider text-[#c9211e]">
        {cfg.identite.mentionDiffusion}
      </div>

      {/* Couverture */}
      <div className="grid grid-cols-2 border border-slate-800">
        <div className="flex items-center justify-center gap-3 border-r border-slate-800 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.images.logoCelluleWeb} alt={cfg.images.logoCelluleAlt} className="size-16 object-contain" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.images.logoEntiteWeb} alt={cfg.images.logoEntiteAlt} className="size-16 object-contain" />
        </div>
        <div className="flex items-center justify-end p-3 text-sm font-bold text-slate-900">{cfg.identite.entite}</div>
      </div>

      <div className="grid grid-cols-2 border border-slate-800">
        <div className="border-r border-slate-800 p-3" />
        <div className="p-3">
          <p className="font-bold">{cfg.identite.groupe}</p>
          <p className="text-[11px] text-slate-700">{cfg.identite.direction}</p>
        </div>
      </div>

      <div data-section="objet" className="border border-slate-800 px-4 py-5 text-center">
        <p className="text-sm font-bold">CAHIER DES CHARGES (CDC)</p>
        <p className="mt-2 text-sm font-bold">{cdc.nomProjet.trim() || "NOM DU PROJET"}</p>
      </div>

      <div className="divide-y divide-slate-800 border border-slate-800">
        <div className="p-2.5">
          <p className="font-semibold">Objet :</p>
          <p className="mt-0.5 whitespace-pre-line">{cdc.objet || "—"}</p>
        </div>
        <div className="p-2.5">
          <p className="font-semibold">Justification du besoin :</p>
          <p className="mt-0.5 whitespace-pre-line">{cdc.justificationBesoin || "—"}</p>
        </div>
        <div className="p-2.5">
          <span className="font-semibold">Année prévue pour la notification du marché : </span>
          <span>{cdc.anneeNotificationMarche || "—"}</span>
        </div>
      </div>

      <table className="w-full border-collapse border border-slate-800 text-[11px]">
        <thead>
          <tr>
            <th colSpan={3} className="border border-slate-800 px-2 py-1 text-left font-bold">
              Modifications successives
            </th>
          </tr>
          <tr>
            <th className="border border-slate-800 px-2 py-1 text-left font-semibold">Indice et date</th>
            <th className="border border-slate-800 px-2 py-1 text-left font-semibold">Descriptif des évolutions</th>
            <th className="border border-slate-800 px-2 py-1 text-left font-semibold">Parties concernées</th>
          </tr>
        </thead>
        <tbody>
          {modRows.map((m, idx) => (
            <tr key={idx}>
              <td className="h-5 border border-slate-800 px-2 py-1">{m.indiceDate || "\u00a0"}</td>
              <td className="border border-slate-800 px-2 py-1">{m.descriptif || "\u00a0"}</td>
              <td className="border border-slate-800 px-2 py-1">{m.partiesConcernees || "\u00a0"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Sommaire */}
      <div className="border-t pt-4">
        <p className="mb-2 text-sm font-bold text-[#006699]">Table des matières</p>
        <ul className="flex flex-col gap-0.5 text-[11px]">
          <li className="font-semibold">1. Objet</li>
          <li className="font-semibold">2. Principaux documents de référence</li>
          <li className="font-semibold">3. Terminologie, sigles et abréviations</li>
          <li className="font-semibold">4. Contexte du besoin</li>
          <li className="font-semibold">5. Correspondants</li>
          <li className="font-semibold">6. Exigences techniques</li>
          {cdc.rubriquesExigences.map((rub, ri) => (
            <li key={ri} className="pl-4 text-slate-700">
              6.{ri + 1}. {rub.titre || `Rubrique ${ri + 1}`}
            </li>
          ))}
          <li className="font-semibold">7. Annexes</li>
          <li className="pl-4 text-slate-700">7.1. Annexe 1 : Schéma générique.</li>
          <li className="pl-4 text-slate-700">7.2. Annexe 2 : Planning prévisionnel</li>
        </ul>
      </div>

      {/* Corps numéroté */}
      <div className="flex flex-col gap-3.5 border-t pt-4">
        <section>
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#006699]">1. Objet</h4>
          <p className="mt-1 whitespace-pre-line">{cdc.objet || "—"}</p>
        </section>

        <section data-section="references">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#006699]">
            2. Principaux documents de référence
          </h4>
          {cdc.documentsReference.length > 0 ? (
            <ul className="mt-1 list-disc pl-5">
              {cdc.documentsReference.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1">—</p>
          )}
        </section>

        <section>
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#006699]">
            3. Terminologie, sigles et abréviations
          </h4>
          <table className="mt-1.5 w-full border-collapse border border-slate-800 text-[11px]">
            <thead>
              <tr>
                <th className="w-1/3 border border-slate-800 px-2 py-1 text-left font-bold">Sigle</th>
                <th className="border border-slate-800 px-2 py-1 text-left font-bold">Signification</th>
              </tr>
            </thead>
            <tbody>
              {sigleRows.map((s, idx) => (
                <tr key={idx}>
                  <td className="h-5 border border-slate-800 px-2 py-1">{s.sigle || "\u00a0"}</td>
                  <td className="border border-slate-800 px-2 py-1">{s.signification || "\u00a0"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section data-section="contexte">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#006699]">4. Contexte du besoin</h4>
          <p className="mt-1 whitespace-pre-line">{cdc.contexteBesoin || "—"}</p>
        </section>

        <section>
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#006699]">5. Correspondants</h4>
          <p className="mt-1 whitespace-pre-line">{cdc.correspondants || "—"}</p>
        </section>

        <section data-section="exigences" className="flex flex-col gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#006699]">6. Exigences techniques</h4>
          <p>Les exigences sont à considérer et définies comme suit :</p>
          <ul className="list-disc space-y-1 pl-5 text-[11px] leading-relaxed">
            <li>
              <span className="font-semibold">Primordial (P)</span> : c’est le noyau dur des exigences qui correspond au
              besoin prioritaire du système à réaliser ; leur satisfaction est obligatoire.
            </li>
            <li>
              <span className="font-semibold">Souhaitable (S)</span> : ce niveau est affecté aux exigences correspondant
              au besoin que le système est destiné à remplir de manière occasionnelle et qu’il serait intéressant de
              réaliser si leur impact, en particulier financier, est acceptable ; leur satisfaction est facultative mais
              fait l’objet d’une évaluation. Les exigences en S pourront faire l’objet d’un avenant si nécessaire.
            </li>
          </ul>
          {cdc.rubriquesExigences.map((rub, ri) => (
            <div key={ri} className="mt-1 flex flex-col gap-1">
              <p className="font-bold">
                6.{ri + 1}. {rub.titre || `Rubrique ${ri + 1}`}
              </p>
              {rub.exigences.map((ex, ei) => (
                <p key={ei} className="pl-4">
                  <span className="font-semibold">
                    {formaterCodeExigenceCdc(rub.titre, ri, ei)} : ({ex.priorite})
                  </span>{" "}
                  {ex.description}
                </p>
              ))}
            </div>
          ))}
        </section>

        <section data-section="annexes" className="flex flex-col gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#006699]">7. Annexes</h4>
          <div>
            <p className="font-bold">7.1. Annexe 1 : Schéma générique.</p>
            {cdc.annexeSchemaDescription && (
              <p className="mt-1 whitespace-pre-line">{cdc.annexeSchemaDescription}</p>
            )}
            {cdc.annexeSchemaImageDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={cdc.annexeSchemaImageDataUrl}
                alt="Annexe 1 : Schéma générique"
                className="mx-auto mt-2 max-h-64 rounded border object-contain"
              />
            )}
            {!cdc.annexeSchemaDescription && !cdc.annexeSchemaImageDataUrl && <p className="mt-1">—</p>}
          </div>
          <div>
            <p className="font-bold">7.2. Annexe 2 : Planning prévisionnel</p>
            <div className="mt-1 flex flex-col gap-1">
              {cdc.annexePlanningPhases.length > 0 ? (
                cdc.annexePlanningPhases.map((ph, idx) => (
                  <p key={idx}>
                    <span className="font-semibold">{ph.titre} : </span>
                    {ph.description}
                  </p>
                ))
              ) : (
                <p>—</p>
              )}
            </div>
          </div>
        </section>

        <section data-section="signataires" className="border-t pt-3">
          <p className="mb-3 font-bold">{CONFIG_ORGANISATION.cdc.mentionApprobation}</p>
          <div className={cn("grid gap-4 text-center text-[11px]", colsClasse)}>
            {signataires.map((sig, idx) => {
              const titreTrim = sig.titre.trim();
              const nomTrim = sig.nom.trim();
              const fonctions = sig.fonction
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean);
              return (
                <div key={idx} className="flex flex-col gap-0.5">
                  <p>{sig.lieuDate || "\u00a0"}</p>
                  {titreTrim && <p className="mt-2">{titreTrim}</p>}
                  {nomTrim && (
                    <p className={cn(!titreTrim && "mt-2", (titreTrim || fonctions.length > 0) && "font-bold")}>
                      {nomTrim}
                    </p>
                  )}
                  {fonctions.map((f, fi) => (
                    <p key={fi}>{f}</p>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <footer className="flex items-center justify-between border-t pt-2 text-[10px] text-slate-500">
        <span>{cfg.identite.piedDePageCellule}</span>
        <span>Document officiel · {cfg.identite.mentionDiffusion}</span>
      </footer>
    </div>
  );
}

/**
 * Fait suivre la saisie à l'aperçu : à chaque modification du rendu, la zone défile
 * (sans faire défiler la page) jusqu'au texte modifié, qui est brièvement surligné.
 */
function useSuiviSaisie(zoneRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone || typeof MutationObserver === "undefined") return;
    let cible: Element | null = null;
    let frame = 0;

    const suivre = () => {
      frame = 0;
      const el = cible;
      cible = null;
      if (!el || !zone.contains(el)) return;
      const defilable = zone.scrollHeight > zone.clientHeight + 1;
      const rz = zone.getBoundingClientRect();
      const re = el.getBoundingClientRect();
      if (defilable && (re.top < rz.top + 8 || re.bottom > rz.bottom - 8)) {
        const centre =
          zone.scrollTop +
          (re.top - rz.top) -
          zone.clientHeight / 2 +
          re.height / 2;
        zone.scrollTo({ top: Math.max(0, centre), behavior: "smooth" });
      }
      el.animate?.(
        [
          { backgroundColor: "rgba(250, 204, 21, 0.45)" },
          { backgroundColor: "rgba(250, 204, 21, 0)" },
        ],
        { duration: 900, easing: "ease-out" },
      );
    };

    const observer = new MutationObserver((mutations) => {
      for (let i = mutations.length - 1; i >= 0; i--) {
        const m = mutations[i];
        if (!m) continue;
        const noeud: Node | undefined =
          m.type === "childList" && m.addedNodes.length > 0 ? m.addedNodes[0] : m.target;
        if (!noeud) continue;
        const el = noeud instanceof Element ? noeud : noeud.parentElement;
        if (el && el !== zone) {
          cible = el;
          break;
        }
      }
      if (cible && !frame) frame = requestAnimationFrame(suivre);
    });
    observer.observe(zone, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [zoneRef]);
}

/**
 * Fait défiler l'aperçu (sans faire défiler la page) jusqu'à la section du document
 * correspondant à la catégorie du formulaire en cours, puis la signale par un bref liseré.
 */
function useDefilementSection(zoneRef: React.RefObject<HTMLDivElement | null>, section: string | undefined) {
  const precedente = useRef<string | undefined>(undefined);
  useEffect(() => {
    // Pas de liseré à l'ouverture : seulement quand on change de catégorie.
    const changement = precedente.current !== undefined && precedente.current !== section;
    precedente.current = section;
    const zone = zoneRef.current;
    if (!zone || !section) return;
    const el = zone.querySelector<HTMLElement>(`[data-section~="${CSS.escape(section)}"]`);
    if (!el) return;
    // Pour une ligne de tableau, on garde l'en-tête du tableau visible au-dessus.
    const entete = el.tagName === "TR" ? el.closest("table")?.querySelector("thead") : null;
    const marge = 12 + (entete ? entete.getBoundingClientRect().height : 0);
    const haut = zone.scrollTop + (el.getBoundingClientRect().top - zone.getBoundingClientRect().top) - marge;
    zone.scrollTo({ top: Math.max(0, haut), behavior: "smooth" });
    if (changement) {
      el.animate?.(
        [
          { outline: "2px solid rgba(42, 96, 153, 0.6)", outlineOffset: "3px" },
          { outline: "2px solid rgba(42, 96, 153, 0)", outlineOffset: "3px" },
        ],
        { duration: 1400, easing: "ease-out" },
      );
    }
  }, [zoneRef, section]);
}

/**
 * Aperçu en direct d'un document générable, synchronisé avec les champs saisis.
 * Permet de télécharger la version PDF ou LibreOffice (.ods pour la STB, .odt sinon).
 */
export function ApercuDocument({
  document: doc,
  urlEnregistreBase,
  className,
  section,
}: {
  document: DocumentModele;
  /** Section à afficher (attribut `data-section` de la feuille) : l'aperçu y défile à chaque changement. */
  section?: string;
  /** Si fourni (projet existant), permet aussi le téléchargement serveur de la version enregistrée. */
  urlEnregistreBase?: string;
  className?: string;
}) {
  const [telechargement, setTelechargement] = useState<"pdf" | "odt" | "ods" | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  useSuiviSaisie(zoneRef);
  useDefilementSection(zoneRef, section);

  const cfg = obtenirConfigCellule(doc.celluleId);
  const estOdsOfficiel = Boolean(doc.stbOfficiel) || Boolean(doc.feOfficiel);
  const estOfficiel =
    estOdsOfficiel ||
    Boolean(doc.cdcOfficiel) ||
    Boolean(doc.contractuel) ||
    Boolean(doc.fdpOfficiel) ||
    Boolean(doc.peOfficiel) ||
    Boolean(doc.reOfficiel) ||
    Boolean(doc.ccapOfficiel);
  const formatLibreOffice = estOdsOfficiel ? "ods" : "odt";

  const telecharger = async (format: "pdf" | "odt" | "ods") => {
    setErreur(null);
    setTelechargement(format);
    try {
      const res = await fetch("/api/documents/apercu-export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, document: doc }),
      });
      if (!res.ok) {
        setErreur("Impossible de générer le document.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = window.document.createElement("a");
      a.href = url;
      const slug = doc.reference.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
      a.download = `${slug}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setErreur("Erreur réseau pendant la génération du document.");
    } finally {
      setTelechargement(null);
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-muted/25 p-4 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <FileText className="size-4 text-primary" aria-hidden /> Aperçu en direct du document
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={telechargement !== null}
            onClick={() => telecharger("pdf")}
          >
            <Download className="size-3.5" aria-hidden />
            {telechargement === "pdf" ? "Génération…" : "PDF"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={telechargement !== null}
            onClick={() => telecharger(formatLibreOffice)}
          >
            <Download className="size-3.5" aria-hidden />
            {telechargement === formatLibreOffice
              ? "Génération…"
              : estOdsOfficiel
                ? "LibreOffice (.ods)"
                : "LibreOffice (.odt)"}
          </Button>
          {urlEnregistreBase && !estOfficiel && (
            <a
              href={`${urlEnregistreBase}?format=pdf`}
              className="text-xs text-primary hover:underline"
              title="Télécharger la dernière version enregistrée côté serveur"
            >
              Dernier PDF enregistré
            </a>
          )}
        </div>
      </div>

      {erreur && <p className="text-xs text-rose-700">{erreur}</p>}

      <div ref={zoneRef} className="min-h-0 xl:overflow-y-auto xl:overscroll-contain">
      {doc.stbOfficiel ? (
        <FeuilleStbOfficielle stb={doc.stbOfficiel} celluleId={doc.celluleId} />
      ) : doc.cdcOfficiel ? (
        <FeuilleCdcOfficielle cdc={doc.cdcOfficiel} celluleId={doc.celluleId} />
      ) : doc.contractuel ? (
        <FeuilleContractuelleOfficielle doc={doc.contractuel} celluleId={doc.celluleId} />
      ) : doc.fdpOfficiel ? (
        <FeuilleFdpOfficielle fdp={doc.fdpOfficiel} />
      ) : doc.ccapOfficiel ? (
        <FeuilleCcapOfficielle ccap={doc.ccapOfficiel} />
      ) : doc.reOfficiel ? (
        <FeuilleReOfficielle re={doc.reOfficiel} celluleId={doc.celluleId} />
      ) : doc.peOfficiel ? (
        <FeuillePeOfficielle pe={doc.peOfficiel} celluleId={doc.celluleId} />
      ) : doc.feOfficiel ? (
        <FeuilleFeOfficielle fe={doc.feOfficiel} celluleId={doc.celluleId} />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-white text-slate-900 shadow-xs">
          <div className="bg-[#2a5482] px-5 py-4 text-white">
            <p className="text-[11px] font-medium text-blue-100/90">
              {cfg.identite.nomApplication} · {doc.reference}
            </p>
            <h3 className="mt-1 text-base font-semibold leading-snug">{doc.titre}</h3>
            <p className="text-xs text-blue-100">{doc.sousTitre}</p>
          </div>

          <div className="flex flex-col gap-4 p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-[11px] text-slate-600">
              <span>{doc.badgeStatut ? `Statut : ${doc.badgeStatut}` : ""}</span>
              <span>Généré le {doc.dateGeneration}</span>
            </div>

            {doc.avertissement && (
              <div
                className={cn(
                  "rounded-md border px-3 py-2",
                  doc.avertissement.variante === "danger"
                    ? "border-rose-200 bg-rose-50 text-rose-900"
                    : doc.avertissement.variante === "succes"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-800",
                )}
              >
                <p className="font-semibold">{doc.avertissement.titre}</p>
                <p className="mt-0.5 text-[11px]">{doc.avertissement.texte}</p>
              </div>
            )}

            {doc.metadonnees.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border bg-slate-50/70 p-3">
                {doc.metadonnees.map((m) => (
                  <div key={m.label}>
                    <dt className="text-[11px] font-medium text-slate-500">{m.label}</dt>
                    <dd className="text-slate-900">{m.valeur}</dd>
                  </div>
                ))}
              </dl>
            )}

            {doc.sections.map((sec) => (
              <section key={sec.titre} className="flex flex-col gap-1.5">
                <h4 className="rounded-sm border-l-3 border-[#2a5482] bg-slate-100/80 px-2.5 py-1 font-semibold text-[#2a5482]">
                  {sec.titre}
                </h4>
                {sec.paragraphes?.map((p, idx) => (
                  <p key={idx} className="whitespace-pre-line leading-relaxed text-slate-800">
                    {p}
                  </p>
                ))}
                {sec.champs?.map((c) => (
                  <div key={c.label} className="pl-1">
                    <span className="font-semibold text-slate-700">{c.label} : </span>
                    <span className="whitespace-pre-line text-slate-800">{c.valeur}</span>
                  </div>
                ))}
                {sec.tableau && sec.tableau.entetes.length > 0 && (
                  <div className="overflow-x-auto rounded border">
                    <table className="w-full border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#34567d] text-white">
                          {sec.tableau.entetes.map((h) => (
                            <th key={h} className="px-2 py-1.5 text-left font-medium">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sec.tableau.lignes.map((row, ri) => (
                          <tr key={ri} className={ri % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                            {row.map((cell, ci) => (
                              <td key={ci} className="border-t px-2 py-1.5 align-top">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}

            <footer className="border-t pt-2 text-[10px] text-slate-500">{doc.piedDePage}</footer>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
