"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Download, Upload } from "lucide-react";
import { actionDepImporterJson } from "@/app/(app)/macro/departement-actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ONGLETS = [
  { href: "/macro", libelle: "Tableau de bord" },
  { href: "/macro/portefeuille", libelle: "Programmes & Projets" },
  { href: "/macro/kanban", libelle: "Kanban" },
  { href: "/macro/roadmap", libelle: "Timeline" },
  { href: "/macro/temps-budget", libelle: "Temps & Budget" },
  { href: "/macro/decisions", libelle: "Arbitrages" },
] as const;

export function BarreDepartement({ peutEditer }: { peutEditer: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [enCours, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; texte: string } | null>(null);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const texte = String(reader.result ?? "");
      startTransition(async () => {
        const res = await actionDepImporterJson(texte);
        if (res.statut === "succes") {
          setMessage({ type: "ok", texte: res.message ?? "Import réussi." });
          router.refresh();
        } else if (res.statut === "erreur") {
          setMessage({ type: "err", texte: res.message ?? "Import impossible." });
        }
      });
    };
    reader.readAsText(file, "utf-8");
  };

  return (
    <div className="mb-6 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <nav aria-label="Vues du chef de département" className="flex flex-wrap gap-1.5">
          {ONGLETS.map((o) => {
            const actif = pathname === o.href || (o.href !== "/macro" && pathname.startsWith(`${o.href}/`));
            return (
              <Link
                key={o.href}
                href={o.href}
                aria-current={actif ? "page" : undefined}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
                  actif
                    ? "border-primary bg-primary font-medium text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
                )}
              >
                {o.libelle}
              </Link>
            );
          })}
        </nav>
        {peutEditer && (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href="/api/departement/export" download>
                <Download className="size-3.5" aria-hidden /> Exporter JSON
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={enCours}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="size-3.5" aria-hidden /> {enCours ? "Import…" : "Importer JSON"}
            </Button>
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={onFile} />
          </div>
        )}
      </div>
      {message && (
        <p
          role={message.type === "err" ? "alert" : "status"}
          className={cn(
            "rounded-md border px-3 py-2 text-sm",
            message.type === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900",
          )}
        >
          {message.texte}
        </p>
      )}
    </div>
  );
}
