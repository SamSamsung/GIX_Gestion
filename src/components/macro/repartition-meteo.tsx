import type { Meteo } from "@/domain";

const SEGMENTS: { cle: Meteo | "AUCUNE"; libelle: string; classe: string }[] = [
  { cle: "VERT", libelle: "Vert", classe: "bg-emerald-500" },
  { cle: "ORANGE", libelle: "Orange", classe: "bg-amber-400" },
  { cle: "ROUGE", libelle: "Rouge", classe: "bg-red-600" },
  { cle: "AUCUNE", libelle: "Non renseignée", classe: "bg-slate-300" },
];

/** Barre empilée de la météo des projets, avec légende chiffrée (lisible sans la couleur). */
export function RepartitionMeteo({ meteo }: { meteo: Record<Meteo | "AUCUNE", number> }) {
  const total = Object.values(meteo).reduce((a, b) => a + b, 0);
  if (total === 0) return <p className="text-sm text-muted-foreground">Aucun projet.</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {SEGMENTS.filter((s) => meteo[s.cle] > 0).map((s) => (
          <span key={s.cle} className={s.classe} style={{ width: `${(meteo[s.cle] / total) * 100}%` }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {SEGMENTS.filter((s) => meteo[s.cle] > 0).map((s) => (
          <li key={s.cle} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${s.classe}`} aria-hidden />
            {s.libelle} : <strong className="text-foreground">{meteo[s.cle]}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
