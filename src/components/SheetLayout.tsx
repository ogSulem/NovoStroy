import type { Pack2DResult } from '../lib/types';

// спокойная гамма одной палитры: листы не выглядят радугой
const COLORS = ['#b39cff', '#9d84fb', '#8a6ff7', '#7a5cf0', '#6e4fe0', '#8f7bf4'];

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
          <div
            className="absolute left-1 top-1 z-10 rounded-[4px] px-1 text-[11px] font-bold"
            style={{ background: 'color-mix(in oklab, var(--accent-2) 88%, black)', color: '#fff' }}
          >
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
                border: '1px solid rgba(10,6,24,0.35)',
              }}
            >
              <span className="truncate px-0.5 text-[11px] font-bold" style={{ color: '#1a1230' }}>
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
