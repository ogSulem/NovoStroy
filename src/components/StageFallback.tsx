import type { Project } from '../lib/types';
import type { Computed } from '../lib/calc';
import { fmt } from '../lib/cut';
import { AlertTriangle } from 'lucide-react';

/**
 * Запасная сцена: если браузер не дал WebGL, вместо пустого прямоугольника
 * показываем аксонометрическую схему дома — она всегда рисуется и полезна.
 */
export default function StageFallback({ project, c }: { project: Project; c: Computed }) {
  const { lengthX, widthY, wallHeight } = project.house;
  const W = 520;
  const H = 340;

  // аксонометрия: длинная стена вдоль X, боковая — под углом 34°
  const span = Math.max(lengthX, widthY, 1);
  const L = (lengthX / span) * 300;
  const D = (widthY / span) * 300;
  const dx = D * 0.62;
  const dy = D * 0.4;
  const hh = Math.max(56, (wallHeight / span) * 300);
  const pitch = (project.roof.slope / 45) * Math.min(56, dy + 30);
  const ox = (W - L - dx) / 2;
  const oy = H * 0.74;

  const A = [ox, oy] as const;
  const B = [ox + L, oy] as const;
  const C = [ox + L + dx, oy - dy] as const;
  const Dd = [ox + dx, oy - dy] as const;
  const up = (p: readonly number[], by: number) => `${p[0]},${p[1] - by}`;

  const studs = Math.min(16, Math.max(4, project.house.sectionsX || Math.round(lengthX / 600)));
  const openings = project.openings.slice(0, 3);

  return (
    <div className="absolute inset-0 grid place-items-center overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Схема каркасного дома с размерами">
        <defs>
          <linearGradient id="sf-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity=".24" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".07" />
          </linearGradient>
          <linearGradient id="sf-side" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity=".16" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".04" />
          </linearGradient>
        </defs>

        {/* основание */}
        <polygon points={`${A} ${B} ${C} ${Dd}`} fill="var(--panel-2)" stroke="var(--border-strong)" strokeWidth="1" />

        {/* стойки на боковой стене */}
        {Array.from({ length: Math.max(3, Math.round(studs / 3)) }).map((_, i, arr) => {
          const t = (i + 1) / (arr.length + 1);
          const x = B[0] + dx * t;
          const y = B[1] - dy * t;
          return <line key={`sb${i}`} x1={x} y1={y} x2={x} y2={y - hh} stroke="var(--border-strong)" strokeWidth=".9" opacity=".55" />;
        })}

        {/* стойки на главной стене */}
        {Array.from({ length: studs + 1 }).map((_, i) => {
          const x = A[0] + (L / studs) * i;
          return <line key={`sf${i}`} x1={x} y1={oy} x2={x} y2={oy - hh} stroke="var(--border-strong)" strokeWidth=".9" opacity=".7" />;
        })}

        {/* плоскости стен */}
        <polygon points={`${A} ${B} ${up(B, hh)} ${up(A, hh)}`} fill="url(#sf-front)" stroke="var(--accent)" strokeWidth="1.3" />
        <polygon points={`${B} ${C} ${up(C, hh)} ${up(B, hh)}`} fill="url(#sf-side)" stroke="var(--accent)" strokeWidth="1.3" opacity=".85" />

        {/* обвязки */}
        <line x1={A[0]} y1={oy - hh} x2={B[0]} y2={oy - hh} stroke="var(--accent)" strokeWidth="1.6" />
        <line x1={B[0]} y1={oy - hh} x2={C[0]} y2={oy - dy - hh} stroke="var(--accent)" strokeWidth="1.6" opacity=".8" />

        {/* двускатная крыша */}
        <polygon
          points={`${up(A, hh + pitch * 0.15)} ${up([(A[0] + B[0]) / 2, A[1]], hh + pitch)} ${up(B, hh + pitch * 0.15)} ${up(B, hh)} ${up(A, hh)}`}
          fill="var(--accent)"
          fillOpacity=".13"
          stroke="var(--accent)"
          strokeWidth="1.4"
        />
        <polyline
          points={`${up(Dd, hh + pitch * 0.15)} ${up([(Dd[0] + C[0]) / 2, C[1]], hh + pitch)} ${up(C, hh + pitch * 0.15)}`}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.3"
          opacity=".7"
        />
        <line
          x1={(A[0] + B[0]) / 2}
          y1={oy - hh - pitch}
          x2={(Dd[0] + C[0]) / 2}
          y2={oy - dy - hh - pitch}
          stroke="var(--accent)"
          strokeWidth="1.2"
          strokeDasharray="3 3"
          opacity=".6"
        />

        {/* проёмы на главной стене */}
        {openings.map((o, i) => {
          const ow = Math.max(20, Math.min(64, (o.width / span) * 300));
          const oh = Math.max(22, ((o.top - o.bottom) / Math.max(wallHeight, 1)) * hh);
          const x = A[0] + 26 + i * (ow + 26);
          const y = oy - ((o.top / Math.max(wallHeight, 1)) * hh);
          return (
            <rect
              key={o.id}
              x={Math.min(x, A[0] + L - ow - 10)}
              y={Math.max(oy - hh, y)}
              width={ow}
              height={Math.min(oh, hh - 6)}
              rx="2"
              fill="var(--panel-solid)"
              stroke="var(--accent)"
              strokeWidth="1.1"
              opacity=".9"
            />
          );
        })}

        {/* размеры */}
        <g stroke="var(--text-mute)" strokeWidth=".9" opacity=".7">
          <line x1={A[0]} y1={oy + 18} x2={B[0]} y2={oy + 18} />
          <line x1={B[0] + 14} y1={oy} x2={C[0] + 14} y2={C[1]} />
        </g>
        <text x={(A[0] + B[0]) / 2} y={oy + 33} textAnchor="middle" fontSize="11" fill="var(--text-dim)">
          {fmt(lengthX / 1000, 1)} м
        </text>

        <text x={W / 2} y={H - 16} textAnchor="middle" fontSize="11" fill="var(--text-mute)">
          {fmt(lengthX / 1000, 1)} × {fmt(widthY / 1000, 1)} м · стены {fmt(wallHeight / 1000, 2)} м · стойки {Math.round(c.frames[0]?.spacing ?? project.board.spacing)} мм · {c.totals.studs} шт
        </text>
      </svg>

      <div
        className="absolute left-3 top-3 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
        style={{ background: 'color-mix(in oklab, var(--panel-solid) 88%, transparent)', border: '1px solid var(--border)', color: 'var(--text-mute)' }}
      >
        <AlertTriangle size={12} style={{ color: 'var(--warn)' }} />
        Схема каркаса — 3D недоступно в этом браузере
      </div>
    </div>
  );
}
