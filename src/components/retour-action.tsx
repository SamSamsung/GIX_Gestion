import { CheckCircle2, CircleAlert } from "lucide-react";
import type { EtatAction } from "@/lib/etat-action";
import { Alert } from "@/components/ui/alert";

/** Affiche le résultat d'une Server Action (succès ou erreur expliquée). */
export function RetourAction({ etat }: { etat: EtatAction }) {
  if (etat.statut === "inactif" || !etat.message) return null;
  return etat.statut === "succes" ? (
    <Alert variant="succes">
      <CheckCircle2 aria-hidden />
      <p>{etat.message}</p>
    </Alert>
  ) : (
    <Alert variant="erreur">
      <CircleAlert aria-hidden />
      <p>{etat.message}</p>
    </Alert>
  );
}
