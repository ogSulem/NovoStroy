import type { Opening } from '../lib/types';
import type { WallFrame } from '../lib/geometry';
import { autoHeader, openingRect } from '../lib/geometry';

/** 2D elevation of a single wall with framing, openings and grid lines. */
export default function WallElevation({
  frame,
  openings,
  height,
  board,
  selected,
  onSelect,
}: {
  frame: WallFrame;
  openings: Opening[];
  height: number;
  board: { thickness: number; width: number; topStrapping: number };
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const ops = openings.filter((o) => o.wall === frame.id);
  const pad = 300;
  const vbW = frame.length + pad * 2;
  const vbH = height + pad * 2 + 420;
  const t = board.thickness;

  const studs: { x: number; cuts: [number, number][] }[] = [];
  for (let i = 0; i <= frame.sections; i++) {
    const u = i * frame.spacing;
    const cuts = ops
      .map((o) => ({ o, r: openingRect(o, frame) }))
      .filter(({ r }) => u > r.x - t / 2 && u < r.x + r.w + t / 2)
      .sort((a, b) => a.r.z - b.r.z);
    const segs: [number, number][] = [];
    let z = t;
    for (const c of cuts) {
      if (c.r.z - z > 80) segs.push([z, c.r.z - z]);
      z = Math.max(z, c.r.z + c.r.h);
    }
    if (height - t - z > 80) segs.push([z, height - t - z]);
    studs.push({ x: u, cuts: segs });
  }

  const fs = frame.length / 12;
  // подписи осей не должны наезжать друг на друга: 20 секций — это 21 цифра на 12 м,
  // на телефоне они превращались в сплошную кашу «0123456789…»
  const labelStep = Math.max(1, Math.ceil(frame.sections / 8));
  return (
    <svg viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet">
      <title>{`Стена ${frame.id}: ${frame.length} мм`}</title>
      <defs>
        <pattern id="hatch" width="8" height="8" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="8" stroke="var(--accent)" strokeWidth="2" opacity="0.35" />
        </pattern>
        <linearGradient id="glassG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a880ff" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#6a1dda" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      {/* grid lines */}
      {Array.from({ length: frame.sections + 1 }, (_, i) => (
        <g key={`g${i}`}>
          <line
            x1={i * frame.spacing}
            y1={-140}
            x2={i * frame.spacing}
            y2={-40}
            stroke="var(--text-mute)"
            strokeWidth={4}
            opacity={0.6}
          />
          {i % labelStep === 0 && (
            <text
              x={i * frame.spacing}
              y={-190}
              textAnchor="middle"
              fontSize={fs * 0.55}
              fontWeight={700}
              fill="var(--text-mute)"
              style={{ fontFamily: 'Manrope, sans-serif' }}
            >
              {i}
            </text>
          )}
        </g>
      ))}

      {/* wall body */}
      <rect x={0} y={0} width={frame.length} height={height} rx={12} fill="var(--panel-2)" opacity={0.5} />
      <rect
        x={0}
        y={0}
        width={frame.length}
        height={height}
        rx={12}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={5}
      />

      {/* bottom plate */}
      <rect x={0} y={0} width={frame.length} height={t} fill="#c8a97e" opacity={0.9} />
      {/* top strapping */}
      {Array.from({ length: Math.max(1, board.topStrapping) }, (_, i) => (
        <rect
          key={`tp${i}`}
          x={0}
          y={height - t - i * t}
          width={frame.length}
          height={t}
          fill="#c8a97e"
          opacity={0.9}
        />
      ))}

      {/* studs */}
      {studs.map((s, i) => (
        <g key={`s${i}`}>
          {s.cuts.map(([z, h], j) => (
            <rect
              key={j}
              x={s.x - t / 2}
              y={height - z - h}
              width={t}
              height={h}
              fill="#c8a97e"
              stroke="#8a6d4b"
              strokeWidth={2}
            />
          ))}
        </g>
      ))}

      {/* openings */}
      {ops.map((o) => {
        const r = openingRect(o, frame);
        const isSel = selected === o.id;
        const header = o.header > 0 ? o.header : autoHeader(r.w);
        // размер подписываем внутри створа: при узком проёме текст не должен
        // вылезать за раму и наезжать на соседние надписи
        const dim = `${Math.round(o.width)} мм`;
        const unit = 0.58; // средняя ширина знака в долях кегля
        const dimFs = Math.min(fs * 0.78, r.w / (dim.length * unit + 0.6));
        return (
          <g key={o.id} style={{ cursor: 'pointer' }} onClick={() => onSelect(isSel ? null : o.id)}>
            <rect
              x={r.x}
              y={height - r.z - r.h}
              width={r.w}
              height={r.h}
              fill="url(#glassG)"
              stroke={isSel ? 'var(--accent)' : 'var(--border-strong)'}
              strokeWidth={isSel ? 10 : 5}
              rx={4}
            />
            <rect
              x={r.x}
              y={height - r.z - r.h - header}
              width={r.w}
              height={header}
              fill="#b89a72"
              stroke="#8a6d4b"
              strokeWidth={2}
            />
            <text
              x={r.x + r.w / 2}
              y={height - r.z - r.h / 2}
              textAnchor="middle"
              fontSize={Math.min(fs * 1.0, r.w / 5.2)}
              fontWeight={800}
              fill="var(--text)"
              style={{ fontFamily: 'Manrope, sans-serif', pointerEvents: 'none' }}
            >
              {o.kind === 'window' ? 'окно' : o.kind === 'door' ? 'дверь' : 'ворота'}
            </text>
            <text
              x={r.x + r.w / 2}
              y={height - r.z - r.h * 0.26}
              textAnchor="middle"
              fontSize={dimFs}
              fontWeight={700}
              fill="var(--text-dim)"
              style={{ fontFamily: 'Manrope, sans-serif', pointerEvents: 'none' }}
            >
              {dim}
            </text>
          </g>
        );
      })}

      {/* labels A/B/C/D */}
      <text
        x={frame.length / 2}
        y={height + fs * 1.9}
        textAnchor="middle"
        fontSize={fs * 1.05}
        fontWeight={800}
        fill="var(--accent)"
        style={{ fontFamily: 'Manrope, sans-serif', letterSpacing: 2 }}
      >
        Стена {frame.id}
      </text>
      <text
        x={frame.length / 2}
        y={height + fs * 3.4}
        textAnchor="middle"
        fontSize={fs * 0.72}
        fontWeight={600}
        fill="var(--text-mute)"
        style={{ fontFamily: 'Manrope, sans-serif' }}
      >
        {frame.length} мм · {frame.sections} секций · шаг {Math.round(frame.spacing)} мм
      </text>
    </svg>
  );
}
