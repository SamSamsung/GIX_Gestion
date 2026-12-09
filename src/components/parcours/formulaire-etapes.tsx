"use client";

import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface EtapeFormulaire {
  /** Identifiant stable de l'étape. */
  id: string;
  /** Libellé court affiché dans la barre d'étapes. */
  titre: string;
  /** Phrase d'accompagnement facultative affichée sous le titre de l'étape. */
  description?: string;
  /** Contenu (champs) de l'étape. Seule l'étape active est rendue. */
  contenu: ReactNode;
  /** Pastille « complétée » dans la barre d'étapes. */
  complete?: boolean;
}

function estChampEditable(cible: EventTarget | null): boolean {
  if (!(cible instanceof HTMLElement)) return false;
  const tag = cible.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || cible.isContentEditable;
}

/**
 * Formulaire découpé en catégories : une seule catégorie est affichée à la fois,
 * on passe à la suivante avec les flèches (boutons, ou touches ← → hors saisie).
 * Le cadre tient sur la hauteur de l'écran (aperçu collant à côté) : plus de long défilement.
 */
export function FormulaireEtapes({
  titre,
  badge,
  sousTitre,
  entete,
  etapes,
  actions,
  actionFinale,
  etape: etapeControlee,
  onEtapeChange,
  onEtapeActive,
  onSubmit,
  className,
}: {
  titre: ReactNode;
  badge?: ReactNode;
  sousTitre?: ReactNode;
  /** Bloc toujours visible sous la barre d'étapes (statut, import…). */
  entete?: ReactNode;
  etapes: EtapeFormulaire[];
  /** Actions disponibles à toutes les étapes (ex. « Enregistrer »). */
  actions?: ReactNode;
  /** Action remplaçant « Suivant » sur la dernière étape (ex. « Envoyer »). */
  actionFinale?: ReactNode;
  etape?: number;
  onEtapeChange?: (index: number) => void;
  /** Appelé avec l'identifiant de l'étape affichée (ex. pour synchroniser l'aperçu). */
  onEtapeActive?: (id: string) => void;
  /** Si fourni, le cadre est un <form>. */
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  className?: string;
}) {
  const [etapeInterne, setEtapeInterne] = useState(0);
  const total = etapes.length;
  const brut = etapeControlee ?? etapeInterne;
  const index = Math.min(Math.max(0, brut), Math.max(0, total - 1));
  const courante = etapes[index];
  const corpsRef = useRef<HTMLDivElement | null>(null);
  const barreRef = useRef<HTMLOListElement | null>(null);

  const aller = (i: number) => {
    const cible = Math.min(Math.max(0, i), total - 1);
    if (cible === index) return;
    if (etapeControlee === undefined) setEtapeInterne(cible);
    onEtapeChange?.(cible);
  };

  const idCourant = courante?.id;
  const onEtapeActiveRef = useRef(onEtapeActive);
  useEffect(() => {
    onEtapeActiveRef.current = onEtapeActive;
  });
  useEffect(() => {
    if (idCourant) onEtapeActiveRef.current?.(idCourant);
  }, [idCourant]);

  useEffect(() => {
    corpsRef.current?.scrollTo({ top: 0 });
    const pastille = barreRef.current?.querySelector<HTMLElement>(`[data-etape="${index}"]`);
    pastille?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index]);

  const gererClavier = (e: KeyboardEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;
    const editable = estChampEditable(e.target);
    // Flèches : hors saisie, ou avec Alt depuis un champ.
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && (!editable || e.altKey)) {
      e.preventDefault();
      aller(index + (e.key === "ArrowRight" ? 1 : -1));
      return;
    }
    // Entrée dans un champ simple : passe à la catégorie suivante plutôt que d'envoyer.
    if (
      e.key === "Enter" &&
      !e.altKey &&
      !e.shiftKey &&
      e.target instanceof HTMLInputElement &&
      !["checkbox", "radio", "file", "submit", "button"].includes(e.target.type) &&
      index < total - 1
    ) {
      e.preventDefault();
      aller(index + 1);
    }
  };

  const derniere = index === total - 1;

  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    // L'envoi réservé à la dernière étape ne peut pas partir d'une étape intermédiaire.
    if (actionFinale && !derniere) {
      e.preventDefault();
      aller(index + 1);
      return;
    }
    onSubmit?.(e);
  };
  const pourcentage = total > 1 ? Math.round((index / (total - 1)) * 100) : 100;

  const interieur = (
    <>
      {/* En-tête : titre + barre des catégories */}
      <div className="flex flex-col gap-3 border-b px-5 pt-4 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold leading-tight">{titre}</h3>
          {badge}
        </div>
        {sousTitre && <p className="-mt-1.5 text-xs text-muted-foreground">{sousTitre}</p>}

        <nav aria-label="Catégories du formulaire">
          <ol ref={barreRef} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
            {etapes.map((et, i) => {
              const actif = i === index;
              return (
                <li key={et.id} className="shrink-0">
                  <button
                    type="button"
                    data-etape={i}
                    aria-current={actif ? "step" : undefined}
                    onClick={() => aller(i)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      actif
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-4 items-center justify-center rounded-full text-[10px] font-semibold",
                        actif
                          ? "bg-primary-foreground/20"
                          : et.complete
                            ? "bg-emerald-600 text-white"
                            : "bg-muted text-foreground/70",
                      )}
                    >
                      {et.complete && !actif ? <Check className="size-2.5" aria-hidden /> : i + 1}
                    </span>
                    {et.titre}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="h-0.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full bg-primary transition-all" style={{ width: `${pourcentage}%` }} />
        </div>

        {entete}
      </div>

      {/* Corps : uniquement la catégorie active */}
      <div ref={corpsRef} className="flex min-h-48 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        {courante && (
          <>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Étape {index + 1} sur {total}
              </p>
              <h4 className="text-base font-semibold">{courante.titre}</h4>
              {courante.description && <p className="text-xs text-muted-foreground">{courante.description}</p>}
            </div>
            <div key={courante.id} className="flex flex-col gap-4">
              {courante.contenu}
            </div>
          </>
        )}
      </div>

      {/* Pied : navigation par flèches + actions */}
      <div className="@container flex items-center justify-between gap-2 border-t bg-muted/20 px-5 py-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={index === 0}
          onClick={() => aller(index - 1)}
          aria-label="Catégorie précédente"
        >
          <ArrowLeft className="size-4" aria-hidden /> <span className="hidden @md:inline">Précédent</span>
        </Button>

        <div className="flex min-w-0 flex-wrap items-center justify-center gap-2">{actions}</div>

        {/* Clés distinctes : React ne doit pas réutiliser le bouton « Suivant » comme bouton d'envoi,
            sinon le clic qui mène à la dernière étape soumettrait aussitôt le formulaire. */}
        {derniere && actionFinale ? (
          <Fragment key="action-finale">{actionFinale}</Fragment>
        ) : (
          <Button
            key="suivant"
            type="button"
            size="sm"
            variant={derniere ? "outline" : "default"}
            disabled={derniere}
            onClick={() => aller(index + 1)}
            aria-label="Catégorie suivante"
          >
            <span className="hidden @md:inline">Suivant</span> <ArrowRight className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </>
  );

  const classesCadre = "flex min-h-0 flex-1 flex-col";

  return (
    <Card
      className={cn(
        "gap-0 overflow-hidden py-0 lg:max-h-[calc(100dvh-6rem)] xl:sticky xl:top-20 xl:self-start",
        className,
      )}
    >
      {onSubmit ? (
        <form onSubmit={soumettre} onKeyDown={gererClavier} className={classesCadre} noValidate>
          {interieur}
        </form>
      ) : (
        <div onKeyDown={gererClavier} className={classesCadre}>
          {interieur}
        </div>
      )}
    </Card>
  );
}
