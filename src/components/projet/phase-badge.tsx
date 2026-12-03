import { LIBELLE_PHASE, ORDRE_PHASES, type Phase } from "@/domain";
import { Badge } from "@/components/ui/badge";

export function PhaseBadge({ phase }: { phase: Phase }) {
  return (
    <Badge variant="secondary">
      {ORDRE_PHASES.indexOf(phase) + 1}/5 · {LIBELLE_PHASE[phase]}
    </Badge>
  );
}
