import { LogOut } from "lucide-react";
import { LIBELLE_ROLE, type Utilisateur } from "@/domain";
import { seDeconnecter } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { initiales } from "@/lib/utils";

export function MenuUtilisateur({ utilisateur }: { utilisateur: Utilisateur }) {
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium leading-tight">
          {utilisateur.prenom} {utilisateur.nom}
        </p>
        <p className="text-xs text-muted-foreground">{LIBELLE_ROLE[utilisateur.role]}</p>
      </div>
      <span
        className="flex size-9 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
        aria-hidden
      >
        {initiales(utilisateur.prenom, utilisateur.nom)}
      </span>
      <form action={seDeconnecter}>
        <Button type="submit" variant="ghost" size="icon" aria-label="Se déconnecter" title="Se déconnecter">
          <LogOut />
        </Button>
      </form>
    </div>
  );
}
