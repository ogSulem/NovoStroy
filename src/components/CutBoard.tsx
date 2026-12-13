import { useState } from 'react';
import type { Board } from '../lib/types';

// Роли деталей: спокойная гамма одного тона, различимая и в светлой теме.
// Ярлык роли читается прямо на плате — не нужно помнить легенду.
const STAGE: Record<'walls' | 'floor' | 'roof' | 'foundation', string> = {
  walls: 'каркас',
  floor: 'перекрытие',
  roof: 'кровля',
  foundation: 'фундамент',
};

const ROLE_COLORS: Record<string, string> = {
  стойка: '#b39cff',
  'стойка проёма': '#c9b8ff',
  подоконная: '#a48bf5',
  обвязка: '#8f74f0',
  перемычка: '#7d62e6',
  подоконник: '#c2b2f8',
  угол: '#6f55d8',
  стропило: '#9d84f7',
  балка: '#8c72ec',
  конёк: '#6a4fd6',
  ригель: '#a690f2',
};

const SHORT: Record<string, string> = {
  стойка: 'стойка',
  'стойка проёма': 'проём',
  подоконная: 'подок.',
  обвязка: 'обвязка',
  перемычка: 'перем.',
  подоконник: 'подок.',
  угол: 'угол',
  стропило: 'строп.',
  балка: 'балка',
  конёк: 'конёк',
  ригель: 'ригель',
};

/** Плата раскроя: каждый отрезок подписан длиной и ролью, остаток — штриховкой. */
export default function CutBoard({ board, max }: { board: Board; max?: number }) {
  const [open, setOpen] = useState(false);
  const scale = 100 / board.stock;
  const rest = board.stock - board.used;
  const wastePct = board.stock ? (rest / board.stock) * 100 : 0;
  // раскладку считаем до рендера: мутация счётчика внутри map делает
  // отрисовку зависимой от порядка вызовов
  let acc = 0;
  const laid = board.cuts.map((c) => {
    const left = acc;
    acc += c.len * scale;
    return { cut: c, left, width: c.len * scale };
  });

  return (
    <div className="rounded-[10px]" style={{ background: 'var(--panel-2)' }}>
      <button
        className="flex w-full items-center gap-2 px-1.5 py-1"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Доска ${board.index}, ${board.stock} мм, остаток ${Math.round(rest)} мм`}
        title="Показать список деталей на доске"
      >
        <span className="tnum w-5 shrink-0 text-right text-[11px] font-semibold" style={{ color: 'var(--text-mute)' }}>
          {board.index}
        </span>
        <div
          className="relative h-6 flex-1 overflow-hidden rounded-[5px]"
          style={{ background: 'var(--panel-3)', border: '1px solid var(--border)' }}
        >
          {laid.map(({ cut, left, width: w }, i) => (
            <div
              key={i}
              title={`${cut.role} · ${Math.round(cut.len)} мм`}
              className="absolute top-0 flex h-full items-center justify-center overflow-hidden"
              style={{
                left: `${left}%`,
                width: `calc(${w}% - 1px)`,
                background: ROLE_COLORS[cut.role] ?? '#9d84f7',
                borderRight: '1px solid rgba(12,9,24,0.35)',
              }}
            >
              {w > 12 && (
                <span className="truncate px-1 text-[11px] font-bold" style={{ color: '#151025' }}>
                  {Math.round(cut.len)}
                </span>
              )}
            </div>
          ))}
          {rest > 60 && (
            <div
              className="absolute right-0 top-0 h-full"
              style={{
                width: `${rest * scale}%`,
                background:
                  'repeating-linear-gradient(45deg, transparent 0 3px, color-mix(in oklab, var(--warn) 26%, transparent) 3px 6px)',
              }}
            />
          )}
        </div>
        <span
          className="tnum w-14 shrink-0 text-right text-[11px] font-semibold"
          style={{ color: wastePct > 18 ? 'var(--warn)' : 'var(--text-dim)' }}
        >
          {Math.round(rest)} мм
        </span>
        {max && board.index > max && (
          <span className="text-[11px] font-bold" style={{ color: 'var(--warn)' }}>
            +
          </span>
        )}
      </button>

      {open && (
        <div className="space-y-1 border-t px-2 py-1.5" style={{ borderColor: 'var(--border)' }}>
          {board.cuts.length === 0 && (
            <div className="text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
              Плата пустая
            </div>
          )}
          {board.cuts.map((c, i) => (
            <div key={i} className="flex items-center gap-2 text-[11.5px]">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{ background: ROLE_COLORS[c.role] ?? '#9d84f7' }}
              />
              <span className="min-w-0 flex-1 truncate" style={{ color: 'var(--text-dim)' }}>
                {SHORT[c.role] ?? c.role}
                {c.piece?.wall && <span style={{ color: 'var(--text-mute)' }}> · стена {c.piece.wall}</span>}
                {!c.piece?.wall && c.piece?.stage && (
                  <span style={{ color: 'var(--text-mute)' }}> · {STAGE[c.piece.stage]}</span>
                )}
              </span>
              <span className="tnum font-semibold">{Math.round(c.len)} мм</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
