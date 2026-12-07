import { redirect } from "next/navigation";
import { ArrowRight, Archive, Download, Eye, Lock, Pause } from "lucide-react";
import Link from "next/link";
import { LIBELLE_ETAT_METEO, Role, StatutBrancheAdmin, StatutBrancheEssais } from "@/domain";
import { AccesRefuseError, exigerPermission } from "@/server/access/session";
import { obtenirEnTeteProjet, type EnTeteProjet } from "@/server/services/projet/synthese";
import { FriseParallele } from "@/components/parcours/frise-parallele";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { OngletsProjet } from "@/components/projet/onglets-projet";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function resumerProchaineEtapeParcours(parcours: EnTeteProjet["parcours"]): {
  adminTexte: string;
  essaisTexte: string;
} {
  const adminTexte = (() => {
    switch (parcours.statutAdmin) {
      case StatutBrancheAdmin.NON_DEMARREE:
      case StatutBrancheAdmin.CCTP_BROUILLON:
        return "Rédiger et soumettre le CCTP à la SA";
      case StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES:
        return "Modifications demandées par la SA sur le CCTP";
      case StatutBrancheAdmin.CCTP_SOUMIS_SA:
        return "Relecture du CCTP par la Section Administration";
      case StatutBrancheAdmin.CCTP_VALIDE:
        return "Rédaction du CCAP par la Section Administration";
      case StatutBrancheAdmin.CCAP_REDIGE:
        return "Validation du dépôt du marché par la SA";
      case StatutBrancheAdmin.MARCHE_DEPOSE:
        return "Dépôt du CCAP signé par la SA (acte d'engagement)";
      case StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE:
        return "Acte d'engagement signé (point de non-retour financement)";
    }
  })();

  const essaisTexte = (() => {
    switch (parcours.statutEssais) {
      case StatutBrancheEssais.NON_DEMARREE:
        return "Rédiger le programme d'essai (objectifs & subjectifs)";
      case StatutBrancheEssais.PROGRAMME_REDIGE:
        return "Exécuter les tests objectifs et ouvrir la campagne subjective";
      case StatutBrancheEssais.ESSAIS_EN_COURS:
        return parcours.campagneSubjectiveOuverte
          ? "Tests en cours (campagne subjective ouverte aux opérateurs)"
          : "Finaliser les tests et rédiger le rapport d'essai";
      case StatutBrancheEssais.RAPPORT_FINALISE:
        return "Rapport d'essai consolidé finalisé";
    }
  })();

  return { adminTexte, essaisTexte };
}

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
              <Badge className="gap-1 border-emerald-800/30 bg-emerald-800 text-white hover:bg-emerald-800">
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
            {e.porteur && ` · Porteur : ${e.porteur}`}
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
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Avancement du projet
            </span>
            <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              Météo <MeteoBadge meteo={projet.derniereMeteo} />
              {e.etatMeteo !== "NON_REQUISE" && (
                <span className={cn("text-xs", e.etatMeteo === "EN_RETARD" && "font-medium text-red-700")}>
                  {LIBELLE_ETAT_METEO[e.etatMeteo]}
                </span>
              )}
            </span>
          </div>

          <FriseParallele projetId={projet.id} parcours={e.parcours} cliquable={!lectureSeulePorteur} />

          {projet.statut === "ARCHIVE" ? (
            <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
              <span>Le projet est archivé (consultation seule).</span>
            </p>
          ) : projet.statut === "SUSPENDU" ? (
            <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
              <span>Le projet est suspendu par arbitrage ; il reprendra sur décision du chef de département.</span>
            </p>
          ) : !e.parcours.stbSoumis ? (
            (() => {
              const estPorteurProjet = projet.porteurId === session.utilisateur.id;
              return (
                <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                  <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
                  <span>
                    <strong>Prochaine étape :</strong>{" "}
                    {estPorteurProjet
                      ? "compléter et soumettre la STB du projet."
                      : "en attente de la STB par le porteur de projet."}{" "}
                    <Link href={`/projets/${projet.id}/parcours`} className="font-medium text-primary hover:underline">
                      {estPorteurProjet ? "Compléter la STB" : "Ouvrir le parcours"}
                    </Link>
                  </span>
                </p>
              );
            })()
          ) : (
            (() => {
              const { adminTexte, essaisTexte } = resumerProchaineEtapeParcours(e.parcours);
              return (
                <div className="grid gap-2 rounded-md bg-muted/70 px-3 py-2 text-xs sm:grid-cols-2 sm:gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <ArrowRight className="size-3.5 shrink-0 text-primary" aria-hidden />
                      <span>
                        <strong className="text-foreground">Administratif :</strong> {adminTexte}
                      </span>
                    </span>
                    {!lectureSeulePorteur && (
                      <Link
                        href={`/projets/${projet.id}/marche`}
                        className="shrink-0 font-medium text-primary hover:underline"
                      >
                        Ouvrir
                      </Link>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <ArrowRight className="size-3.5 shrink-0 text-emerald-600" aria-hidden />
                      <span>
                        <strong className="text-foreground">Essais :</strong> {essaisTexte}
                      </span>
                    </span>
                    {!lectureSeulePorteur && (
                      <Link
                        href={`/projets/${projet.id}/essais`}
                        className="shrink-0 font-medium text-primary hover:underline"
                      >
                        Ouvrir
                      </Link>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </CardContent>
      </Card>
      <OngletsProjet base={`/projets/${projet.id}`} onglets={onglets} />
      {children}
    </>
  );
}
