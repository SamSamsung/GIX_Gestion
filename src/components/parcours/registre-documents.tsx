import Link from "next/link";
import { ArrowUpRight, Check, Circle, CircleDashed, Download, Minus } from "lucide-react";
import type { EntreeRegistre, StatutEntreeRegistre } from "@/lib/documents/registre";
import type { RegistreProjet } from "@/server/services/registre-documents";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LIBELLE_STATUT: Record<StatutEntreeRegistre, string> = {
  A_FAIRE: "À venir",
  EN_COURS: "En cours",
  TERMINE: "Terminé",
  NON_REQUIS: "Non requis",
};

const VARIANTE_STATUT = {
  A_FAIRE: "outline",
  EN_COURS: "warning",
  TERMINE: "success",
  NON_REQUIS: "outline",
} as const;

const LIBELLE_FORMAT = { pdf: "PDF", odt: ".odt", ods: ".ods" } as const;

function Pastille({ statut, numero }: { statut: StatutEntreeRegistre; numero: number }) {
  return (
    <span
      className={cn(
        "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
        statut === "TERMINE" && "border-emerald-600 bg-emerald-600 text-white",
        statut === "EN_COURS" && "border-amber-500 bg-amber-50 text-amber-800",
        statut === "A_FAIRE" && "border-border bg-card text-muted-foreground",
        statut === "NON_REQUIS" && "border-dashed border-border bg-muted text-muted-foreground",
      )}
    >
      {statut === "TERMINE" ? (
        <Check className="size-3.5" aria-hidden />
      ) : statut === "NON_REQUIS" ? (
        <Minus className="size-3.5" aria-hidden />
      ) : (
        numero
      )}
    </span>
  );
}

function lienOnglet(registre: RegistreProjet, e: EntreeRegistre): string | null {
  if (e.onglet === "/marche" && !registre.ongletMarcheVisible) return null;
  return `/projets/${registre.projetId}${e.onglet}`;
}

const urlDocument = (projetId: string, e: EntreeRegistre, format: string) =>
  `/api/projets/${projetId}/documents/${e.cle}?format=${format}`;

/** Frise verticale des documents officiels d'un projet, dans l'ordre chronologique du parcours. */
export function RegistreDocuments({ registre }: { registre: RegistreProjet }) {
  return (
    <ol className="relative flex flex-col">
      {registre.entrees.map((e, i) => {
        const nouvelleBranche = i === 0 || registre.entrees[i - 1]!.branche !== e.branche;
        const lien = lienOnglet(registre, e);
        const derniere = i === registre.entrees.length - 1;
        return (
          <li key={e.cle} className="flex flex-col">
            {nouvelleBranche && (
              <p
                className={cn(
                  "pl-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
                  i > 0 && "mt-3",
                )}
              >
                {e.branche}
              </p>
            )}
            <div className="relative flex gap-3 py-2">
              {!derniere && <span className="absolute top-9 bottom-[-0.5rem] left-[13px] w-px bg-border" aria-hidden />}
              <Pastille statut={e.statut} numero={i + 1} />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={cn(
                        "text-sm font-medium",
                        e.statut === "NON_REQUIS" && "text-muted-foreground line-through",
                      )}
                    >
                      <span className="font-semibold">{e.sigle}</span> — {e.titre}
                    </p>
                    <Badge variant={VARIANTE_STATUT[e.statut]}>{LIBELLE_STATUT[e.statut]}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{e.detail}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {e.formats.map((f) => (
                    <Button key={f} asChild size="sm" variant="outline" className="h-7 px-2 text-xs">
                      <a href={urlDocument(registre.projetId, e, f)}>
                        <Download className="size-3" aria-hidden /> {LIBELLE_FORMAT[f]}
                      </a>
                    </Button>
                  ))}
                  {lien && (
                    <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                      <Link href={lien}>
                        Ouvrir <ArrowUpRight className="size-3" aria-hidden />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Ligne compacte : un jalon par document, cliquable pour télécharger le PDF quand il existe. */
export function RegistreCompact({ registre }: { registre: RegistreProjet }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {registre.entrees.map((e, i) => {
        const Icone = e.statut === "TERMINE" ? Check : e.statut === "EN_COURS" ? Circle : CircleDashed;
        const contenu = (
          <>
            <Icone className="size-3" aria-hidden />
            {e.sigle}
          </>
        );
        const classes = cn(
          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
          e.statut === "TERMINE" && "border-emerald-200 bg-emerald-50 text-emerald-800",
          e.statut === "EN_COURS" && "border-amber-200 bg-amber-50 text-amber-800",
          e.statut === "A_FAIRE" && "border-border bg-card text-muted-foreground",
          e.statut === "NON_REQUIS" && "border-dashed border-border bg-muted/50 text-muted-foreground line-through",
        );
        const titre = `${i + 1}. ${e.titre} — ${LIBELLE_STATUT[e.statut]} · ${e.detail}`;
        return (
          <span key={e.cle} className="inline-flex items-center gap-1">
            {i > 0 && <span className="h-px w-2 bg-border" aria-hidden />}
            {e.formats.includes("pdf") ? (
              <a
                href={urlDocument(registre.projetId, e, "pdf")}
                title={`${titre} (télécharger le PDF)`}
                className={cn(classes, "hover:underline")}
              >
                {contenu}
              </a>
            ) : (
              <span title={titre} className={classes}>
                {contenu}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
