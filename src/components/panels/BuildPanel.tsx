import { ClipboardCopy, Printer, Hammer, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../../store';
import { Card, Stat } from '../ui';
import type { Computed } from '../../lib/calc';
import { buildSheet, buildSheetText, leftoverText, roleTip } from '../../lib/build';
import { printReport } from '../../lib/report';
import { fmt } from '../../lib/cut';
import { plural } from '../../lib/plural';

/**
 * Лист сборки: порядок монтажа с точным числом деталей по шагам.
 * Раскрой отвечает «что резать», этот экран — «что делать и в каком порядке».
 */
export default function BuildPanel({ c }: { c: Computed }) {
  const { project, toast } = useStore();
  const stages = buildSheet(project, c);
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(stages.map((s) => [s.key, true])));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${buildSheetText(project, c)}\n${leftoverText(project, c)}`);
      toast('Лист сборки и список обрезков скопированы — можно отправить бригаде', 'ok');
    } catch {
      toast('Браузер не дал доступ к буферу — есть PDF', 'warn');
    }
  };

  return (
    <div className="space-y-3">
      <Card
        title="Лист сборки"
        desc="Порядок работ и детали по шагам — из того же раскроя, что и ведомость"
        icon={<Hammer size={15} />}
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Деталей" value={String(c.totals.pieces)} unit="шт" tone="accent" />
          <Stat label="Досок" value={String(c.totals.lumber)} unit="шт" tone="muted" />
          <Stat label="Пиломатериал" value={fmt(c.totals.volumeWithWaste, 2)} unit="м³" tone="muted" />
        </div>
        <div className="mt-2.5 flex gap-1.5">
          <button className="btn btn-sm min-h-10 flex-1" onClick={() => void copy()}>
            <ClipboardCopy size={14} /> Бригаде
          </button>
          <button
            className="btn btn-sm min-h-10 flex-1"
            onClick={() => {
              if (!printReport(project, c)) toast('Браузер заблокировал печать', 'warn');
            }}
          >
            <Printer size={14} /> PDF
          </button>
        </div>
      </Card>

      {stages.map((s) => {
        const expanded = open[s.key] ?? true;
        return (
          <div key={s.key} className="card overflow-hidden">
            <button
              className="flex w-full items-start gap-2 px-3 py-2.5 text-left"
              onClick={() => setOpen((v) => ({ ...v, [s.key]: !expanded }))}
              aria-expanded={expanded}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-extrabold">{s.title}</span>
                <span className="mt-0.5 block text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                  {s.note}
                </span>
              </span>
              <span className="tnum shrink-0 text-right text-[11px]">
                <span className="block font-extrabold">
                  {s.pieces} {plural(s.pieces, 'деталь', 'детали', 'деталей')}
                </span>
                <span style={{ color: 'var(--text-mute)' }}>{fmt(s.volume, 2)} м³</span>
              </span>
              <ChevronDown
                size={14}
                className="mt-1 shrink-0"
                style={{ color: 'var(--text-mute)', transform: expanded ? 'rotate(180deg)' : undefined, transition: 'transform .16s' }}
              />
            </button>
            {expanded && (
              <ul className="divide-y border-t" style={{ borderColor: 'var(--border)' }}>
                {s.rows.map((r) => (
                  <li key={r.role} className="px-3 py-[7px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                        {r.role}
                        <span className="ml-1 text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
                          {r.sections}
                        </span>
                      </span>
                      <span className="tnum shrink-0 text-[11.5px] font-bold">
                        {r.count} × {(r.totalLength / 1000).toFixed(1)} м
                      </span>
                    </div>
                    {roleTip(r.role) && (
                      <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                        {roleTip(r.role)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
