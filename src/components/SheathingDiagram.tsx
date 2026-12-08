import { sheathingPieces } from '../lib/geometry';
import { plural } from '../lib/plural';
import type { WallFrame } from '../lib/geometry';
import type { SheathingConfig } from '../lib/types';

const COLORS = ['#a880ff', '#8f52ff', '#7c2ef5', '#6a1dda', '#9d7ff0'];

/**
 * Схема раскладки листов по одной стене — то, что видит монтажник.
 * Куски берутся из того же расчёта, что и раскрой, поэтому цифры совпадают со сметой.
 */
export default function SheathingDiagram({
  frame,
  height,
  cfg,
  xOffset = 0,
  gableRise = 0,
}: {
  frame: WallFrame;
  height: number;
  cfg: SheathingConfig;
  xOffset?: number;
  /** подъём фронтона: листы обрезаются по скату, а не идут прямоугольником */
  gableRise?: number;
}) {
  const pad = 300;
  const fs = frame.length / 16;
  const pieces = sheathingPieces(frame, height, cfg, { stagger: cfg.stagger, xOffset, rise: gableRise });
  const totalH = height + Math.max(0, gableRise);
  const whole = pieces.filter((p) => !p.split).length;
  // узкие обрезки выгоднее докрыть целым листом — показываем их пунктиром
  const narrow = pieces.filter((p) => Math.min(p.w, p.h) < cfg.minPiece).length;

  return (
    <svg
      viewBox={`${-pad} ${-pad - Math.max(0, gableRise)} ${frame.length + pad * 2} ${totalH + pad * 2 + 260}`}
      className="w-full"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Раскладка обшивки, стена ${frame.id}: ${pieces.length} ${plural(pieces.length, 'кусок', 'куска', 'кусков')}`}
    >
      <defs>
        <clipPath id={`wc-${frame.id}`}>
          {gableRise > 0 ? (
            <polygon
              points={`0,${height} ${frame.length},${height} ${frame.length},0 ${frame.length / 2},${-gableRise} 0,0`}
            />
          ) : (
            <rect x={0} y={0} width={frame.length} height={height} rx={8} />
          )}
        </clipPath>
      </defs>

      <g clipPath={`url(#wc-${frame.id})`}>
        <rect x={0} y={-Math.max(0, gableRise)} width={frame.length} height={totalH} fill="var(--panel-2)" />

        {pieces.map((p, i) => {
          const color = COLORS[i % COLORS.length];
          return (
            <g key={`p${i}`}>
              <rect
                x={p.x + 3}
                y={height - p.z - p.h + 3}
                width={Math.max(4, p.w - 6)}
                height={Math.max(4, p.h - 6)}
                fill={color}
                opacity={0.26}
                stroke={color}
                strokeWidth={4}
                strokeDasharray={Math.min(p.w, p.h) < cfg.minPiece ? '14 10' : undefined}
              />
              <text
                x={p.x + p.w / 2}
                y={height - p.z - p.h / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={Math.min(fs * 0.6, p.w / 4, p.h / 4)}
                fontWeight={800}
                fill="var(--text)"
                opacity={0.78}
              >
                {i + 1}
              </text>
            </g>
          );
        })}

        {gableRise > 0 && (
          <polygon
            points={`0,${height} ${frame.length},${height} ${frame.length},0 ${frame.length / 2},${-gableRise} 0,0`}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth={6}
          />
        )}

        {frame.openRects.map((o, i) => (
          <g key={`o${i}`}>
            <rect x={o.x} y={height - o.z - o.h} width={o.w} height={o.h} fill="var(--bg)" opacity={0.95} />
            <rect
              x={o.x}
              y={height - o.z - o.h}
              width={o.w}
              height={o.h}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={5}
              strokeDasharray="24 14"
            />
          </g>
        ))}

        {Array.from({ length: Math.min(60, frame.sections + 1) }, (_, i) => (
          <line
            key={`g${i}`}
            x1={(i * frame.length) / frame.sections}
            y1={0}
            x2={(i * frame.length) / frame.sections}
            y2={height}
            stroke="var(--text-mute)"
            strokeWidth={2}
            opacity={0.22}
            strokeDasharray="10 14"
          />
        ))}
      </g>

      <text x={frame.length / 2} y={height + fs * 1.6} textAnchor="middle" fontSize={fs * 0.8} fontWeight={800} fill="var(--accent)">
        Стена {frame.id} · {pieces.length} {plural(pieces.length, 'кусок', 'куска', 'кусков')}, целых {whole}
        {narrow ? `, узких ${narrow}` : ''}
      </text>
      <text x={frame.length / 2} y={height + fs * 2.5} textAnchor="middle" fontSize={fs * 0.55} fontWeight={600} fill="var(--text-mute)">
        {frame.length} мм · лист {cfg.short}×{cfg.long} {cfg.orientation === 'vertical' ? 'вертикально' : 'горизонтально'}
        {cfg.stagger ? ' · вразбежку' : ''} · обрезок &lt; {cfg.minPiece} мм — пунктиром
      </text>
    </svg>
  );
}
