import type { Pack2DResult } from '../lib/types';

const COLORS = ['#a880ff', '#8f52ff', '#7c2ef5', '#6a1dda', '#9d7ff0', '#b493f5'];

export default function SheetLayout({ data, short, long }: { data: Pack2DResult; short: number; long: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {data.sheets.map((sheet, idx) => (
        <div
          key={sheet.index}
          className="relative overflow-hidden rounded-lg"
          style={{
            aspectRatio: `${short} / ${long}`,
            background: 'color-mix(in oklab, var(--panel-2) 92%, transparent)',
            border: '1px solid var(--border)',
          }}
        >
          <div className="absolute left-1 top-1 z-10 rounded px-1 text-[11px] font-extrabold" style={{ background: 'var(--accent)', color: '#fff' }}>
            #{sheet.index}
          </div>
          {sheet.pieces.map((p, i) => (
            <div
              key={i}
              title={`${Math.round(p.w)}×${Math.round(p.h)} · ${p.label}`}
              className="absolute flex items-center justify-center overflow-hidden"
              style={{
                left: `${(p.x / short) * 100}%`,
                top: `${(p.y / long) * 100}%`,
                width: `${(p.w / short) * 100}%`,
                height: `${(p.h / long) * 100}%`,
                background: COLORS[i % COLORS.length],
                border: '1px solid rgba(10,6,24,0.45)',
                opacity: 0.85,
              }}
            >
              <span className="truncate px-0.5 text-[11px] font-bold text-white/95">
                {Math.round(p.w)}×{Math.round(p.h)}
              </span>
            </div>
          ))}
          {idx < 0 && null}
        </div>
      ))}
      {data.large.map((p, i) => (
        <div
          key={`large${i}`}
          className="grid place-items-center rounded-lg p-2 text-center"
          style={{ background: 'color-mix(in oklab, var(--bad) 14%, transparent)', border: '1px dashed var(--bad)' }}
        >
          <span className="text-[11px] font-bold" style={{ color: 'var(--bad)' }}>
            не помещается
            <br />
            {Math.round(p.w)}×{Math.round(p.h)}
          </span>
        </div>
      ))}
    </div>
  );
}
