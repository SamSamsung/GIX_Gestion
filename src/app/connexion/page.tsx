import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ACCUEIL_PAR_ROLE } from "@/config/navigation";
import { getSession } from "@/server/access/session";
import { getAuthProvider } from "@/server/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/layout/logo";
import { FormulaireSelection } from "./formulaire-selection";

export const metadata: Metadata = { title: "Connexion" };

export default async function PageConnexion() {
  const session = await getSession();
  if (session) redirect(ACCUEIL_PAR_ROLE[session.utilisateur.role]);

  const methode = await getAuthProvider().getMethodeConnexion();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-2xl">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Connexion</CardTitle>
            <CardDescription>
              {methode.type === "selection"
                ? "Démonstration : choisissez une personne de l'annuaire fictif de l'entreprise, comme si elle venait de s'identifier. Son compte GIX est créé automatiquement à sa première connexion ; son rôle vient de ses groupes dans l'annuaire."
                : "Connectez-vous avec votre compte d'entreprise."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {methode.type === "selection" ? (
              <FormulaireSelection comptes={methode.comptes} />
            ) : (
              <Button asChild size="lg" className="w-full">
                <a href={methode.url}>{methode.libelle}</a>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
