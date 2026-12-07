import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Accès refusé" };

export default function AccesRefuse() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="max-w-md text-center">
        <ShieldAlert className="mx-auto size-10 text-muted-foreground" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold">Accès refusé</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Votre rôle ne permet pas d&apos;ouvrir cet écran, ou l&apos;élément demandé est hors de votre
          périmètre. Si vous pensez que c&apos;est une erreur, contactez votre chef de cellule ou le chef de département.
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Revenir à mon accueil</Link>
        </Button>
      </div>
    </main>
  );
}
