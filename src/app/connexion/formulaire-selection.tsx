"use client";

import { useActionState } from "react";
import { LIBELLE_ROLE, ROLES } from "@/domain";
import type { CompteSelectionnable } from "@/server/auth/auth-provider";
import { seConnecter, type EtatConnexion } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const etatInitial: EtatConnexion = { erreur: null };

export function FormulaireSelection({ comptes }: { comptes: CompteSelectionnable[] }) {
  const [etat, action, enCours] = useActionState(seConnecter, etatInitial);

  return (
    <form action={action} className="flex flex-col gap-5">
      {[...ROLES, null].map((role) => {
        const duRole = comptes.filter((c) => c.role === role);
        if (duRole.length === 0) return null;
        return (
          <fieldset key={role ?? "aucun"}>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {role ? LIBELLE_ROLE[role] : "Salariés sans accès GIX dans l'annuaire"}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {duRole.map((c) => (
                <label
                  key={c.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-sm transition-colors hover:bg-accent",
                    "has-[:checked]:border-primary has-[:checked]:bg-accent has-[:checked]:ring-1 has-[:checked]:ring-primary",
                    "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  )}
                >
                  <input type="radio" name="idExterne" value={c.id} className="accent-primary" required />
                  <span className="font-medium">{c.libelle}</span>
                  {c.premiereConnexion && c.role && (
                    <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">Première connexion</span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}

      {etat.erreur && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {etat.erreur}
        </p>
      )}

      <Button type="submit" size="lg" disabled={enCours}>
        {enCours ? "Connexion…" : "Se connecter"}
      </Button>
    </form>
  );
}
