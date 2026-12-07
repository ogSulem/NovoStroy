import { useMemo } from 'react';
import type { Computed } from '../lib/calc';
import { useStore } from '../store';
import { fmt } from '../lib/cut';

/** Чертёж плана: сетка, стены, проёмы, сваи, размеры. */
export default function PlanView({ c }: { c: Computed }) {
  const { project, set } = useStore();
  const L = project.house.lengthX;
  const W = project.house.widthY;
  const pad = 700;
  const piles = c.foundationInfo.points;
  const t = project.board.thickness;

  const openings = useMemo(
    () =>
      project.openings.map((o) => {
        const f = c.frames.find((x) => x.id === o.wall)!;
        return { o, f };
      }),
    [project.openings, c.frames],
  );

  const gridX = Array.from({ length: project.house.sectionsX + 1 }, (_, i) => (i * L) / project.house.sectionsX);
  const gridY = Array.from({ length: project.house.sectionsY + 1 }, (_, i) => (i * W) / project.house.sectionsY);

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${L + pad * 2} ${W + pad * 2}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid meet"
      onClick={() => set({ selectedOpening: null })}
    >
      <defs>
        <pattern id="gridp" width={L / project.house.sectionsX} height={W / project.house.sectionsY} patternUnits="userSpaceOnUse">
          <path
            d={`M ${L / project.house.sectionsX} 0 L 0 0 0 ${W / project.house.sectionsY}`}
            fill="none"
            stroke="var(--border)"
            strokeWidth={2}
          />
        </pattern>
      </defs>

      {/* grid */}
      <rect x={0} y={0} width={L} height={W} fill="url(#gridp)" opacity={0.8} />

      {/* walls */}
      <rect x={-t / 2} y={-t / 2} width={L + t} height={W + t} fill="none" stroke="var(--border-strong)" strokeWidth={t} />
      <rect x={0} y={0} width={L} height={W} fill="none" stroke="var(--accent)" strokeWidth={6} opacity={0.35} />

      {/* axis lines */}
      {gridX.map((x, i) => (
        <g key={`x${i}`}>
          <line x1={x} y1={-pad * 0.55} x2={x} y2={-pad * 0.25} stroke="var(--text-mute)" strokeWidth={4} />
          <circle cx={x} cy={-pad * 0.4} r={38} fill="none" stroke="var(--text-mute)" strokeWidth={4} />
          <text x={x} y={-pad * 0.4 + 16} textAnchor="middle" fontSize={52} fontWeight={700} fill="var(--text-mute)">{i + 1}</text>
        </g>
      ))}
      {gridY.map((y, i) => (
        <g key={`y${i}`}>
          <line x1={-pad * 0.55} y1={y} x2={-pad * 0.25} y2={y} stroke="var(--text-mute)" strokeWidth={4} />
          <text x={-pad * 0.4} y={y + 16} textAnchor="middle" fontSize={52} fontWeight={700} fill="var(--text-mute)">А{i + 1}</text>
        </g>
      ))}

      {/* openings */}
      {openings.map(({ o, f }) => {
        const idx = project.openings.filter((x) => x.wall === o.wall).findIndex((x) => x.id === o.id);
        const r = f.openRects[idx] ?? { x: 0, w: o.width };
        const color = o.kind === 'window' ? '#8f52ff' : '#5b21b6';
        if (o.wall === 'A' || o.wall === 'C') {
          const y = o.wall === 'A' ? 0 : W;
          return (
            <g key={o.id}>
              <line x1={r.x} y1={y} x2={r.x + r.w} y2={y} stroke={color} strokeWidth={t * 1.4} />
              <line x1={r.x} y1={y - 40} x2={r.x + r.w} y2={y - 40} stroke={color} strokeWidth={3} strokeDasharray="14 10" />
            </g>
          );
        }
        const x = o.wall === 'B' ? 0 : L;
        return (
          <g key={o.id}>
            <line x1={x} y1={r.x} x2={x} y2={r.x + r.w} stroke={color} strokeWidth={t * 1.4} />
            <line x1={x - 40} y1={r.x} x2={x - 40} y2={r.x + r.w} stroke={color} strokeWidth={3} strokeDasharray="14 10" />
          </g>
        );
      })}

      {/* piles */}
      {piles.map((p, i) => (
        <g key={`p${i}`}>
          <circle cx={p.x + L / 2} cy={p.z + W / 2} r={62} fill="none" stroke="var(--accent)" strokeWidth={12} opacity={0.85} />
          <circle cx={p.x + L / 2} cy={p.z + W / 2} r={12} fill="var(--accent)" />
        </g>
      ))}

      {/* dimensions */}
      <g>
        <line x1={0} y1={W + pad * 0.45} x2={L} y2={W + pad * 0.45} stroke="var(--accent)" strokeWidth={4} />
        <line x1={0} y1={W + pad * 0.36} x2={0} y2={W + pad * 0.54} stroke="var(--accent)" strokeWidth={4} />
        <line x1={L} y1={W + pad * 0.36} x2={L} y2={W + pad * 0.54} stroke="var(--accent)" strokeWidth={4} />
        <text x={L / 2} y={W + pad * 0.72} textAnchor="middle" fontSize={110} fontWeight={800} fill="var(--accent)">
          {L} мм
        </text>
        <line x1={L + pad * 0.45} y1={0} x2={L + pad * 0.45} y2={W} stroke="var(--accent)" strokeWidth={4} />
        <line x1={L + pad * 0.36} y1={0} x2={L + pad * 0.54} y2={0} stroke="var(--accent)" strokeWidth={4} />
        <line x1={L + pad * 0.36} y1={W} x2={L + pad * 0.54} y2={W} stroke="var(--accent)" strokeWidth={4} />
        <text
          x={L + pad * 0.72}
          y={W / 2}
          textAnchor="middle"
          fontSize={110}
          fontWeight={800}
          fill="var(--accent)"
          transform={`rotate(90 ${L + pad * 0.72} ${W / 2})`}
        >
          {W} мм
        </text>
      </g>

      {/* room info */}
      <text x={L / 2} y={W / 2 - 60} textAnchor="middle" fontSize={150} fontWeight={800} fill="var(--text)" opacity={0.9}>
        {fmt((L * W) / 1e6, 1)} м²
      </text>
      <text x={L / 2} y={W / 2 + 120} textAnchor="middle" fontSize={80} fontWeight={600} fill="var(--text-mute)">
        {fmt(c.totals.weight / 1000, 2)} т · {c.foundationInfo.piles ? `${c.foundationInfo.piles} свай` : 'без свай'}
      </text>
    </svg>
  );
}
