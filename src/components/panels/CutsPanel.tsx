import { useState } from 'react';
import { Scissors, ChevronDown, AlertTriangle, Ruler, Boxes } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Stat } from '../ui';
import type { Computed } from '../../lib/calc';
import CutBoard from '../CutBoard';
import { fmt } from '../../lib/cut';
import clsx from 'clsx';
import { plural } from '../../lib/plural';

export default function CutsPanel({ c }: { c: Computed }) {
  const { project } = useStore();
  const [open, setOpen] = useState<string | null>(c.cuts[0]?.key ?? null);

  return (
    <div className="space-y-3">
      <Card
        title="Карта раскроя"
        desc={`Склад: ${project.stockLengths.join(' / ')} мм · пропил 4 мм · минимальный отход`}
        icon={<Scissors size={15} />}
      >
        <div className="stat-grid grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Досок" value={String(c.totals.lumber)} unit="шт" tone="accent" icon={<Boxes size={11} />} />
          <Stat label="Деталей" value={String(c.totals.pieces)} unit="шт" tone="muted" />
          <Stat label="Отход" value={fmt(c.totals.wastePct, 1)} unit="%" tone={c.totals.wastePct > 18 ? 'warn' : 'good'} />
        </div>
      </Card>

      {c.cuts.map((g) => {
        const isOpen = open === g.key;
        return (
          <div key={g.key} className="card overflow-hidden">
            <button
              className="flex min-h-[56px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--panel-2)]"
              onClick={() => setOpen(isOpen ? null : g.key)}
              aria-expanded={isOpen}
              aria-label={`Раскрой ${g.section.thickness} на ${g.section.width}`}
            >
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-[11px] font-extrabold leading-[1.15] tabular-nums"
                style={{
                  color: 'var(--accent)',
                  background: 'var(--accent-soft)',
                  border: '1px solid color-mix(in oklab, var(--accent) 22%, transparent)',
                }}
              >
                {g.section.thickness}
                <br />
                {g.section.width}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-extrabold">
                  {g.section.thickness} × {g.section.width} мм
                </span>
                <span className="block text-[11px]" style={{ color: 'var(--text-mute)' }}>
                  {g.boards.length} {plural(g.boards.length, 'доска', 'доски', 'досок')} · {g.totalPieces}{' '}
                  {plural(g.totalPieces, 'деталь', 'детали', 'деталей')} · {fmt(g.volume, 2)} м³
                  {g.boards.length > 0 ? ` · ${[...new Set(g.boards.map((b) => b.stock))].sort((a, b) => a - b).join('/')} мм` : ''}
                </span>
              </span>
              <span className="tnum text-right text-[11px]">
                <span className="block font-extrabold" style={{ color: g.wastePct > 18 ? 'var(--warn)' : 'var(--good)' }}>
                  {fmt(g.wastePct, 1)}%
                </span>
                <span style={{ color: 'var(--text-mute)' }}>отход</span>
              </span>
              <ChevronDown
                size={16}
                style={{ color: 'var(--text-mute)', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}
              />
            </button>
            {isOpen && (
              <div className="space-y-2 border-t px-3.5 py-3" style={{ borderColor: 'var(--border)' }}>
                <div className="flex justify-between text-[11px] font-semibold" style={{ color: 'var(--text-mute)' }}>
                  <span>Доска по складу</span>
                  <span>остаток</span>
                </div>
                <div className="max-h-[min(52vh,420px)] space-y-1 overflow-y-auto overscroll-contain pr-1">
                  {g.boards.map((b) => (
                    <CutBoard key={b.index} board={b} />
                  ))}
                </div>
                {(g.spliced ?? []).length > 0 && (
                  <div className="rounded-xl px-2.5 py-2" style={{ background: 'var(--accent-soft)' }}>
                    <div className="mb-1 text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                      Длинномеры со стыком на стойке
                    </div>
                    {(g.spliced ?? []).map((o) => (
                      <div key={o.len} className="flex justify-between text-[11px]">
                        <span style={{ color: 'var(--text-dim)' }}>{o.role}</span>
                        <span className="tnum font-bold">
                          {o.len} мм × {o.count} {plural(o.count, 'штука', 'штуки', 'штук')} — на 2 части
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {g.overlong.length > 0 && (
                  <div className="rounded-xl px-2.5 py-2" style={{ background: 'color-mix(in oklab, var(--warn) 11%, transparent)' }}>
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold" style={{ color: 'var(--warn)' }}>
                      <AlertTriangle size={12} /> Детали длиннее доски — нужно сращивание или другая длина
                    </div>
                    {g.overlong.map((o) => (
                      <div key={o.len} className="flex justify-between text-[11px]">
                        <span>{o.role}</span>
                        <span className="tnum font-bold">{o.len} мм × {o.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Legend() {
  const items = [
    ['стойка', '#a880ff'],
    ['стойка проёма', '#c4a3ff'],
    ['обвязка', '#7c2ef5'],
    ['перемычка', '#5b21b6'],
    ['стропило', '#9d7ff0'],
    ['угол', '#4c1d95'],
  ];
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5">
      {items.map(([k, v]) => (
        <span key={k} className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-dim)' }}>
          <span className={clsx('h-2 w-2 rounded-full')} style={{ background: v }} />
          {k}
        </span>
      ))}
      <span className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-dim)' }}>
        <Ruler size={10} /> остаток заштрихован
      </span>
    </div>
  );
}
