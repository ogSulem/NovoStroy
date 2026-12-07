import { useState } from 'react';
import { Grid2x2, Layers, Scissors, Calculator, MoreHorizontal, X } from 'lucide-react';
import { TABS } from './Tabs';
import type { TabId } from '../store';

const PRIMARY: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'plan', label: 'План', icon: <Grid2x2 size={19} /> },
  { id: 'walls', label: 'Стены', icon: <Layers size={19} /> },
  { id: 'cuts', label: 'Раскрой', icon: <Scissors size={19} /> },
  { id: 'estimate', label: 'Смета', icon: <Calculator size={19} /> },
];

/** Нижняя навигация для телефона: 4 главных раздела + все остальные в шторке. */
export default function MobileNav({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const [more, setMore] = useState(false);
  const inPrimary = PRIMARY.some((p) => p.id === active);

  return (
    <>
      <nav className="mobile-nav no-print" aria-label="Основные разделы">
        {PRIMARY.map((p) => (
          <button key={p.id} data-on={active === p.id} onClick={() => onChange(p.id)} aria-label={p.label}>
            {p.icon}
            <span>{p.label}</span>
          </button>
        ))}
        <button
          data-on={!inPrimary || more}
          onClick={() => setMore(true)}
          aria-label="Все разделы"
          aria-expanded={more}
        >
          <MoreHorizontal size={19} />
          <span>{inPrimary ? 'Ещё' : (TABS.find((t) => t.id === active)?.label ?? 'Ещё')}</span>
        </button>
      </nav>

      {more && (
        <div
          className="fixed inset-0 z-[60] no-print flex items-end"
          style={{ background: 'rgba(8,6,16,.6)', backdropFilter: 'blur(4px)' }}
          onClick={() => setMore(false)}
          role="dialog"
          aria-label="Все разделы"
        >
          <div
            className="w-full rounded-t-3xl border-t p-4 pb-[calc(18px+env(safe-area-inset-bottom,0px))]"
            style={{ background: 'var(--bg-soft)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-extrabold tracking-tight">Все разделы</h2>
              <button className="btn btn-ghost btn-sm !p-2" onClick={() => setMore(false)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {TABS.map((t) => {
                const on = active === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      onChange(t.id);
                      setMore(false);
                    }}
                    className="flex flex-col items-start gap-1.5 rounded-2xl border p-3 text-left transition-colors"
                    style={{
                      borderColor: on ? 'color-mix(in oklab, var(--accent) 45%, transparent)' : 'var(--border)',
                      background: on ? 'var(--accent-soft)' : 'var(--panel-2)',
                    }}
                  >
                    <span style={{ color: on ? 'var(--accent)' : 'var(--text-dim)' }}>{t.icon}</span>
                    <span className="text-[12px] font-bold leading-tight" style={{ color: on ? 'var(--accent)' : 'var(--text)' }}>
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
