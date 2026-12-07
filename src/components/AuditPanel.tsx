import { useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Info, ShieldCheck } from 'lucide-react';
import { audit } from '../lib/audit';
import type { Project } from '../lib/types';
import type { Computed } from '../lib/calc';

/**
 * Инженерный аудит. По умолчанию — одна спокойная строка со статусом:
 * «проверки пройдены» или «N замечаний». Подробности раскрываются по клику,
 * «проверено» сворачивается в короткий список, чтобы не засорять панель.
 */
export default function AuditPanel({
  project,
  c,
  open: openProp,
  onOpenChange,
}: {
  project: Project;
  c: Computed;
  /** раскрытие можно держать снаружи (например, кнопкой в меню) */
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}) {
  const issues = useMemo(() => audit(project, c), [project, c]);
  const [openState, setOpen] = useState(false);
  const open = openProp ?? openState;
  const toggle = () => (onOpenChange ? onOpenChange(!open) : setOpen(!open));
  const problems = issues.filter((i) => i.level === 'error' || i.level === 'warn');
  const passed = issues.filter((i) => i.level === 'ok');
  const notes = issues.filter((i) => i.level === 'info');
  const bad = problems.length > 0;

  const tone = bad ? 'var(--warn)' : 'var(--good)';

  return (
    <div
      id="audit-panel"
      className="overflow-hidden rounded-[14px] border"
      style={{ borderColor: bad ? 'color-mix(in oklab, var(--warn) 32%, var(--border))' : 'var(--border)' }}
    >
      <button
        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
        onClick={toggle}
        aria-expanded={open}
        aria-label="Инженерный аудит"
      >
        <span style={{ color: tone }}>{bad ? <AlertTriangle size={15} /> : <ShieldCheck size={15} />}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-bold" style={{ color: bad ? 'var(--warn)' : 'var(--text)' }}>
            {bad ? `${problems.length} ${problems.length === 1 ? 'замечание' : 'замечания'} по конструкции` : 'Проверки пройдены'}
          </span>
          <span className="block text-[11px]" style={{ color: 'var(--text-mute)' }}>
            {bad ? 'нажмите, чтобы увидеть и исправить' : `${passed.length} проверок: шаг, утеплитель, тепло, нагрузки`}
          </span>
        </span>
        <ChevronDown size={15} style={{ color: 'var(--text-mute)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>

      {open && (
        <div className="space-y-1 border-t px-2.5 py-2.5" style={{ borderColor: 'var(--border)' }}>
          {problems.map((i, idx) => (
            <div key={`p${idx}`} className="rounded-lg px-2 py-1.5" style={{ background: 'color-mix(in oklab, var(--warn) 9%, transparent)' }}>
              <div className="flex items-start gap-2 text-[11.5px] font-bold" style={{ color: 'var(--warn)' }}>
                <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {i.title}
              </div>
              <p className="mt-0.5 pl-5 text-[11px] leading-snug" style={{ color: 'var(--text-dim)' }}>{i.detail}</p>
              {i.fix && <p className="mt-0.5 pl-5 text-[11px] font-semibold" style={{ color: 'var(--text)' }}>→ {i.fix}</p>}
            </div>
          ))}
          {passed.map((i, idx) => (
            <div key={`o${idx}`} className="flex items-center gap-2 px-2 py-0.5 text-[11px]" style={{ color: 'var(--text-dim)' }}>
              <Check size={11} style={{ color: 'var(--good)' }} /> {i.title}
            </div>
          ))}
          {notes.length > 0 && (
            <div className="mt-1 border-t pt-1.5" style={{ borderColor: 'var(--border)' }}>
              {notes.map((i, idx) => (
                <div key={`n${idx}`} className="flex items-start gap-2 px-2 py-0.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>
                  <Info size={11} className="mt-0.5 shrink-0" /> {i.title}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
