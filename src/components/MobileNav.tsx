import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Grid2x2, Search, X } from 'lucide-react';
import type { TabId } from '../store';
import { SECTIONS, findGroupOf, findSection } from './sections';

const PRIMARY: TabId[] = ['plan', 'house', 'cuts', 'estimate'];

/**
 * Нижняя навигация телефона: 4 главных раздела и «Ещё» с полным списком.
 * Показывает текущий раздел, а не безымянную иконку.
 */
export default function MobileNav({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const inPrimary = PRIMARY.includes(active);
  const current = findSection(active);
  const group = findGroupOf(active);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(t);
    };
  }, [open]);

  const go = (t: TabId) => {
    onChange(t);
    setOpen(false);
    setQ('');
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return SECTIONS;
    return SECTIONS.map((g) => ({
      ...g,
      items: g.items.filter((s) => `${s.label} ${s.hint}`.toLowerCase().includes(needle)),
    })).filter((g) => g.items.length);
  }, [q]);

  return (
    <>
      <nav className="mobile-nav no-print" aria-label="Разделы проекта">
        {PRIMARY.map((id) => {
          const s = findSection(id);
          const on = active === id;
          return (
            <button key={id} data-on={on} onClick={() => onChange(id)} aria-label={s?.label} aria-current={on ? 'page' : undefined}>
              <span className="[&>svg]:h-[19px] [&>svg]:w-[19px]">{s?.icon}</span>
              <span>{s?.label?.split(' ')[0]}</span>
            </button>
          );
        })}
        <button data-on={!inPrimary} onClick={() => setOpen(true)} aria-label="Все разделы" aria-expanded={open}>
          <span className="[&>svg]:h-[19px] [&>svg]:w-[19px]">{inPrimary ? <Grid2x2 size={19} /> : current?.icon}</span>
          <span>Ещё</span>
        </button>
      </nav>

      {open && (
        <div
          className="no-print fixed inset-0 z-[70] flex items-end"
          style={{ background: 'rgba(6,4,12,.62)', backdropFilter: 'blur(6px)' }}
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Все разделы"
        >
          <div
            className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[22px] border-t pb-[env(safe-area-inset-bottom,0px)]"
            style={{ background: 'var(--bg-soft)', borderColor: 'var(--border)', boxShadow: '0 -30px 70px -40px rgba(0,0,0,.9)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-2 h-1 w-9 rounded-full" style={{ background: 'var(--border-strong)' }} />
            <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-3">
              <div>
                <h2 className="text-[16px] font-bold tracking-[-0.015em]">Разделы</h2>
                <p className="text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
                  {current?.label} · {group?.label}
                </p>
              </div>
              <button className="btn btn-ghost btn-sm !p-2" onClick={() => setOpen(false)} aria-label="Закрыть">
                <X size={17} />
              </button>
            </div>

            <div className="px-5 pb-2">
              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-mute)' }} />
                <input
                  ref={inputRef}
                  className="field field-with-icon"
                  placeholder="Найти раздел"
                  aria-label="Найти раздел"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
              {filtered.length === 0 && (
                <p className="px-2 py-6 text-center text-[12.5px]" style={{ color: 'var(--text-mute)' }}>
                  Ничего не нашлось
                </p>
              )}
              {filtered.map((g) => (
                <div key={g.id} className="mb-2">
                  <div className="lbl px-2 py-1.5">{g.label}</div>
                  <div className="overflow-hidden rounded-[14px] border" style={{ borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}>
                    {g.items.map((s, i) => {
                      const on = active === s.id;
                      return (
                        <button
                          key={s.id}
                          data-section={s.id}
                          onClick={() => go(s.id)}
                          className="flex min-h-[52px] w-full items-center gap-3 px-3 py-3 text-left transition-colors"
                          style={{
                            borderTop: i ? '1px solid var(--border)' : 'none',
                            background: on ? 'var(--accent-soft)' : 'transparent',
                          }}
                          aria-current={on ? 'page' : undefined}
                        >
                          <span style={{ color: on ? 'var(--accent)' : 'var(--text-mute)' }} className="[&>svg]:h-[18px] [&>svg]:w-[18px]">
                            {s.icon}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-bold" style={{ color: on ? 'var(--accent)' : 'var(--text)' }}>
                              {s.label}
                            </span>
                            <span className="block truncate text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
                              {s.hint}
                            </span>
                          </span>
                          {on && <Check size={16} style={{ color: 'var(--accent)' }} />}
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
