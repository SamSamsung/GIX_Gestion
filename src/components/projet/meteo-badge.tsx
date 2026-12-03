import { Cloud, CloudLightning, Sun } from "lucide-react";
import type { Meteo } from "@/domain";
import { Badge } from "@/components/ui/badge";

const CONFIG = {
  VERT: { libelle: "Vert", variante: "success", Icone: Sun },
  ORANGE: { libelle: "Orange", variante: "warning", Icone: Cloud },
  ROUGE: { libelle: "Rouge", variante: "danger", Icone: CloudLightning },
} as const;

/** Météo : couleur + icône + texte (jamais la couleur seule, pour l'accessibilité). */
export function MeteoBadge({ meteo }: { meteo: Meteo | null }) {
  if (!meteo) return <Badge variant="outline" className="text-muted-foreground">Non renseignée</Badge>;
  const { libelle, variante, Icone } = CONFIG[meteo];
  return (
    <Badge variant={variante}>
      <Icone aria-hidden />
      {libelle}
    </Badge>
  );
}
