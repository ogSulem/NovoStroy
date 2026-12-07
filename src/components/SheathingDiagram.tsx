import type { WallFrame } from '../lib/geometry';
import type { SheathingConfig } from '../lib/types';

const COLORS = ['#a880ff', '#8f52ff', '#7c2ef5', '#6a1dda', '#9d7ff0'];

/** Схема раскладки листов по одной стене — то, что видит монтажник. */
export default function SheathingDiagram({
  frame,
  height,
  cfg,
}: {
  frame: WallFrame;
  height: number;
  cfg: SheathingConfig;
}) {
  const vertical = cfg.orientation === 'vertical';
  const colW = Math.min(vertical ? cfg.short : cfg.long, frame.length);
  const rowH = Math.min(vertical ? cfg.long : cfg.short, height);
  const cols = Math.max(1, Math.ceil(frame.length / colW - 1e-6));
  const rows = Math.max(1, Math.ceil(height / rowH - 1e-6));
  const pad = 300;
  const fs = frame.length / 14;

  const cuts = new Set<number>();
  for (let c = 1; c < cols; c++) cuts.add(c * colW);
  for (const o of frame.openRects) {
    cuts.add(o.x);
    cuts.add(o.x + o.w);
  }

  let n = 0;

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${frame.length + pad * 2} ${height + pad * 2 + 220}`}
      className="w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <clipPath id={`wc-${frame.id}`}>
          <rect x={0} y={0} width={frame.length} height={height} rx={8} />
        </clipPath>
      </defs>

      <g clipPath={`url(#wc-${frame.id})`}>
        <rect x={0} y={0} width={frame.length} height={height} fill="var(--panel-2)" />
        {Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (_, col) => {
            const x = col * colW;
            const y = r * rowH;
            const w = Math.min(colW, frame.length - x);
            const h = Math.min(rowH, height - y);
            n++;
            return (
              <g key={`s${col}-${r}`}>
                <rect
                  x={x + 3}
                  y={y + 3}
                  width={w - 6}
                  height={h - 6}
                  fill={COLORS[(col + r) % COLORS.length]}
                  opacity={0.3}
                  stroke={COLORS[(col + r) % COLORS.length]}
                  strokeWidth={4}
                />
                <text
                  x={x + w / 2}
                  y={y + h / 2}
                  textAnchor="middle"
                  fontSize={Math.min(fs * 0.55, w / 4, h / 4)}
                  fontWeight={800}
                  fill="var(--text)"
                  opacity={0.75}
                >
                  {n}
                </text>
              </g>
            );
          }),
        )}

        {[...cuts].map((x, i) => (
          <line key={`v${i}`} x1={x} y1={0} x2={x} y2={height} stroke="var(--accent)" strokeWidth={5} opacity={0.8} />
        ))}

        {[]}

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

        {Array.from({ length: Math.min(48, frame.sections + 1) }, (_, i) => (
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

      <text
        x={frame.length / 2}
        y={height + fs * 1.5}
        textAnchor="middle"
        fontSize={fs * 0.8}
        fontWeight={800}
        fill="var(--accent)"
      >
        Стена {frame.id} · {cols} × {rows} = {cols * rows} листов
      </text>
      <text
        x={frame.length / 2}
        y={height + fs * 2.4}
        textAnchor="middle"
        fontSize={fs * 0.55}
        fontWeight={600}
        fill="var(--text-mute)"
      >
        {frame.length} мм · лист {cfg.short}×{cfg.long} {cfg.orientation === 'vertical' ? 'вертикально' : 'горизонтально'}
      </text>
    </svg>
  );
}
