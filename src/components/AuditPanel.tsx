import { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, ShieldCheck, ChevronDown } from 'lucide-react';
import { audit } from '../lib/audit';
import type { Project } from '../lib/types';
import type { Computed } from '../lib/calc';

export default function AuditPanel({ project, c }: { project: Project; c: Computed }) {
  const issues = useMemo(() => audit(project, c), [project, c]);
  const [open, setOpen] = useState(false);
  const warn = issues.filter((i) => i.level === 'warn' || i.level === 'error').length;
  const info = issues.filter((i) => i.level === 'info').length;

  const tone = warn ? 'var(--warn)' : 'var(--good)';

  return (
    <div className="card overflow-hidden">
      <button
        className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Инженерный аудит"
      >
        <span
          className="grid h-9 w-9 place-items-center rounded-xl"
          style={{ background: warn ? 'color-mix(in oklab, var(--warn) 16%, transparent)' : 'color-mix(in oklab, var(--good) 16%, transparent)', color: tone }}
        >
          {warn ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-extrabold">Инженерный аудит</span>
          <span className="block text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
            {warn ? `${warn} замечаний` : 'Проверки пройдены'}
            {info ? ` · ${info} рекомендаций` : ''}
          </span>
        </span>
        <ChevronDown size={16} style={{ color: 'var(--text-mute)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>
      {open && (
        <div className="space-y-1.5 border-t px-3 py-3" style={{ borderColor: 'var(--border)' }}>
          {issues.map((i, idx) => {
            const icon =
              i.level === 'warn' ? <AlertTriangle size={12} /> : i.level === 'info' ? <Info size={12} /> : <CheckCircle2 size={12} />;
            const color = i.level === 'warn' ? 'var(--warn)' : i.level === 'info' ? 'var(--text-dim)' : 'var(--good)';
            return (
              <div key={idx} className="flex gap-2 rounded-lg px-2 py-1.5" style={{ background: 'color-mix(in oklab, var(--panel-2) 60%, transparent)' }}>
                <span className="mt-0.5" style={{ color }}>{icon}</span>
                <span>
                  <span className="block text-[11.5px] font-bold">{i.title}</span>
                  <span className="block text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                    {i.detail}
                  </span>
                  {i.fix && (
                    <span className="mt-0.5 block text-[10.5px] font-semibold" style={{ color }}>
                      → {i.fix}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
