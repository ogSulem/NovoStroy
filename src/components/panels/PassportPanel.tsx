import { useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, ClipboardCopy, Printer, FileText, ChevronDown } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Stat } from '../ui';
import type { Computed } from '../../lib/calc';
import { buildPassport, passportToText } from '../../lib/passport';
import { printReport } from '../../lib/report';
import { fmt, money } from '../../lib/cut';

/**
 * Паспорт дома: один экран, по которому можно согласовать стройку.
 * Цифры берутся из того же расчёта, что и разделы, — расхождений быть не может.
 */
export default function PassportPanel({ c }: { c: Computed }) {
  const { project, toast } = useStore();
  const doc = buildPassport(project, c);
  // открываем «Объект» и «Каркас»: остальное — по клику, чтобы панель не была стеной текста
  const [open, setOpen] = useState<Record<string, boolean>>({ object: true, frame: true, physics: true });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(passportToText(project, c));
      toast('Паспорт дома скопирован — можно вставить в письмо или мессенджер', 'ok');
    } catch {
      toast('Браузер не дал доступ к буферу — паспорт есть в PDF', 'warn');
    }
  };

  const tone = doc.checks.errors ? 'bad' : doc.checks.warns ? 'warn' : 'good';
  const Icon = doc.checks.errors ? XCircle : doc.checks.warns ? AlertTriangle : CheckCircle2;

  return (
    <div className="space-y-3">
      <Card
        title="Паспорт дома"
        desc="Что строим, из чего и сколько стоит — одной страницей"
        icon={<FileText size={15} />}
      >
        <div
          className="flex items-start gap-2.5 rounded-xl border p-3"
          style={{
            borderColor: `color-mix(in oklab, var(--${tone === 'good' ? 'good' : tone === 'warn' ? 'warn' : 'bad'}) 42%, transparent)`,
            background: `color-mix(in oklab, var(--${tone === 'good' ? 'good' : tone === 'warn' ? 'warn' : 'bad'}) 9%, transparent)`,
          }}
        >
          <Icon size={16} className="mt-0.5 shrink-0" style={{ color: `var(--${tone === 'good' ? 'good' : tone === 'warn' ? 'warn' : 'bad'})` }} />
          <div className="min-w-0">
            <div className="text-[12.5px] font-extrabold">{doc.checks.headline}</div>
            <div className="mt-0.5 text-[11.5px] leading-snug" style={{ color: 'var(--text-dim)' }}>
              {project.name || 'Без названия'} · {project.client || 'заказчик не указан'} ·{' '}
              {fmt(project.house.lengthX)} × {fmt(project.house.widthY)} мм
            </div>
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <Stat label="Итого" value={money(doc.total)} tone="accent" />
          <Stat label="За м²" value={money(doc.perM2)} tone="muted" />
        </div>

        <div className="mt-2.5 flex gap-1.5">
          <button className="btn btn-sm min-h-10 flex-1" onClick={() => void copy()}>
            <ClipboardCopy size={14} /> Скопировать текст
          </button>
          <button
            className="btn btn-sm min-h-10 flex-1"
            onClick={() => {
              if (!printReport(project, c)) toast('Браузер заблокировал печать', 'warn');
            }}
          >
            <Printer size={14} /> PDF / печать
          </button>
        </div>
      </Card>

      {doc.groups.map((g) => {
        const expanded = open[g.key] ?? false;
        return (
          <div key={g.key} className="card overflow-hidden">
            <button
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
              onClick={() => setOpen((s) => ({ ...s, [g.key]: !expanded }))}
              aria-expanded={expanded}
            >
              <span className="text-[12px] font-extrabold uppercase tracking-[0.06em]" style={{ color: 'var(--accent)' }}>
                {g.title}
              </span>
              <span className="flex items-center gap-2">
                <span className="text-[11px]" style={{ color: 'var(--text-mute)' }}>{g.rows.length}</span>
                <ChevronDown
                  size={14}
                  style={{ color: 'var(--text-mute)', transform: expanded ? 'rotate(180deg)' : undefined, transition: 'transform .16s' }}
                />
              </span>
            </button>
            {expanded && (
              <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {g.rows.map((r) => (
                  <li key={r.label} className="flex items-start justify-between gap-3 px-3 py-[7px]">
                    <span className="min-w-0 text-[12px]" style={{ color: 'var(--text-dim)' }}>
                      {r.label}
                      {r.note && (
                        <span className="mt-0.5 block text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                          {r.note}
                        </span>
                      )}
                    </span>
                    <span className="tnum shrink-0 text-right text-[12px] font-bold">{r.value}</span>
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
