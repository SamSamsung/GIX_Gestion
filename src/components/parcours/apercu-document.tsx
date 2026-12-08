"use client";

import { useState } from "react";
import { Download, FileText } from "lucide-react";
import type { DocumentModele, DonneesDocumentSTB } from "@/lib/documents/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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
 * Feuille fidèle au gabarit officiel STB_MODELE_BOULANGIX.ods :
 * tableau 3 colonnes à en-têtes bleus et corps structuré sur filigrane discret.
 */
export function FeuilleStbOfficielle({ stb }: { stb: DonneesDocumentSTB }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-700/80 bg-white text-slate-900 shadow-xs">
      <div className="grid grid-cols-3 text-center text-xs">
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
          style={{ backgroundImage: "url('/images/boulangix-watermark.png')" }}
        />

        <div className="relative z-10 flex flex-col gap-4">
          <div>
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

          <div>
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
 * Aperçu en direct d'un document générable, synchronisé avec les champs saisis.
 * Permet de télécharger la version PDF ou LibreOffice (.ods pour la STB, .odt sinon).
 */
export function ApercuDocument({
  document: doc,
  urlEnregistreBase,
  className,
}: {
  document: DocumentModele;
  /** Si fourni (projet existant), permet aussi le téléchargement serveur de la version enregistrée. */
  urlEnregistreBase?: string;
  className?: string;
}) {
  const [telechargement, setTelechargement] = useState<"pdf" | "odt" | "ods" | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const estStbOfficiel = Boolean(doc.stbOfficiel);
  const formatLibreOffice = estStbOfficiel ? "ods" : "odt";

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
    <div className={cn("flex flex-col gap-3 rounded-xl border bg-muted/25 p-4", className)}>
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
              : estStbOfficiel
                ? "LibreOffice (.ods)"
                : "LibreOffice (.odt)"}
          </Button>
          {urlEnregistreBase && !estStbOfficiel && (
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

      {doc.stbOfficiel ? (
        <FeuilleStbOfficielle stb={doc.stbOfficiel} />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-white text-slate-900 shadow-xs">
          <div className="bg-[#2a5482] px-5 py-4 text-white">
            <p className="text-[11px] font-medium text-blue-100/90">
              GIX Gestion · {doc.reference}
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
  );
}
