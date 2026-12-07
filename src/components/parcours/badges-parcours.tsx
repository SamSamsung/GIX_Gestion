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
    return <Badge variant="outline">STB en attente</Badge>;
  }
  return (
    <div className="flex flex-col items-start gap-1 text-xs">
      <Badge variant="success">STB soumise</Badge>
      {parcours.cdcStatut === "FINALISE" ? (
        <Badge variant="success">CDC finalisé</Badge>
      ) : parcours.cdcStatut === "NON_REQUIS" ? (
        <Badge variant="secondary">CDC non requis</Badge>
      ) : parcours.cdcStatut === "EN_COURS" ? (
        <Badge variant="warning">CDC en cours</Badge>
      ) : (
        <Badge variant="outline">CDC à statuer</Badge>
      )}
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
        <Badge variant="warning">Admin : CCTP à corriger</Badge>
      ) : (
        <Badge variant="outline">Admin : {LIBELLE_STATUT_ADMIN[parcours.statutAdmin]}</Badge>
      )}
      {parcours.statutEssais === StatutBrancheEssais.RAPPORT_FINALISE ? (
        <Badge variant="success">Essais : Rapport finalisé</Badge>
      ) : (
        <Badge variant="outline">Essais : {LIBELLE_STATUT_ESSAIS[parcours.statutEssais]}</Badge>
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
