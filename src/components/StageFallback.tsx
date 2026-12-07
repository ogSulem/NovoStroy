import type { Project } from '../lib/types';
import type { Computed } from '../lib/calc';
import { fmt } from '../lib/cut';

/**
 * Запасная сцена: если браузер не дал WebGL, вместо пустого прямоугольника
 * показываем аксонометрическую схему дома — она всегда рисуется и полезна.
 */
export default function StageFallback({ project, c }: { project: Project; c: Computed }) {
  const { lengthX, widthY, wallHeight } = project.house;
  const W = 520;
  const H = 360;
  const px = (mm: number, scale: number) => (mm / Math.max(lengthX, widthY)) * scale;
  const L = px(lengthX, 300);
  const D = px(widthY, 150);
  const hh = px(wallHeight, 120);
  const ox = (W - L - D * 0.72) / 2;
  const oy = H * 0.66;

  const A = [ox, oy];
  const B = [ox + L, oy];
  const C = [ox + L + D * 0.72, oy - D * 0.5];
  const Dp = [ox + D * 0.72, oy - D * 0.5];
  const up = (p: number[], dy: number) => `${p[0]},${p[1] - dy}`;

  return (
    <div className="absolute inset-0 grid place-items-center overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Схема каркасного дома">
        <defs>
          <linearGradient id="sf-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity=".22" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".06" />
          </linearGradient>
        </defs>

        {/* пол */}
        <polygon points={`${A} ${B} ${C} ${Dp}`} fill="var(--panel-2)" stroke="var(--border-strong)" />

        {/* сетка стоек на длинной стене */}
        {Array.from({ length: Math.min(14, Math.max(4, Math.round(lengthX / 600))) }).map((_, i, arr) => {
          const x = ox + (L / arr.length) * i;
          return <line key={`v${i}`} x1={x} y1={oy} x2={x} y2={oy - hh} stroke="var(--border)" />;
        })}

        {/* передняя стена */}
        <polygon points={`${A} ${B} ${up(B, hh)} ${up(A, hh)}`} fill="url(#sf-wall)" stroke="var(--accent)" strokeWidth="1.4" />
        {/* боковая стена */}
        <polygon points={`${B} ${C} ${up(C, hh)} ${up(B, hh)}`} fill="url(#sf-wall)" stroke="var(--accent)" strokeWidth="1.4" opacity=".75" />
        {/* конёк/крыша */}
        <polyline points={`${up(A, hh)},${up(B, hh)},${up(C, hh)}`} fill="none" stroke="var(--accent)" strokeWidth="1.4" />
        <polyline points={`${up(Dp, hh)},${up(C, hh)}`} fill="none" stroke="var(--accent)" strokeWidth="1.4" opacity=".7" />

        {/* проёмы */}
        {project.openings.slice(0, 4).map((o, i) => {
          const ow = Math.max(18, (o.width / Math.max(lengthX, 1)) * L);
          const oh = Math.max(16, ((o.top - o.bottom) / Math.max(wallHeight, 1)) * hh);
          const x = ox + 24 + i * (ow + 18);
          return (
            <rect
              key={o.id}
              x={Math.min(x, ox + L - ow - 8)}
              y={oy - (((o.top ?? wallHeight) / Math.max(wallHeight, 1)) * hh) - 2}
              width={ow}
              height={oh}
              fill="none"
              stroke="var(--text-mute)"
              strokeWidth="1.1"
              rx="2"
            />
          );
        })}

        <text x={W / 2} y={H - 22} textAnchor="middle" fontSize="11" fill="var(--text-mute)">
          {fmt(lengthX / 1000, 2)} × {fmt(widthY / 1000, 2)} м · стойки {project.board.spacing} мм · {c.totals.studs} шт
        </text>
      </svg>
      <div
        className="absolute left-3 top-3 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
        style={{ background: 'color-mix(in oklab, var(--panel-solid) 88%, transparent)', border: '1px solid var(--border)', color: 'var(--text-mute)' }}
      >
        3D-вид недоступен в этом браузере — показана схема каркаса
      </div>
    </div>
  );
}
