import Link from "next/link";
import { Check, FlaskConical, Landmark, Lock, Split } from "lucide-react";
import { StatutBrancheAdmin, StatutBrancheEssais, LIBELLE_STATUT_ADMIN, LIBELLE_STATUT_ESSAIS } from "@/domain";
import type { ResumeParcours } from "@/server/services/projets";
import { cn } from "@/lib/utils";

function EtatNoeud({ fait, actif, danger }: { fait: boolean; actif?: boolean; danger?: boolean }) {
  return (
    <span
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
        danger
          ? "border-red-600 bg-red-600 text-white"
          : fait
            ? "border-emerald-600 bg-emerald-600 text-white"
            : actif
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-muted-foreground",
      )}
    >
      {danger ? <Lock className="size-3" aria-hidden /> : fait ? <Check className="size-3" aria-hidden /> : "•"}
    </span>
  );
}

function NoeudLien({
  cliquable,
  href,
  children,
  className,
}: {
  cliquable: boolean;
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  if (cliquable) {
    return (
      <Link href={href} className={cn("block transition-colors hover:border-primary/60", className)}>
        {children}
      </Link>
    );
  }
  return <div className={className}>{children}</div>;
}

/**
 * Frise chronologique parallèle :
 * Tronc commun : 1. Besoin STB -> 2. Cahier des charges (facultatif)
 * Division en deux branches parallèles :
 *   - Branche Administrative (Marché) : CCTP -> Relecture SA -> CCAP -> Dépôt marché -> Acte d'engagement
 *   - Branche Essais : Programme d'essai -> Tests objectifs & subjectifs -> Rapport d'essai
 */
export function FriseParallele({
  projetId,
  parcours,
  compact = false,
  cliquable = true,
}: {
  projetId?: string;
  parcours: ResumeParcours;
  compact?: boolean;
  cliquable?: boolean;
}) {
  const cdcFait = parcours.cdcStatut === "FINALISE" || parcours.cdcStatut === "NON_REQUIS";
  const cdcLabel =
    parcours.cdcStatut === "FINALISE"
      ? "CDC finalisé"
      : parcours.cdcStatut === "NON_REQUIS"
        ? "CDC non requis"
        : parcours.cdcStatut === "EN_COURS"
          ? "CDC en cours"
          : "CDC (facultatif)";

  const adminEtape = (() => {
    switch (parcours.statutAdmin) {
      case StatutBrancheAdmin.NON_DEMARREE:
        return 0;
      case StatutBrancheAdmin.CCTP_BROUILLON:
      case StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES:
        return 1;
      case StatutBrancheAdmin.CCTP_SOUMIS_SA:
        return 2;
      case StatutBrancheAdmin.CCTP_VALIDE:
        return 3;
      case StatutBrancheAdmin.CCAP_REDIGE:
        return 4;
      case StatutBrancheAdmin.MARCHE_DEPOSE:
        return 5;
      case StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE:
        return 6;
    }
  })();

  const essaisEtape = (() => {
    switch (parcours.statutEssais) {
      case StatutBrancheEssais.NON_DEMARREE:
        return 0;
      case StatutBrancheEssais.PROGRAMME_REDIGE:
        return 1;
      case StatutBrancheEssais.ESSAIS_EN_COURS:
        return 2;
      case StatutBrancheEssais.RAPPORT_FINALISE:
        return 3;
    }
  })();

  const peutCliquer = Boolean(cliquable && projetId);

  if (compact) {
    return (
      <div className="rounded-lg border bg-muted/25 p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <NoeudLien
            cliquable={peutCliquer}
            href={`/projets/${projetId}/parcours`}
            className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1"
          >
            <EtatNoeud fait={parcours.stbSoumis} actif={!parcours.stbSoumis} />
            <span className="font-medium">1. Besoin STB</span>
          </NoeudLien>
          <span className="text-muted-foreground" aria-hidden>→</span>
          <NoeudLien
            cliquable={peutCliquer}
            href={`/projets/${projetId}/parcours`}
            className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1"
          >
            <EtatNoeud fait={cdcFait} actif={parcours.cdcStatut === "EN_COURS"} />
            <span className="font-medium">2. {cdcLabel}</span>
          </NoeudLien>
          <span className="inline-flex items-center gap-1 text-muted-foreground" aria-hidden>
            → <Split className="size-3.5" />
          </span>
          <NoeudLien
            cliquable={peutCliquer}
            href={`/projets/${projetId}/marche`}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1",
              parcours.acteEngagementSigne ? "border-red-300 bg-red-50 text-red-900" : "bg-card",
            )}
          >
            <Landmark className="size-3.5 text-primary" aria-hidden />
            <span className="font-medium">Admin :</span>
            <span>{LIBELLE_STATUT_ADMIN[parcours.statutAdmin]}</span>
          </NoeudLien>
          <NoeudLien
            cliquable={peutCliquer}
            href={`/projets/${projetId}/essais`}
            className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1"
          >
            <FlaskConical className="size-3.5 text-emerald-600" aria-hidden />
            <span className="font-medium">Essais :</span>
            <span>{LIBELLE_STATUT_ESSAIS[parcours.statutEssais]}</span>
          </NoeudLien>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <NoeudLien
          cliquable={peutCliquer}
          href={`/projets/${projetId}/parcours`}
          className="flex min-w-48 flex-1 items-center gap-2.5 rounded-lg border bg-muted/20 p-3"
        >
          <EtatNoeud fait={parcours.stbSoumis} actif={!parcours.stbSoumis} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Étape 1</p>
            <p className="text-sm font-medium">STB (Besoin opérateur)</p>
            <p className="text-xs text-muted-foreground">{parcours.stbSoumis ? "Soumise et générée" : "À compléter"}</p>
          </div>
        </NoeudLien>
        <span className="hidden text-muted-foreground sm:inline" aria-hidden>→</span>
        <NoeudLien
          cliquable={peutCliquer}
          href={`/projets/${projetId}/parcours`}
          className="flex min-w-48 flex-1 items-center gap-2.5 rounded-lg border bg-muted/20 p-3"
        >
          <EtatNoeud fait={cdcFait} actif={parcours.cdcStatut === "EN_COURS"} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Étape 2 (facultative)</p>
            <p className="text-sm font-medium">{cdcLabel}</p>
            <p className="text-xs text-muted-foreground">PDF / LibreOffice générable</p>
          </div>
        </NoeudLien>
      </div>

      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Split className="size-4 text-primary" aria-hidden />
        <span>Division de la frise — exécution en parallèle</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <NoeudLien
          cliquable={peutCliquer}
          href={`/projets/${projetId}/marche`}
          className={cn(
            "rounded-lg border p-3.5",
            parcours.acteEngagementSigne ? "border-red-300 bg-red-50/40" : "bg-muted/15",
          )}
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <Landmark className="size-4 text-primary" aria-hidden /> Branche Administrative (Marché)
            </span>
            <span className="text-xs font-medium text-muted-foreground">{LIBELLE_STATUT_ADMIN[parcours.statutAdmin]}</span>
          </div>
          <ol className="flex flex-wrap items-center gap-2 text-xs">
            {[
              { lbl: "CCTP cellule", seuil: 2 },
              { lbl: "Relecture SA", seuil: 3 },
              { lbl: "CCAP (SA)", seuil: 4 },
              { lbl: "Dépôt marché", seuil: 5 },
              { lbl: "Acte d'engagement (non-retour)", seuil: 6, danger: true },
            ].map((e, i) => (
              <li key={e.lbl} className="flex items-center gap-1.5">
                <EtatNoeud
                  fait={adminEtape >= e.seuil}
                  actif={adminEtape === e.seuil - 1}
                  danger={e.danger && adminEtape >= 6}
                />
                <span className={cn(adminEtape >= e.seuil && "font-medium")}>{e.lbl}</span>
                {i < 4 && <span className="text-muted-foreground" aria-hidden>→</span>}
              </li>
            ))}
          </ol>
        </NoeudLien>

        <NoeudLien
          cliquable={peutCliquer}
          href={`/projets/${projetId}/essais`}
          className="rounded-lg border bg-muted/15 p-3.5"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <FlaskConical className="size-4 text-emerald-600" aria-hidden /> Branche Essais (Qualification)
            </span>
            <span className="text-xs font-medium text-muted-foreground">{LIBELLE_STATUT_ESSAIS[parcours.statutEssais]}</span>
          </div>
          <ol className="flex flex-wrap items-center gap-2 text-xs">
            {[
              { lbl: "Programme d'essai", seuil: 1 },
              { lbl: "Tests objectifs (cellule) & subjectifs (opérateurs)", seuil: 2 },
              { lbl: "Rapport d'essai consolidé", seuil: 3 },
            ].map((e, i) => (
              <li key={e.lbl} className="flex items-center gap-1.5">
                <EtatNoeud fait={essaisEtape >= e.seuil} actif={essaisEtape === e.seuil - 1} />
                <span className={cn(essaisEtape >= e.seuil && "font-medium")}>{e.lbl}</span>
                {i < 2 && <span className="text-muted-foreground" aria-hidden>→</span>}
              </li>
            ))}
          </ol>
        </NoeudLien>
      </div>
    </div>
  );
}
