import Link from "next/link";
import { Check, FlaskConical, Landmark, Lock, RotateCcw } from "lucide-react";
import { LIBELLE_STATUT_ADMIN, LIBELLE_STATUT_ESSAIS, StatutBrancheAdmin, StatutBrancheEssais } from "@/domain";
import type { ResumeParcours } from "@/server/services/projets";
import { cn } from "@/lib/utils";

type EtatNoeudStatut = "fait" | "ignore" | "actif" | "alerte" | "verrou" | "attente";

function EtatNoeud({
  statut,
  className,
}: {
  statut: EtatNoeudStatut;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-shadow",
        statut === "fait" && "bg-emerald-600 text-white shadow-xs",
        statut === "ignore" && "border-2 border-dashed border-emerald-500 bg-emerald-50 text-emerald-700",
        statut === "actif" && "bg-primary text-primary-foreground ring-4 ring-primary/15 shadow-xs",
        statut === "alerte" && "bg-amber-500 text-white ring-4 ring-amber-500/20 shadow-xs",
        statut === "verrou" && "bg-emerald-800 text-white ring-4 ring-emerald-800/20 shadow-xs",
        statut === "attente" && "border-2 border-muted-foreground/30 bg-card text-muted-foreground",
        className,
      )}
    >
      {statut === "verrou" ? (
        <Lock className="size-3.5" aria-hidden />
      ) : statut === "alerte" ? (
        <RotateCcw className="size-3.5" aria-hidden />
      ) : statut === "fait" ? (
        <Check className="size-3.5 stroke-[2.5]" aria-hidden />
      ) : statut === "ignore" ? (
        <Check className="size-3.5" aria-hidden />
      ) : statut === "actif" ? (
        <span className="size-2 rounded-full bg-primary-foreground" aria-hidden />
      ) : (
        <span className="size-1.5 rounded-full bg-muted-foreground/40" aria-hidden />
      )}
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
      <Link href={href} className={cn("block transition-colors hover:ring-primary/50", className)}>
        {children}
      </Link>
    );
  }
  return <div className={className}>{children}</div>;
}

/**
 * Schéma horizontal d'avancée du projet :
 * Tronc commun (STB -> CDC facultatif) suivi d'une séparation visuelle vers deux branches
 * parallèles alignées en X (10 % -> 90 %) et décalées en Y :
 *   - En haut : Branche Administrative / Marché (CCTP -> Relecture SA -> CCAP -> Dépôt -> Acte signé)
 *   - En bas  : Branche Essais / Qualification (Programme -> Tests objectifs & subjectifs -> Rapport)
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

  const stbStatut: EtatNoeudStatut = parcours.stbSoumis ? "fait" : "actif";
  const cdcNoeudStatut: EtatNoeudStatut =
    parcours.cdcStatut === "FINALISE"
      ? "fait"
      : parcours.cdcStatut === "NON_REQUIS"
        ? "ignore"
        : parcours.cdcStatut === "EN_COURS" || (parcours.stbSoumis && parcours.cdcStatut === "NON_DEMARRE")
          ? "actif"
          : "attente";
  const cdcSousTitre =
    parcours.cdcStatut === "FINALISE"
      ? "Finalisé"
      : parcours.cdcStatut === "NON_REQUIS"
        ? "Non requis"
        : parcours.cdcStatut === "EN_COURS"
          ? "En cours"
          : "Facultatif";

  const strokeTronc =
    parcours.stbSoumis && cdcFait
      ? "stroke-emerald-500"
      : parcours.stbSoumis
        ? "stroke-primary"
        : "stroke-border";
  const fillTronc =
    parcours.stbSoumis && cdcFait
      ? "fill-emerald-500"
      : parcours.stbSoumis
        ? "fill-primary"
        : "fill-border";

  const estModifsAdmin = parcours.statutAdmin === StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES;
  const essaisFini = parcours.statutEssais === StatutBrancheEssais.RAPPORT_FINALISE;
  const strokeAdmin = parcours.acteEngagementSigne
    ? "stroke-emerald-600"
    : estModifsAdmin
      ? "stroke-amber-500"
      : adminEtape >= 1
        ? "stroke-emerald-500"
        : parcours.stbSoumis
          ? "stroke-primary"
          : "stroke-border";
  const bgLeadAdmin = parcours.acteEngagementSigne
    ? "bg-emerald-600"
    : estModifsAdmin
      ? "bg-amber-500"
      : adminEtape >= 1
        ? "bg-emerald-500"
        : parcours.stbSoumis
          ? "bg-primary"
          : "bg-border";

  const strokeEssais = essaisFini
    ? "stroke-emerald-600"
    : essaisEtape >= 1
      ? "stroke-emerald-500"
      : parcours.stbSoumis
        ? "stroke-primary"
        : "stroke-border";
  const bgLeadEssais = essaisFini
    ? "bg-emerald-600"
    : essaisEtape >= 1
      ? "bg-emerald-500"
      : parcours.stbSoumis
        ? "bg-primary"
        : "bg-border";

  const etapesAdmin: {
    x: string;
    titre: string;
    sousTitre: string;
    aide: string;
    statut: EtatNoeudStatut;
  }[] = [
    {
      x: "10%",
      titre: "CCTP",
      sousTitre: estModifsAdmin ? "Modifs SA" : "cellule",
      aide: "Cahier des Clauses Techniques Particulières rédigé par la cellule",
      statut: estModifsAdmin
        ? "alerte"
        : adminEtape >= 2
          ? "fait"
          : parcours.statutAdmin === StatutBrancheAdmin.CCTP_BROUILLON ||
              (parcours.statutAdmin === StatutBrancheAdmin.NON_DEMARREE && parcours.stbSoumis)
            ? "actif"
            : "attente",
    },
    {
      x: "30%",
      titre: "Relecture",
      sousTitre: "SA",
      aide: "Validation du document technique par la Section Administration",
      statut:
        adminEtape >= 3
          ? "fait"
          : parcours.statutAdmin === StatutBrancheAdmin.CCTP_SOUMIS_SA
            ? "actif"
            : "attente",
    },
    {
      x: "50%",
      titre: "CCAP",
      sousTitre: "SA",
      aide: "Cahier des Clauses Administratives Particulières préparé par l'administration",
      statut:
        adminEtape >= 4
          ? "fait"
          : parcours.statutAdmin === StatutBrancheAdmin.CCTP_VALIDE
            ? "actif"
            : "attente",
    },
    {
      x: "70%",
      titre: "Dépôt",
      sousTitre: "marché",
      aide: "Validation du dépôt du dossier sur l'outil marché",
      statut:
        adminEtape >= 5
          ? "fait"
          : parcours.statutAdmin === StatutBrancheAdmin.CCAP_REDIGE
            ? "actif"
            : "attente",
    },
    {
      x: "90%",
      titre: "Acte signé",
      sousTitre: "non-retour",
      aide: "CCAP signé : engagement financier ferme (point de non-retour)",
      statut: parcours.acteEngagementSigne
        ? "verrou"
        : parcours.statutAdmin === StatutBrancheAdmin.MARCHE_DEPOSE
          ? "actif"
          : "attente",
    },
  ];

  const etapesEssais: {
    x: string;
    largeurLabel: string;
    titre: string;
    sousTitre: string;
    aide: string;
    statut: EtatNoeudStatut;
  }[] = [
    {
      x: "10%",
      largeurLabel: "w-[92px]",
      titre: "Programme",
      sousTitre: "d'essai",
      aide: "Définition des tests techniques et questions utilisateurs",
      statut:
        essaisEtape >= 1
          ? "fait"
          : parcours.statutEssais === StatutBrancheEssais.NON_DEMARREE && parcours.stbSoumis
            ? "actif"
            : "attente",
    },
    {
      x: "50%",
      largeurLabel: "w-[160px]",
      titre: "Tests objectifs",
      sousTitre: "& subjectifs",
      aide: "Mesures techniques de la cellule puis avis terrain des opérateurs",
      statut:
        essaisEtape >= 3
          ? "fait"
          : parcours.statutEssais === StatutBrancheEssais.PROGRAMME_REDIGE ||
              parcours.statutEssais === StatutBrancheEssais.ESSAIS_EN_COURS
            ? "actif"
            : "attente",
    },
    {
      x: "90%",
      largeurLabel: "w-[92px]",
      titre: "Rapport",
      sousTitre: "d'essai",
      aide: "Bilan final regroupant mesures techniques et avis utilisateurs",
      statut: essaisEtape >= 3 ? "fait" : "attente",
    },
  ];

  return (
    <div className={cn("overflow-x-auto", !compact && "pb-0.5")}>
      <div className="flex h-[220px] min-w-[780px] items-stretch">
        {/* 1. Tronc commun à gauche : STB -> CDC */}
        <NoeudLien
          cliquable={peutCliquer}
          href={`/projets/${projetId}/parcours`}
          className="relative h-[220px] w-[224px] shrink-0 rounded-xl bg-slate-50/70 ring-1 ring-inset ring-border/80"
        >
          <span className="absolute top-2.5 left-3.5 text-xs font-medium text-muted-foreground">
            Départ du projet
          </span>

          {/* Rails du tronc commun centrés en y = 114 */}
          <div
            className={cn(
              "absolute top-[114px] left-[26%] h-[2.5px] w-[48%] -translate-y-1/2",
              parcours.stbSoumis ? "bg-emerald-500" : "bg-border",
            )}
          />
          <div
            className={cn(
              "absolute top-[114px] right-0 left-[74%] h-[2.5px] -translate-y-1/2",
              parcours.stbSoumis && cdcFait
                ? "bg-emerald-500"
                : parcours.stbSoumis
                  ? "bg-primary/60"
                  : "bg-border",
            )}
          />

          {/* Nœud 1 : STB */}
          <div
            className="absolute top-[114px] left-[26%] -translate-x-1/2 -translate-y-1/2"
            title="Spécification Technique de Besoin : fiche de demande initiale"
          >
            <EtatNoeud statut={stbStatut} />
          </div>
          <div
            className="absolute top-[132px] left-[26%] w-[94px] -translate-x-1/2 text-center text-[11px] leading-[13px]"
            title="Spécification Technique de Besoin : fiche de demande initiale"
          >
            <p className="font-semibold text-foreground">STB</p>
            <p className="text-muted-foreground">{parcours.stbSoumis ? "Besoin déposé" : "À saisir"}</p>
          </div>

          {/* Nœud 2 : CDC (facultatif) */}
          <div
            className="absolute top-[114px] left-[74%] -translate-x-1/2 -translate-y-1/2"
            title="Cahier des Charges : document facultatif de cadrage détaillé"
          >
            <EtatNoeud statut={cdcNoeudStatut} />
          </div>
          <div
            className="absolute top-[132px] left-[74%] w-[94px] -translate-x-1/2 text-center text-[11px] leading-[13px]"
            title="Cahier des Charges : document facultatif de cadrage détaillé"
          >
            <p className="font-semibold text-foreground">CDC</p>
            <p className="text-muted-foreground">{cdcSousTitre}</p>
          </div>
        </NoeudLien>

        {/* 2. Séparation courbe (bifurcation Tronc -> Administratif haut / Essais bas) */}
        <svg className="h-[220px] w-14 shrink-0" viewBox="0 0 56 220" fill="none" aria-hidden>
          <path d="M 0 114 L 14 114" strokeWidth="2.5" strokeLinecap="round" className={strokeTronc} />
          <path d="M 14 114 C 34 114, 24 56, 56 56" strokeWidth="2.5" strokeLinecap="round" className={strokeAdmin} />
          <path d="M 14 114 C 34 114, 24 172, 56 172" strokeWidth="2.5" strokeLinecap="round" className={strokeEssais} />
          <circle cx="14" cy="114" r="3.5" className={fillTronc} />
        </svg>

        {/* 3. Deux branches parallèles alignées sur le même X (10 % -> 90 %) et décalées en Y */}
        <div className="flex min-w-[500px] flex-1 flex-col gap-3">
          {/* Branche du haut : Administratif / Marché (y track = 56) */}
          <NoeudLien
            cliquable={peutCliquer}
            href={`/projets/${projetId}/marche`}
            className={cn(
              "relative h-[104px] rounded-xl ring-1 ring-inset",
              parcours.acteEngagementSigne
                ? "bg-emerald-100/80 ring-emerald-500/70"
                : estModifsAdmin
                  ? "bg-amber-50/50 ring-amber-300/80"
                  : "bg-slate-50/50 ring-border/80",
            )}
          >
            <div className="flex h-8 items-center justify-between gap-2 px-3.5 pt-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Landmark className="size-3.5 text-primary" aria-hidden />
                Administratif (Marché)
              </span>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  parcours.acteEngagementSigne
                    ? "border-emerald-800/30 bg-emerald-800 text-white"
                    : estModifsAdmin
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-border/80 bg-card text-muted-foreground",
                )}
              >
                {LIBELLE_STATUT_ADMIN[parcours.statutAdmin]}
              </span>
            </div>

            {/* Rails alignés de 0% à 90% en y = 56 */}
            <div className={cn("absolute top-[56px] left-0 h-[2.5px] w-[10%] -translate-y-1/2", bgLeadAdmin)} />
            <div
              className={cn(
                "absolute top-[56px] left-[10%] h-[2.5px] w-[20%] -translate-y-1/2",
                adminEtape >= 2 ? "bg-emerald-500" : estModifsAdmin ? "bg-amber-400" : "bg-border",
              )}
            />
            <div
              className={cn(
                "absolute top-[56px] left-[30%] h-[2.5px] w-[20%] -translate-y-1/2",
                adminEtape >= 3 ? "bg-emerald-500" : "bg-border",
              )}
            />
            <div
              className={cn(
                "absolute top-[56px] left-[50%] h-[2.5px] w-[20%] -translate-y-1/2",
                adminEtape >= 4 ? "bg-emerald-500" : "bg-border",
              )}
            />
            <div
              className={cn(
                "absolute top-[56px] left-[70%] h-[2.5px] w-[20%] -translate-y-1/2",
                parcours.acteEngagementSigne
                  ? "bg-emerald-800"
                  : adminEtape >= 5
                    ? "bg-emerald-500"
                    : "bg-border",
              )}
            />

            {etapesAdmin.map((etape) => (
              <div key={etape.x} title={etape.aide}>
                <div className="absolute top-[56px] -translate-x-1/2 -translate-y-1/2" style={{ left: etape.x }}>
                  <EtatNoeud statut={etape.statut} />
                </div>
                <div
                  className="absolute top-[73px] w-[92px] -translate-x-1/2 text-center text-[11px] leading-[13px]"
                  style={{ left: etape.x }}
                >
                  <p className="font-medium text-foreground">{etape.titre}</p>
                  <p className="text-muted-foreground">{etape.sousTitre}</p>
                </div>
              </div>
            ))}
          </NoeudLien>

          {/* Branche du bas : Essais / Qualification (y track = 56 interne, soit 172 dans le canvas) */}
          <NoeudLien
            cliquable={peutCliquer}
            href={`/projets/${projetId}/essais`}
            className={cn(
              "relative h-[104px] rounded-xl ring-1 ring-inset",
              essaisFini
                ? "bg-emerald-100/80 ring-emerald-500/70"
                : "bg-slate-50/50 ring-border/80",
            )}
          >
            <div className="flex h-8 items-center justify-between gap-2 px-3.5 pt-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <FlaskConical className="size-3.5 text-emerald-600" aria-hidden />
                Essais (Tests produit)
              </span>
              <div className="flex items-center gap-1.5">
                {parcours.campagneSubjectiveOuverte && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    Avis opérateurs ouverts
                  </span>
                )}
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    essaisFini
                      ? "border-emerald-600/30 bg-emerald-600 text-white"
                      : "border-border/80 bg-card text-muted-foreground",
                  )}
                >
                  {LIBELLE_STATUT_ESSAIS[parcours.statutEssais]}
                </span>
              </div>
            </div>

            {/* Rails alignés de 0% à 90% en y = 56 (alignés en X sur 10% / 50% / 90% avec Administratif) */}
            <div className={cn("absolute top-[56px] left-0 h-[2.5px] w-[10%] -translate-y-1/2", bgLeadEssais)} />
            <div
              className={cn(
                "absolute top-[56px] left-[10%] h-[2.5px] w-[40%] -translate-y-1/2",
                essaisEtape >= 1 ? "bg-emerald-500" : "bg-border",
              )}
            />
            <div
              className={cn(
                "absolute top-[56px] left-[50%] h-[2.5px] w-[40%] -translate-y-1/2",
                essaisEtape >= 3 ? "bg-emerald-500" : "bg-border",
              )}
            />

            {etapesEssais.map((etape) => (
              <div key={etape.x} title={etape.aide}>
                <div className="absolute top-[56px] -translate-x-1/2 -translate-y-1/2" style={{ left: etape.x }}>
                  <EtatNoeud statut={etape.statut} />
                </div>
                <div
                  className={cn(
                    "absolute top-[73px] -translate-x-1/2 text-center text-[11px] leading-[13px]",
                    etape.largeurLabel,
                  )}
                  style={{ left: etape.x }}
                >
                  <p className="font-medium text-foreground">{etape.titre}</p>
                  <p className="text-muted-foreground">{etape.sousTitre}</p>
                </div>
              </div>
            ))}
          </NoeudLien>
        </div>
      </div>
    </div>
  );
}
