import type { Board } from '../lib/types';

const ROLE_COLORS: Record<string, string> = {
  стойка: '#a880ff',
  'стойка проёма': '#c4a3ff',
  подоконная: '#8f6be8',
  обвязка: '#7c2ef5',
  перемычка: '#5b21b6',
  подоконник: '#b493f5',
  угол: '#4c1d95',
  стропило: '#9d7ff0',
  балка: '#7f5fd6',
  конёк: '#3b128a',
  ригель: '#8a63dd',
};

export default function CutBoard({ board, max }: { board: Board; max?: number }) {
  const scale = 100 / board.stock;
  let x = 0;
  return (
    <div className="flex items-center gap-2">
      <span className="tnum w-6 shrink-0 text-right text-[10.5px] font-bold" style={{ color: 'var(--text-mute)' }}>
        {board.index}
      </span>
      <div
        className="relative h-6 flex-1 overflow-hidden rounded-[5px]"
        style={{ background: 'color-mix(in oklab, var(--panel-2) 90%, transparent)', border: '1px solid var(--border)' }}
      >
        {board.cuts.map((c, i) => {
          const w = c.len * scale;
          const el = (
            <div
              key={i}
              title={`${c.role} · ${c.len} мм`}
              className="group absolute top-0 h-full"
              style={{
                left: `${x}%`,
                width: `calc(${w}% - 1px)`,
                background: ROLE_COLORS[c.role] ?? '#8f52ff',
                opacity: 0.92,
              }}
            >
              {w > 6 && (
                <span className="absolute inset-0 flex items-center justify-center truncate px-1 text-[9px] font-bold text-white/90">
                  {Math.round(c.len)}
                </span>
              )}
            </div>
          );
          x += w;
          return el;
        })}
        {board.stock - board.used > 60 && (
          <div
            className="absolute right-0 top-0 h-full"
            style={{
              width: `${(board.stock - board.used) * scale}%`,
              background:
                'repeating-linear-gradient(45deg, transparent 0 3px, color-mix(in oklab, var(--bad) 22%, transparent) 3px 6px)',
            }}
          />
        )}
      </div>
      <span className="tnum w-14 shrink-0 text-[10.5px] font-bold" style={{ color: 'var(--text-mute)' }}>
        {Math.round((board.stock - board.used) / 10) / 100} м
      </span>
      {max && board.index > max && (
        <span className="text-[9px] font-bold" style={{ color: 'var(--warn)' }}>
          +
        </span>
      )}
    </div>
  );
}
