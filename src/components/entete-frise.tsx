import type { Graduation } from "@/lib/frise";

/** En-tête d'une frise : années (ligne 1) et mois (ligne 2), alignés à gauche de leur graduation. */
export function EnteteFrise({ graduations: toutes, aujourdhui }: { graduations: Graduation[]; aujourdhui: number }) {
  // Pas de libellé collé au bord droit (il serait tronqué).
  const graduations = toutes.filter((g) => g.gauche < 96);
  return (
    <div className="relative h-10 text-xs text-muted-foreground">
      {graduations.map((g) => (
        <span key={g.cle} className="absolute top-1 pl-1" style={{ left: `${g.gauche}%` }}>
          {g.annee && <span className="block font-semibold text-foreground">{g.annee}</span>}
        </span>
      ))}
      {graduations.map((g) => (
        <span key={`m-${g.cle}`} className="absolute bottom-1 pl-1 capitalize" style={{ left: `${g.gauche}%` }}>
          {g.libelle}
        </span>
      ))}
      <span className="absolute top-0 -translate-x-1/2 rounded bg-red-600 px-1 text-[10px] text-white" style={{ left: `${aujourdhui}%` }}>
        Auj.
      </span>
    </div>
  );
}
