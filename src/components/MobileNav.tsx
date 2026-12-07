import { useEffect, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import type { TabId } from '../store';
import { SECTIONS, findSection } from './sections';

const PRIMARY: TabId[] = ['plan', 'walls', 'cuts', 'estimate'];

/** Нижняя навигация телефона: 4 главных раздела + шторка со всеми, по группам. */
export default function MobileNav({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const [open, setOpen] = useState(false);
  const inPrimary = PRIMARY.includes(active);
  const current = findSection(active);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (t: TabId) => {
    onChange(t);
    setOpen(false);
  };

  return (
    <>
      <nav className="mobile-nav no-print" aria-label="Основные разделы">
        {PRIMARY.map((id) => {
          const s = findSection(id);
          return (
            <button key={id} data-on={active === id} onClick={() => onChange(id)} aria-label={s?.label}>
              <span className="[&>svg]:h-[19px] [&>svg]:w-[19px]">{s?.icon}</span>
              <span>{s?.label}</span>
            </button>
          );
        })}
        <button data-on={!inPrimary} onClick={() => setOpen(true)} aria-label="Все разделы" aria-expanded={open}>
          <span className="[&>svg]:h-[19px] [&>svg]:w-[19px]">{inPrimary ? <GridIcon /> : current?.icon}</span>
          <span>{inPrimary ? 'Ещё' : current?.label}</span>
        </button>
      </nav>

      {open && (
        <div
          className="no-print fixed inset-0 z-[60] flex items-end"
          style={{ background: 'rgba(6,4,12,.66)', backdropFilter: 'blur(8px)' }}
          onClick={() => setOpen(false)}
          role="dialog"
          aria-label="Все разделы"
        >
          <div
            className="max-h-[86dvh] w-full overflow-y-auto rounded-t-[22px] border-t p-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))]"
            style={{ background: 'var(--bg-soft)', borderColor: 'var(--border-strong)', boxShadow: '0 -24px 60px -30px rgba(0,0,0,.9)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full" style={{ background: 'var(--border-strong)' }} />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-extrabold tracking-tight">Все разделы</h2>
              <button className="btn btn-ghost btn-sm !p-2" onClick={() => setOpen(false)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-4">
              {SECTIONS.map((g) => (
                <div key={g.id}>
                  <div className="lbl mb-1.5">{g.label}</div>
                  <div className="overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border)' }}>
                    {g.items.map((s, i) => {
                      const on = active === s.id;
                      return (
                        <button
                          key={s.id}
                          onClick={() => go(s.id)}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors"
                          style={{
                            borderTop: i ? '1px solid var(--border)' : 'none',
                            background: on ? 'var(--accent-soft)' : 'transparent',
                          }}
                        >
                          <span
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                            style={{ background: on ? 'var(--accent)' : 'var(--panel-2)', color: on ? '#fff' : 'var(--text-dim)' }}
                          >
                            <span className="[&>svg]:h-4 [&>svg]:w-4">{s.icon}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-bold" style={{ color: on ? 'var(--accent)' : 'var(--text)' }}>
                              {s.label}
                            </span>
                            <span className="block truncate text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
                              {s.hint}
                            </span>
                          </span>
                          {on && <ChevronRight size={15} style={{ color: 'var(--accent)' }} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function GridIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}
