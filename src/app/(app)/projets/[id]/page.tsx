import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { LIBELLE_PHASE, phaseSuivante } from "@/domain";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirProjet } from "@/server/services/projets";
import { PageHeader } from "@/components/page-header";
import { EnPreparation } from "@/components/en-preparation";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { PhaseStepper } from "@/components/projet/phase-stepper";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Projet" };

export default async function PageProjet({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("projet.lire");
  const { id } = await params;

  let projet;
  try {
    projet = await obtenirProjet(session, id);
  } catch (e) {
    if (e instanceof AccesRefuseError) redirect("/acces-refuse");
    throw e;
  }
  const suivante = phaseSuivante(projet.phase);

  return (
    <>
      <PageHeader titre={projet.nom} description={`${projet.code} · ${projet.description}`} />
      <Card className="mb-6">
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PhaseStepper phase={projet.phase} />
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              Météo <MeteoBadge meteo={projet.derniereMeteo} />
            </span>
          </div>
          <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
            <ArrowRight className="size-4 text-primary" aria-hidden />
            <span>
              <strong>Prochaine étape :</strong>{" "}
              {suivante
                ? `demander le passage en ${LIBELLE_PHASE[suivante]} (gate validé par le directeur de programme).`
                : "demander l'archivage du projet (bilan de clôture validé)."}
            </span>
          </p>
        </CardContent>
      </Card>
      <EnPreparation
        etape={4}
        contenu={[
          "Planning Gantt et jalons",
          "Affectation des ressources",
          "Budget prévu / consommé",
          "Registre des risques et des actions",
          "Validation des livrables et météo hebdomadaire",
        ]}
      />
    </>
  );
}
