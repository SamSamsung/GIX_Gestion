import { redirect } from "next/navigation";
import { ArrowRight, Archive, Download, Eye, Lock, Pause } from "lucide-react";
import Link from "next/link";
import { LIBELLE_ETAT_METEO, Role } from "@/domain";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirEnTeteProjet, type EnTeteProjet } from "@/server/services/projet/synthese";
import { FriseParallele } from "@/components/parcours/frise-parallele";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { OngletsProjet } from "@/components/projet/onglets-projet";
import { PhaseStepper } from "@/components/projet/phase-stepper";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export default async function LayoutProjet({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const session = await exigerPermission("projet.lire");
  const { id } = await params;
  let e: EnTeteProjet;
  try {
    e = await obtenirEnTeteProjet(session, id);
  } catch (err) {
    if (err instanceof AccesRefuseError) redirect("/acces-refuse");
    throw err;
  }
  const { projet, droits } = e;
  const { gate } = e;
  const lienGouv = `/projets/${projet.id}/gouvernance`;
  const lectureSeulePorteur = session.utilisateur.role === Role.PORTEUR_PROJET;
  const onglets = [
    { href: "", libelle: "Synthèse", ok: true },
    { href: "/parcours", libelle: "Parcours & Frise", ok: true },
    { href: "/marche", libelle: "Marché (Admin)", ok: !lectureSeulePorteur, alerte: e.parcours.statutAdmin === "CCTP_MODIFICATIONS_DEMANDEES" || (session.utilisateur.role === Role.SERVICE_ADMINISTRATIF && e.parcours.statutAdmin === "CCTP_SOUMIS_SA") },
    { href: "/essais", libelle: "Essais", ok: !lectureSeulePorteur },
    { href: "/planning", libelle: "Planning", ok: droits["planning.lire"] },
    { href: "/equipe", libelle: "Équipe", ok: droits["ressource.lire"] },
    { href: "/budget", libelle: "Budget", ok: droits["budget.lire"] },
    { href: "/risques", libelle: "Risques et actions", ok: droits["risque.lire"] },
    { href: "/livrables", libelle: "Livrables", ok: droits["livrable.lire"] },
    { href: "/gouvernance", libelle: "Gouvernance", ok: !lectureSeulePorteur, alerte: (droits["gate.soumettre"] || droits["gate.valider"]) && gate.pret && !gate.demandeEnAttente },
    { href: "/meteo", libelle: "Météo", ok: droits["meteo.lire"], alerte: droits["meteo.publier"] && e.etatMeteo === "EN_RETARD" },
  ].filter((o) => o.ok);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {projet.code} · {e.programme ? e.programme.nom : "Hors programme"}
          </p>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            {projet.nom}
            {e.parcours.acteEngagementSigne && (
              <Badge variant="danger" className="gap-1">
                <Lock className="size-3" aria-hidden /> Financement engagé
              </Badge>
            )}
            {projet.statut === "SUSPENDU" && (
              <Badge variant="warning"><Pause aria-hidden /> Suspendu</Badge>
            )}
            {projet.statut === "ARCHIVE" && (
              <Badge variant="outline"><Archive aria-hidden /> Archivé</Badge>
            )}
          </h1>
          <p className="text-sm text-muted-foreground">
            Suiveur : {e.suiveur} · {e.cellule}
            {e.porteur && ` · Porteur (opérateur) : ${e.porteur}`}
          </p>
        </div>

        {e.peutTelechargerFiche && (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={`/api/projets/${projet.id}/documents/FICHE_DESCRIPTIVE?format=pdf`}>
                <Download className="size-3.5" aria-hidden /> Fiche descriptive PDF
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/projets/${projet.id}/documents/FICHE_DESCRIPTIVE?format=odt`}>
                <Download className="size-3.5" aria-hidden /> Fiche LibreOffice (.odt)
              </a>
            </Button>
          </div>
        )}
      </div>
      {lectureSeulePorteur && (
        <Alert variant="info" className="mb-4">
          <Eye className="size-4" aria-hidden />
          <p>
            <strong>Vue consultation seule :</strong> vous suivez ce projet en tant que porteur de besoin. Les actions sont gérées par {e.cellule} (suiveur : {e.suiveur}).
          </p>
        </Alert>
      )}
      <Card className="mb-4 gap-3 py-4">
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PhaseStepper phase={projet.phase} />
            <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              Météo <MeteoBadge meteo={projet.derniereMeteo} />
              {e.etatMeteo !== "NON_REQUISE" && (
                <span className={cn("text-xs", e.etatMeteo === "EN_RETARD" && "font-medium text-red-700")}>
                  {LIBELLE_ETAT_METEO[e.etatMeteo]}
                </span>
              )}
            </span>
          </div>
          <FriseParallele projetId={projet.id} parcours={e.parcours} compact cliquable={!lectureSeulePorteur} />
          <p className="flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-sm">
            <ArrowRight className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>
              <strong>Prochaine étape :</strong>{" "}
              {projet.statut === "ARCHIVE" ? (
                "aucune, le projet est archivé (lecture seule)."
              ) : projet.statut === "SUSPENDU" ? (
                "le projet est suspendu par arbitrage ; il reprendra sur décision du chef de département."
              ) : gate.demandeEnAttente ? (
                <>passage {gate.cible === "Archivage" ? "à l'archivage" : `en ${gate.cible}`} soumis, en attente de la validation du suiveur de projet.</>
              ) : gate.pret ? (
                lectureSeulePorteur ? (
                  <>toutes les conditions sont réunies pour le passage {gate.cible === "Archivage" ? "à l'archivage" : `en ${gate.cible}`}.</>
                ) : (
                  <>
                    toutes les conditions sont réunies : <Link href={lienGouv} className="font-medium text-primary hover:underline">
                      {droits["gate.valider"] ? `valider le passage ${gate.cible === "Archivage" ? "à l'archivage" : `en ${gate.cible}`}` : `soumettre le passage ${gate.cible === "Archivage" ? "à l'archivage" : `en ${gate.cible}`}`}
                    </Link>.
                  </>
                )
              ) : (
                <>
                  {gate.message}{" "}
                  {!lectureSeulePorteur && (
                    <Link href={lienGouv} className="whitespace-nowrap font-medium text-primary hover:underline">Voir le détail</Link>
                  )}
                </>
              )}
            </span>
          </p>
        </CardContent>
      </Card>
      <OngletsProjet base={`/projets/${projet.id}`} onglets={onglets} />
      {children}
    </>
  );
}
