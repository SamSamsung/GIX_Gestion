import { CONFIG_ORGANISATION } from "@/config/organisation";

interface PyramideRadarProps {
  ergonomie: number | null;
  performance: number | null;
  robustesse: number | null;
  titre?: string;
  compact?: boolean;
}

function fmt(v: number | null): string {
  return v !== null ? v.toFixed(2) : "—";
}

/**
 * Pyramide des statistiques (radar triangulaire 3 axes : Ergonomie, Performance, Robustesse, échelle 0 à 5).
 */
export function PyramideRadar({
  ergonomie,
  performance,
  robustesse,
  titre = "Pyramide des statistiques",
  compact = false,
}: PyramideRadarProps) {
  const cFe = CONFIG_ORGANISATION.fe.couleurs;
  const W = compact ? 250 : 320;
  const H = compact ? 185 : 225;
  const cx = W / 2;
  const cy = compact ? 105 : 126;
  const R = compact ? 62 : 76;

  // Coordonnées SVG (+y vers le bas) : haut (-90°), bas-droite (+30°), bas-gauche (+150°)
  const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6] as const;
  const points = (vals: [number, number, number]) =>
    angles.map((a, idx) => ({
      x: cx + R * (vals[idx]! / 5) * Math.cos(a),
      y: cy + R * (vals[idx]! / 5) * Math.sin(a),
    }));

  const vErgo = ergonomie ?? 0;
  const vPerf = performance ?? 0;
  const vRobu = robustesse ?? 0;
  const aValeur = ergonomie !== null || performance !== null || robustesse !== null;

  const polyVal = points([vErgo, vPerf, vRobu]);
  const polyOuter = points([5, 5, 5]);
  const ptsStr = (pts: { x: number; y: number }[]) =>
    pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <div className="flex flex-col items-center">
      {titre && (
        <p className="mb-1 text-center text-xs font-semibold uppercase tracking-wide text-slate-700">{titre}</p>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={compact ? "h-44 w-full max-w-[250px]" : "h-56 w-full max-w-[320px]"}
        role="img"
        aria-label={`Pyramide des statistiques : Ergonomie ${fmt(ergonomie)}, Performance ${fmt(performance)}, Robustesse ${fmt(robustesse)} sur 5`}
      >
        {/* Anneaux d'échelle 1 à 5 */}
        {[1, 2, 3, 4, 5].map((lvl) => (
          <polygon
            key={lvl}
            points={ptsStr(points([lvl, lvl, lvl]))}
            fill={lvl === 5 ? "#f8fafc" : "none"}
            stroke="#cbd5e1"
            strokeWidth={lvl === 5 ? 1.2 : 0.8}
          />
        ))}

        {/* Axes radiaux */}
        {polyOuter.map((p, idx) => (
          <line
            key={idx}
            x1={cx}
            y1={cy}
            x2={p.x.toFixed(1)}
            y2={p.y.toFixed(1)}
            stroke="#94a3b8"
            strokeWidth={0.9}
          />
        ))}

        {/* Repères d'échelle 1..5 le long de l'axe Ergonomie */}
        {[1, 2, 3, 4, 5].map((lvl) => (
          <text
            key={lvl}
            x={cx + 5}
            y={(cy - R * (lvl / 5) + 3).toFixed(1)}
            fontSize="8.5"
            fill="#64748b"
          >
            {lvl}
          </text>
        ))}

        {/* Surface remplie des résultats */}
        {aValeur && (
          <>
            <polygon
              points={ptsStr(polyVal)}
              fill={cFe.radarRemplissage}
              fillOpacity={0.28}
              stroke={cFe.radarContour}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            {polyVal.map((p, idx) => (
              <circle
                key={idx}
                cx={p.x.toFixed(1)}
                cy={p.y.toFixed(1)}
                r={3.2}
                fill={cFe.radarContour}
                stroke="#ffffff"
                strokeWidth={1}
              />
            ))}
          </>
        )}

        {/* Libellés des 3 sommets */}
        <text x={cx} y={Math.max(14, cy - R - 12)} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
          Ergo. ({fmt(ergonomie)})
        </text>
        <text
          x={Math.min(W - 8, polyOuter[1]!.x + 8)}
          y={polyOuter[1]!.y + 15}
          textAnchor="end"
          fontSize="11"
          fontWeight="700"
          fill="#0f172a"
        >
          Perf. ({fmt(performance)})
        </text>
        <text
          x={Math.max(8, polyOuter[2]!.x - 8)}
          y={polyOuter[2]!.y + 15}
          textAnchor="start"
          fontSize="11"
          fontWeight="700"
          fill="#0f172a"
        >
          Robu. ({fmt(robustesse)})
        </text>
      </svg>
    </div>
  );
}
