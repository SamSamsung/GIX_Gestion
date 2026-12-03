import { LIBELLE_STATUT_TACHE, type StatutTache } from "@/domain";
import { Badge } from "@/components/ui/badge";

const VARIANTE = {
  A_FAIRE: "outline",
  EN_COURS: "secondary",
  BLOQUEE: "danger",
  EN_REVUE: "warning",
  TERMINEE: "success",
} as const;

export function StatutTacheBadge({ statut }: { statut: StatutTache }) {
  return <Badge variant={VARIANTE[statut]}>{LIBELLE_STATUT_TACHE[statut]}</Badge>;
}
