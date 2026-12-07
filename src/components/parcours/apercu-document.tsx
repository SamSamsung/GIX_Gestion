"use client";

import { useState } from "react";
import { Download, FileText } from "lucide-react";
import type { DocumentModele } from "@/lib/documents/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Aperçu en direct style A4 d'un document générable, synchronisé avec les champs saisis.
 * Permet de télécharger à tout moment la version PDF ou LibreOffice Writer (.odt).
 */
export function ApercuDocument({
  document: doc,
  urlEnregistreBase,
  className,
}: {
  document: DocumentModele;
  /** Si fourni (projet existant), permet en plus le téléchargement serveur direct via GET. */
  urlEnregistreBase?: string;
  className?: string;
}) {
  const [telechargement, setTelechargement] = useState<"pdf" | "odt" | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const telecharger = async (format: "pdf" | "odt") => {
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
    <div className={cn("flex flex-col gap-3 rounded-xl border bg-muted/30 p-3.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <FileText className="size-4 text-primary" aria-hidden /> Aperçu document en direct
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
            onClick={() => telecharger("odt")}
          >
            <Download className="size-3.5" aria-hidden />
            {telechargement === "odt" ? "Génération…" : "LibreOffice (.odt)"}
          </Button>
          {urlEnregistreBase && (
            <a
              href={`${urlEnregistreBase}?format=pdf`}
              className="text-xs text-primary hover:underline"
              title="Télécharger la dernière version enregistrée côté serveur"
            >
              Version enregistrée
            </a>
          )}
        </div>
      </div>

      {erreur && <p className="text-xs text-red-700">{erreur}</p>}

      {/* Feuille A4 simulée */}
      <div className="overflow-hidden rounded-lg border bg-white text-slate-900 shadow-sm">
        <div className="bg-[#1e3a5f] px-5 py-4 text-white">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-200">
            GIX GESTION · {doc.reference}
          </p>
          <h3 className="mt-1 text-base font-bold leading-snug">{doc.titre}</h3>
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
                  ? "border-red-300 bg-red-50 text-red-900"
                  : doc.avertissement.variante === "succes"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-blue-300 bg-blue-50 text-blue-900",
              )}
            >
              <p className="font-semibold">{doc.avertissement.titre}</p>
              <p className="mt-0.5 text-[11px]">{doc.avertissement.texte}</p>
            </div>
          )}

          {doc.metadonnees.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border bg-slate-50 p-3">
              {doc.metadonnees.map((m) => (
                <div key={m.label}>
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{m.label}</dt>
                  <dd className="text-slate-900">{m.valeur}</dd>
                </div>
              ))}
            </dl>
          )}

          {doc.sections.map((sec) => (
            <section key={sec.titre} className="flex flex-col gap-1.5">
              <h4 className="rounded-sm border-l-4 border-[#1e3a5f] bg-slate-100 px-2.5 py-1 font-bold text-[#1e3a5f]">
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
                      <tr className="bg-[#2c436b] text-white">
                        {sec.tableau.entetes.map((h) => (
                          <th key={h} className="px-2 py-1.5 text-left font-semibold">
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
    </div>
  );
}
