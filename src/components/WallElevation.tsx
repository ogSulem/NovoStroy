import type { Opening } from '../lib/types';
import type { WallFrame } from '../lib/geometry';
import { autoHeader, openingRect, tooCloseToOpening } from '../lib/geometry';

/** 2D elevation of a single wall with framing, openings and grid lines. */
export default function WallElevation({
  frame,
  openings,
  height,
  board,
  selected,
  onSelect,
  gableRise = 0,
}: {
  frame: WallFrame;
  openings: Opening[];
  height: number;
  board: { thickness: number; width: number; topStrapping: number; corner?: 'stack' | 'flush' };
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** подъём фронтона над стеной, мм: торцевые стены — треугольник под скатами */
  gableRise?: number;
}) {
  const ops = openings.filter((o) => o.wall === frame.id);
  const pad = 300;
  const vbW = frame.length + pad * 2;
  const fs0 = frame.length / 12;
  // подписи под стеной (название, длина, число секций) стоят на 3,4·fs ниже
  // верхней обвязки: если viewBox кончается раньше, они обрезаются
  const labelBottom = height + fs0 * 3.6;
  // фронтон уходит ВВЕРХ от стены: в SVG ось Y смотрит вниз, поэтому вершина — при y = −rise
  // над коньком ещё нужна полоса под номера осей, иначе цифры срезает рамка
  const topPad = Math.max(pad, frame.length / 12 * 1.5);
  const vbY = -topPad - gableRise;
  const vbH = labelBottom + pad - vbY;
  const t = board.thickness;
  const straps = Math.max(1, board.topStrapping);
  /** толщина обвязки окна на развёртке, мм (как в 3D) */
  const FW = 40;
  // верхняя грань, до которой стоят стойки: у фронтона она наклонная
  const rakeTop = (u: number) =>
    gableRise > 0 ? height + gableRise * (1 - Math.abs((2 * u) / frame.length - 1)) - t : height - t * straps;

  // Развёртка обязана совпадать с 3D-каркасом один к одному: доска, которую
  // видят на чертеже, — это ровно та доска, что попадёт в раскрой.
  //   • крайние линии сетки — углы (там доска угла);
  //   • стойка проёма стоит снаружи проёма на расстоянии t/2 от его края;
  //   • опоры проёма — добавленные при сборке (усиление, подоконные доборы);
  //   • всё остальное — стойки по линиям сетки с нарезкой по проёмам.
  const openingsRects = ops.map((o) => ({ o, r: openingRect(o, frame) }));
  const studs: { x: number; cuts: [number, number][]; corner?: boolean }[] = [];
  // 1. угловые — столько досок, сколько их стоит в 3D: на продольных стенах
  //    (A, C) угол собран из двух досок, на поперечных (B, D) — из одной.
  //    Раньше на развёртке у каждого угла была одна доска, и чертёж «не
  //    сходился» с раскроем на две доски на дом.
  const cornerBoards = board.corner === 'flush' ? 1 : frame.id === 'A' || frame.id === 'C' ? 2 : 1;
  // каждая стена отдаёт свой угол только с одной стороны (A и D — с начала,
  // B и C — с конца): так в сборке, иначе на одном углу стояли бы доски
  // двух стен в одном месте
  const atStart = frame.id === 'A' || frame.id === 'D';
  for (let k = 0; k < cornerBoards; k++) {
    const u = atStart ? t / 2 + k * t : frame.length - t / 2 - k * t;
    const top = Math.min(rakeTop(u), gableRise > 0 ? height + gableRise - 200 : Infinity);
    if (top - t > 80) studs.push({ x: u, cuts: [[t, top - t]], corner: true });
  }
  // 2. стойки проёма (по краям) и подоконные доборы — как в сборке
  for (const { o, r } of openingsRects) {
    const header = o.header > 0 ? o.header : autoHeader(r.w);
    for (const edge of [-1, 1]) {
      const u = edge < 0 ? r.x - t / 2 : r.x + r.w + t / 2;
      if (u <= t || u >= frame.length - t) continue;
      studs.push({ x: u, cuts: [[t, height - t * straps - t]] });
    }
    if (o.kind === 'window') {
      const posts: number[] = [];
      for (let i = 1; i < frame.sections; i++) {
        const u = i * frame.spacing;
        if (u > r.x + t && u < r.x + r.w - t) posts.push(u);
      }
      const xs = [r.x, ...posts, r.x + r.w];
      const used = new Set(posts.map((u) => Math.round(u)));
      for (let i = 1; i < xs.length; i++) {
        const gap = xs[i] - xs[i - 1];
        const need = Math.ceil(gap / 700) - 1;
        for (let k = 1; k <= need; k++) {
          const u = Math.round((xs[i - 1] + (gap * k) / (need + 1)) / 5) * 5;
          if (used.has(u) || u < r.x + t || u > r.x + r.w - t) continue;
          used.add(u);
          if (r.z - t > 80) studs.push({ x: u, cuts: [[t, r.z - t]] });
        }
      }
    }
    void header;
  }
  // 3. стойки по линиям сетки
  for (let i = 1; i < frame.sections; i++) {
    const u = i * frame.spacing;
    // та же отбраковка, что в сборке: у края проёма стоит стойка проёма,
    // и доска в 200 мм от неё — лишняя (в 3D это «частокол» под окном)
    if (openingsRects.some(({ r }) => u > r.x - 1 && u < r.x + r.w + 1 && tooCloseToOpening(u, [r], t))) continue;
    const cuts = openingsRects
      .filter(({ r }) => u > r.x - t / 2 && u < r.x + r.w + t / 2)
      .sort((a, b) => a.r.z - b.r.z);
    const segs: [number, number][] = [];
    let z = t;
    for (const c of cuts) {
      if (c.r.z - z > 80) segs.push([z, c.r.z - z]);
      const hdr = c.o.header > 0 ? c.o.header : autoHeader(c.r.w);
      z = Math.max(z, c.r.z + c.r.h + hdr);
    }
    const top = Math.min(rakeTop(u), gableRise > 0 ? height + gableRise - 200 : Infinity);
    const rest = top - t * (gableRise > 0 ? 0 : straps) - z;
    if (rest > 80) segs.push([z, rest]);
    if (segs.length) studs.push({ x: u, cuts: segs });
  }

  const fs = fs0;
  // подписи осей не должны наезжать друг на друга: 20 секций — это 21 цифра на 12 м,
  // на телефоне они превращались в сплошную кашу «0123456789…»
  const labelStep = Math.max(1, Math.ceil(frame.sections / 8));
  return (
    <svg viewBox={`${-pad} ${vbY} ${vbW} ${vbH}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet">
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
            y1={-gableRise - frame.length / 12 * 0.5}
            x2={i * frame.spacing}
            y2={-gableRise - frame.length / 12 * 0.18}
            stroke="var(--text-mute)"
            strokeWidth={4}
            opacity={0.6}
          />
          {i % labelStep === 0 && (
            <text
              x={i * frame.spacing}
              y={-gableRise - frame.length / 12 * 0.72}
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

      {/* wall body: у фронтона контур с треугольником, иначе стена «обрезана» */}
      {gableRise > 0 ? (
        <polygon
          points={`0,${height} ${frame.length},${height} ${frame.length},0 ${frame.length / 2},${-gableRise} 0,0`}
          fill="var(--panel-2)"
          opacity={0.5}
        />
      ) : (
        <rect x={0} y={0} width={frame.length} height={height} rx={12} fill="var(--panel-2)" opacity={0.5} />
      )}
      <polygon
        points={
          gableRise > 0
            ? `0,${height} ${frame.length},${height} ${frame.length},0 ${frame.length / 2},${-gableRise} 0,0`
            : `0,0 ${frame.length},0 ${frame.length},${height} 0,${height}`
        }
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={5}
      />

      {/* наклонные обвязки фронтона по обоим скатам: поворот вокруг нижнего угла */}
      {gableRise > 0 &&
        [-1, 1].map((side) => {
          const x1 = side < 0 ? 0 : frame.length;
          const x2 = frame.length / 2;
          const len = Math.hypot(x2 - x1, gableRise);
          const ang = (Math.atan2(-gableRise, x2 - x1) * 180) / Math.PI;
          return (
            <rect
              key={`rk${side}`}
              x={x1}
              y={t}
              width={len}
              height={t}
              fill="#c8a97e"
              opacity={0.9}
              transform={`rotate(${ang} ${x1} ${t})`}
            />
          );
        })}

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
              fill={s.corner ? '#d9bd92' : '#c8a97e'}
              stroke={s.corner ? '#7a5c3c' : '#8a6d4b'}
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
            {/* стекло внутри обвязки, а не от края до края: окно читается окном */}
            <rect
              x={r.x + FW}
              y={height - r.z - r.h + FW}
              width={Math.max(20, r.w - FW * 2)}
              height={Math.max(20, r.h - FW * 2)}
              fill={o.kind === 'window' ? 'url(#glassG)' : '#8a6a48'}
              opacity={o.kind === 'window' ? 1 : 0.9}
              stroke={isSel ? 'var(--accent)' : 'var(--border-strong)'}
              strokeWidth={isSel ? 8 : 3}
              rx={3}
            />
            {/* обвязка проёма: косяки, подоконник и верхняя планка */}
            <rect
              x={r.x}
              y={height - r.z - r.h}
              width={r.w}
              height={r.h}
              fill="none"
              stroke={isSel ? 'var(--accent)' : '#8a6d4b'}
              strokeWidth={FW * 2}
            />
            {/* импост: у широких окон створка делится — как в 3D */}
            {o.kind === 'window' && r.w > 1100 && (
              <line
                x1={r.x + r.w / 2}
                y1={height - r.z - r.h + FW}
                x2={r.x + r.w / 2}
                y2={height - r.z - FW}
                stroke="#8a6d4b"
                strokeWidth={FW * 1.4}
              />
            )}
            {/* ручка двери — мелкая деталь, по которой дверь узнаётся сразу */}
            {o.kind !== 'window' && (
              <circle cx={r.x + r.w - FW * 1.6} cy={height - r.z - r.h / 2} r={FW * 0.5} fill="#d9bd92" />
            )}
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
