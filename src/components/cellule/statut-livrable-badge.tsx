import { LIBELLE_STATUT_LIVRABLE, type StatutLivrable } from "@/domain";
import { Badge } from "@/components/ui/badge";

const VARIANTE = { ATTENDU: "outline", DEPOSE: "warning", VALIDE: "success", REJETE: "danger" } as const;

export function StatutLivrableBadge({ statut }: { statut: StatutLivrable }) {
  return <Badge variant={VARIANTE[statut]}>{LIBELLE_STATUT_LIVRABLE[statut]}</Badge>;
}
