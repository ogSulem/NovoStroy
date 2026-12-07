import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import type { TabId } from '../store';
import { findSection, findGroupOf } from './sections';

/**
 * Панель разделов справа: заголовок раздела, короткое пояснение и chips-переключатель
 * внутри смысловой группы. Ничего лишнего — только то, что нужно сейчас.
 */
export default function Tabs({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const section = findSection(active);
  const group = findGroupOf(active);

  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[data-on="true"]');
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);

  return (
    <div className="tab-chips shrink-0 border-b px-3 pb-2.5 pt-3" style={{ borderColor: 'var(--border)' }} role="tablist" aria-label="Разделы конструктора">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-[14.5px] font-extrabold tracking-tight">{section?.label}</h2>
          <p className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-mute)' }}>
            {section?.hint}
          </p>
        </div>
        <span className="lbl shrink-0" style={{ fontSize: 10.5 }}>
          {group?.label}
        </span>
      </div>
      <div ref={ref} className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
        {group?.items.map((t) => {
          const on = active === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={on}
              data-on={on}
              onClick={() => onChange(t.id)}
              className={clsx(
                'flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-bold transition-all',
              )}
              style={{
                borderColor: on ? 'color-mix(in oklab, var(--accent) 45%, transparent)' : 'transparent',
                background: on ? 'var(--accent-soft)' : 'transparent',
                color: on ? 'var(--accent)' : 'var(--text-dim)',
              }}
            >
              {<span className="[&>svg]:h-3.5 [&>svg]:w-3.5">{t.icon}</span>}
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
