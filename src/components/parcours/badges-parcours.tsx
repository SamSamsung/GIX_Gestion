import { Lock } from "lucide-react";
import {
  LIBELLE_STATUT_ADMIN,
  LIBELLE_STATUT_ESSAIS,
  StatutBrancheAdmin,
  StatutBrancheEssais,
} from "@/domain";
import type { ResumeParcours } from "@/server/services/projets";
import { Badge } from "@/components/ui/badge";

export function BadgesTroncCommun({ parcours }: { parcours: ResumeParcours }) {
  if (!parcours.stbSoumis) {
    return <span className="text-xs text-muted-foreground">STB en attente</span>;
  }
  const cdcTexte =
    parcours.cdcStatut === "FINALISE"
      ? "CDC finalisé"
      : parcours.cdcStatut === "NON_REQUIS"
        ? "Sans CDC"
        : parcours.cdcStatut === "EN_COURS"
          ? "CDC en cours"
          : "CDC à décider";

  return (
    <div className="flex flex-col items-start gap-1 text-xs">
      <Badge variant="success">STB déposée</Badge>
      <span className="pl-1 text-[11px] text-muted-foreground">{cdcTexte}</span>
    </div>
  );
}

export function BadgesBranchesParalleles({ parcours }: { parcours: ResumeParcours }) {
  return (
    <div className="flex flex-col items-start gap-1 text-xs">
      {parcours.acteEngagementSigne ? (
        <Badge className="gap-1 border-emerald-800/30 bg-emerald-800 text-white hover:bg-emerald-800">
          <Lock className="size-3" aria-hidden /> Engagé (non-retour)
        </Badge>
      ) : parcours.statutAdmin === StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES ? (
        <Badge variant="warning">Admin : CCTP à ajuster</Badge>
      ) : (
        <span className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Admin :</span> {LIBELLE_STATUT_ADMIN[parcours.statutAdmin]}
        </span>
      )}
      {parcours.statutEssais === StatutBrancheEssais.RAPPORT_FINALISE ? (
        <Badge variant="success">Essais : Terminé</Badge>
      ) : (
        <span className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Essais :</span> {LIBELLE_STATUT_ESSAIS[parcours.statutEssais]}
        </span>
      )}
    </div>
  );
}

export function BadgesParcoursCompact({ parcours }: { parcours: ResumeParcours }) {
  if (!parcours.stbSoumis) {
    return <Badge variant="outline">STB en attente</Badge>;
  }
  return <BadgesBranchesParalleles parcours={parcours} />;
}
