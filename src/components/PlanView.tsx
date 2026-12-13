import { useMemo } from 'react';
import type { Computed } from '../lib/calc';
import { useStore } from '../store';
import { fmt } from '../lib/cut';
import { plural } from '../lib/plural';

/**
 * Чертёж плана: сетка, стены, проёмы, сваи, размеры.
 * Все подписи и толщины линий считаются от габарита чертежа (K), поэтому
 * чертёж одинаково читается и на большом экране, и в узкой колонке телефона:
 * раньше размеры были заданы в миллиметрах модели и на 390 px превращались в точки.
 */
export default function PlanView({ c }: { c: Computed }) {
  const { project, set } = useStore();
  const L = project.house.lengthX;
  const W = project.house.widthY;
  const pad = Math.max(L, W) * 0.14;
  const K = L + pad * 2;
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

  const sx = project.house.sectionsX;
  const sy = project.house.sectionsY;
  const gridX = Array.from({ length: sx + 1 }, (_, i) => (i * L) / sx);
  const gridY = Array.from({ length: sy + 1 }, (_, i) => (i * W) / sy);
  // оси не должны слипаться: на длинной стене подписываем каждую вторую-третью
  const stepX = Math.max(1, Math.ceil(sx / 12));
  const stepY = Math.max(1, Math.ceil(sy / 9));
  const fs = K * 0.017;

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${K} ${W + pad * 2}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`План дома ${L} на ${W} мм, ${fmt((L * W) / 1e6, 1)} м²`}
      onClick={() => set({ selectedOpening: null })}
    >
      <defs>
        <pattern id="gridp" width={L / sx} height={W / sy} patternUnits="userSpaceOnUse">
          <path d={`M ${L / sx} 0 L 0 0 0 ${W / sy}`} fill="none" stroke="var(--border)" strokeWidth={K * 0.0012} />
        </pattern>
      </defs>

      <rect x={0} y={0} width={L} height={W} fill="url(#gridp)" opacity={0.8} />

      {/* стены и обвязка */}
      <rect x={-t / 2} y={-t / 2} width={L + t} height={W + t} fill="none" stroke="var(--border-strong)" strokeWidth={t} />
      <rect x={0} y={0} width={L} height={W} fill="none" stroke="var(--accent)" strokeWidth={K * 0.0018} opacity={0.4} />

      {/* оси X сверху, оси Y слева */}
      {gridX.map((x, i) =>
        i % stepX === 0 || i === sx ? (
          <g key={`x${i}`}>
            <line x1={x} y1={-pad * 0.52} x2={x} y2={-pad * 0.2} stroke="var(--text-mute)" strokeWidth={K * 0.0011} />
            <circle cx={x} cy={-pad * 0.36} r={fs * 0.9} fill="none" stroke="var(--text-mute)" strokeWidth={K * 0.0011} />
            <text x={x} y={-pad * 0.36} dominantBaseline="central" textAnchor="middle" fontSize={fs * 0.78} fontWeight={700} fill="var(--text-mute)">
              {i + 1}
            </text>
          </g>
        ) : null,
      )}
      {gridY.map((y, i) =>
        i % stepY === 0 || i === sy ? (
          <g key={`y${i}`}>
            <line x1={-pad * 0.52} y1={y} x2={-pad * 0.2} y2={y} stroke="var(--text-mute)" strokeWidth={K * 0.0011} />
            <text x={-pad * 0.42} y={y} dominantBaseline="central" textAnchor="middle" fontSize={fs * 0.78} fontWeight={700} fill="var(--text-mute)">
              А{i + 1}
            </text>
          </g>
        ) : null,
      )}

      {/* проёмы: сплошная линия — створ, пунктир — зона проёма */}
      {openings.map(({ o, f }) => {
        const idx = project.openings.filter((x) => x.wall === o.wall).findIndex((x) => x.id === o.id);
        const r = f.openRects[idx] ?? { x: 0, w: o.width };
        const color = o.kind === 'window' ? '#8f52ff' : '#5b21b6';
        const dash = `${K * 0.006} ${K * 0.005}`;
        if (o.wall === 'A' || o.wall === 'C') {
          const y = o.wall === 'A' ? 0 : W;
          return (
            <g key={o.id}>
              <line x1={r.x} y1={y} x2={r.x + r.w} y2={y} stroke={color} strokeWidth={t * 1.4} />
              <line x1={r.x} y1={y - pad * 0.06} x2={r.x + r.w} y2={y - pad * 0.06} stroke={color} strokeWidth={K * 0.001} strokeDasharray={dash} />
            </g>
          );
        }
        const x = o.wall === 'B' ? 0 : L;
        return (
          <g key={o.id}>
            <line x1={x} y1={r.x} x2={x} y2={r.x + r.w} stroke={color} strokeWidth={t * 1.4} />
            <line x1={x - pad * 0.06} y1={r.x} x2={x - pad * 0.06} y2={r.x + r.w} stroke={color} strokeWidth={K * 0.001} strokeDasharray={dash} />
          </g>
        );
      })}

      {/* прогон по центру и его столбики: на плане их видно до начала сборки —
          ровно то, что бригада размечает на первом этапе */}
      {(() => {
        const beam = c.members.filter((m) => m.layer === 'floor' && m.kind === 'beam');
        const cols = c.members.filter((m) => m.layer === 'floor' && m.kind === 'column');
        const pads = c.members.filter((m) => m.layer === 'floor' && m.kind === 'foundation');
        if (!beam.length && !cols.length) return null;
        return (
          <g aria-label="Прогон перекрытия">
            {beam.map((m) => {
              const alongX = m.s[0] >= m.s[2];
              const len = alongX ? m.s[0] : m.s[2];
              const x = m.c[0] + L / 2;
              const y = m.c[2] + W / 2;
              return (
                <line
                  key={m.id}
                  x1={alongX ? x - len / 2 : x}
                  y1={alongX ? y : y - len / 2}
                  x2={alongX ? x + len / 2 : x}
                  y2={alongX ? y : y + len / 2}
                  stroke="var(--accent)"
                  strokeWidth={K * 0.0035}
                  strokeDasharray={`${K * 0.012} ${K * 0.007}`}
                  opacity={0.55}
                />
              );
            })}
            {pads.map((m) => (
              <rect
                key={m.id}
                x={m.c[0] + L / 2 - m.s[0] / 2}
                y={m.c[2] + W / 2 - m.s[2] / 2}
                width={m.s[0]}
                height={m.s[2]}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={K * 0.0014}
                opacity={0.7}
              />
            ))}
            {cols.map((m) => (
              <circle key={m.id} cx={m.c[0] + L / 2} cy={m.c[2] + W / 2} r={K * 0.007} fill="var(--accent)" opacity={0.75} />
            ))}
          </g>
        );
      })()}

      {/* сваи или опоры ленты по периметру */}
      {piles.map((p, i) => (
        <g key={`p${i}`}>
          <circle cx={p.x + L / 2} cy={p.z + W / 2} r={K * 0.011} fill="none" stroke="var(--accent)" strokeWidth={K * 0.0018} opacity={0.85} />
          <circle cx={p.x + L / 2} cy={p.z + W / 2} r={K * 0.0028} fill="var(--accent)" />
        </g>
      ))}

      {/* размеры: линия с засечками, подпись под ней, а не поверх засечек */}
      <g>
        <line x1={-pad * 0.06} y1={W + pad * 0.5} x2={L + pad * 0.06} y2={W + pad * 0.5} stroke="var(--accent)" strokeWidth={K * 0.0012} />
        <line x1={0} y1={W + pad * 0.42} x2={0} y2={W + pad * 0.58} stroke="var(--accent)" strokeWidth={K * 0.0012} />
        <line x1={L} y1={W + pad * 0.42} x2={L} y2={W + pad * 0.58} stroke="var(--accent)" strokeWidth={K * 0.0012} />
        <text x={L / 2} y={W + pad * 0.82} textAnchor="middle" fontSize={K * 0.026} fontWeight={800} fill="var(--accent)">
          {L} мм
        </text>

        <line x1={L + pad * 0.5} y1={-pad * 0.06} x2={L + pad * 0.5} y2={W + pad * 0.06} stroke="var(--accent)" strokeWidth={K * 0.0012} />
        <line x1={L + pad * 0.42} y1={0} x2={L + pad * 0.58} y2={0} stroke="var(--accent)" strokeWidth={K * 0.0012} />
        <line x1={L + pad * 0.42} y1={W} x2={L + pad * 0.58} y2={W} stroke="var(--accent)" strokeWidth={K * 0.0012} />
        <text
          x={L + pad * 0.82}
          y={W / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={K * 0.026}
          fontWeight={800}
          fill="var(--accent)"
          transform={`rotate(90 ${L + pad * 0.82} ${W / 2})`}
        >
          {W} мм
        </text>
      </g>

      {/* площадь и вес */}
      <text x={L / 2} y={W / 2 - K * 0.014} textAnchor="middle" fontSize={K * 0.038} fontWeight={800} fill="var(--text)" opacity={0.92}>
        {fmt((L * W) / 1e6, 1)} м²
      </text>
      <text x={L / 2} y={W / 2 + K * 0.028} textAnchor="middle" fontSize={K * 0.019} fontWeight={600} fill="var(--text-mute)">
        {fmt(c.totals.weight / 1000, 2)} т ·{' '}
        {c.foundationInfo.piles
          ? `${c.foundationInfo.piles} ${plural(c.foundationInfo.piles, 'свая', 'сваи', 'свай')}`
          : 'без свай'}
      </text>
    </svg>
  );
}
