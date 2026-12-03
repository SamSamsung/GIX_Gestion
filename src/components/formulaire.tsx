"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { soumettreSans } from "@/lib/soumission";
import { ETAT_INITIAL, type EtatAction } from "@/lib/etat-action";
import { Button } from "@/components/ui/button";
import { RetourAction } from "@/components/retour-action";
import { cn } from "@/lib/utils";

type ActionFormulaire = (etat: EtatAction, f: FormData) => Promise<EtatAction>;

/**
 * Formulaire générique branché sur une Server Action :
 * état d'envoi, message de succès / d'erreur expliqué, réinitialisation optionnelle.
 */
export function Formulaire({
  action,
  children,
  libelle,
  libelleEnCours = "Enregistrement…",
  variante = "default",
  taille = "default",
  className,
  reinitialiser = false,
  champsCaches,
  pied,
}: {
  action: ActionFormulaire;
  children?: ReactNode;
  libelle: ReactNode;
  libelleEnCours?: string;
  variante?: "default" | "outline" | "destructive" | "secondary" | "ghost";
  taille?: "default" | "sm";
  className?: string;
  reinitialiser?: boolean;
  champsCaches?: Record<string, string>;
  pied?: ReactNode;
}) {
  const [etat, executer, enCours] = useActionState(action, ETAT_INITIAL);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (reinitialiser && etat.statut === "succes") ref.current?.reset();
  }, [etat, reinitialiser]);

  return (
    <form ref={ref} onSubmit={soumettreSans(executer)} className={cn("flex flex-col gap-4", className)}>
      {champsCaches && Object.entries(champsCaches).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <RetourAction etat={etat} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant={variante} size={taille} disabled={enCours}>
          {enCours ? libelleEnCours : libelle}
        </Button>
        {pied}
      </div>
    </form>
  );
}

/** Bouton d'action unitaire (valider, retirer…) avec retour d'erreur compact. */
export function BoutonAction({
  action,
  champs,
  libelle,
  variante = "outline",
  confirmation,
}: {
  action: ActionFormulaire;
  champs: Record<string, string>;
  libelle: ReactNode;
  variante?: "default" | "outline" | "destructive" | "ghost";
  confirmation?: string;
}) {
  const [etat, executer, enCours] = useActionState(action, ETAT_INITIAL);
  return (
    <form
      action={executer}
      onSubmit={(e) => {
        if (confirmation && !window.confirm(confirmation)) e.preventDefault();
      }}
      className="inline-flex flex-col items-end gap-1"
    >
      {Object.entries(champs).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="submit" size="sm" variant={variante} disabled={enCours}>
        {libelle}
      </Button>
      {etat.statut === "erreur" && (
        <span role="alert" className="max-w-64 text-right text-xs text-red-700">
          {etat.message}
        </span>
      )}
    </form>
  );
}

/** Ligne de formulaire : libellé + champ + aide. */
export function Champ({
  id,
  libelle,
  aide,
  optionnel,
  children,
  className,
}: {
  id: string;
  libelle: string;
  aide?: ReactNode;
  optionnel?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {libelle}
        {optionnel && <span className="font-normal text-muted-foreground"> (facultatif)</span>}
      </label>
      {children}
      {aide && <p className="text-xs text-muted-foreground">{aide}</p>}
    </div>
  );
}
