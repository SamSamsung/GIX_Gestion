import Link from "next/link";
import { Bell, LogOut } from "lucide-react";
import { LIBELLE_ROLE, type Utilisateur } from "@/domain";
import { seDeconnecter } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { initiales } from "@/lib/utils";

export function MenuUtilisateur({ utilisateur, nonLues }: { utilisateur: Utilisateur; nonLues: number }) {
  return (
    <div className="flex items-center gap-3">
      <Button asChild variant="ghost" size="icon" className="relative">
        <Link href="/notifications" aria-label={nonLues ? `Notifications : ${nonLues} non lue${nonLues > 1 ? "s" : ""}` : "Notifications"}>
          <Bell />
          {nonLues > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground" aria-hidden>
              {nonLues > 9 ? "9+" : nonLues}
            </span>
          )}
        </Link>
      </Button>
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
