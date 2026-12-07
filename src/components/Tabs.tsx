import clsx from 'clsx';
import {
  Home,
  Layers,
  PanelsTopLeft,
  Thermometer,
  Warehouse,
  Calculator,
  Scissors,
  Boxes,
  Grid2x2,
  ArrowDownToLine,
  Sparkles,
  Activity,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { TabId } from '../store';

export const TABS: { id: TabId; num: string; label: string; icon: React.ReactNode; hot?: boolean }[] = [
  { id: 'plan', num: '00', label: 'План', icon: <Grid2x2 size={13} /> },
  { id: 'house', num: '01', label: 'Дом', icon: <Home size={13} /> },
  { id: 'walls', num: '02', label: 'Стены', icon: <Layers size={13} /> },
  { id: 'sheathing', num: '03', label: 'Обшивка', icon: <PanelsTopLeft size={13} /> },
  { id: 'inner', num: '04', label: 'Внутри', icon: <Thermometer size={13} /> },
  { id: 'floor', num: '05', label: 'Пол', icon: <ArrowDownToLine size={13} /> },
  { id: 'roof', num: '06', label: 'Крыша', icon: <Warehouse size={13} /> },
  { id: 'materials', num: '07', label: 'Материалы', icon: <Boxes size={13} /> },
  { id: 'cuts', num: '08', label: 'Раскрой', icon: <Scissors size={13} /> },
  { id: 'estimate', num: '09', label: 'Смета', icon: <Calculator size={13} /> },
  { id: 'tiers', num: '10', label: 'Варианты', icon: <Sparkles size={13} />, hot: true },
  { id: 'physics', num: '11', label: 'Физика', icon: <Activity size={13} /> },
];

export default function Tabs({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[data-on="true"]');
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);
  return (
    <div
      ref={ref}
      className="tab-chips grid shrink-0 grid-cols-4 gap-1.5 border-b px-2.5 py-2.5"
      style={{ borderColor: 'var(--border)' }}
      role="tablist"
      aria-label="Разделы конструктора"
    >
      {TABS.map((t) => {
        const on = active === t.id;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={on}
            aria-label={t.label}
            data-on={on}
            onClick={() => onChange(t.id)}
            className={clsx('relative flex flex-col items-start gap-1 rounded-xl px-2 py-1.5 text-left transition-all')}
            style={{
              background: on
                ? 'linear-gradient(160deg, color-mix(in oklab, var(--accent) 24%, transparent), color-mix(in oklab, var(--accent-2) 10%, transparent))'
                : 'color-mix(in oklab, var(--panel-2) 42%, transparent)',
              border: `1px solid ${on ? 'color-mix(in oklab, var(--accent) 45%, transparent)' : 'var(--border)'}`,
              boxShadow: on ? 'inset 0 1px 0 rgba(255,255,255,.08)' : 'none',
            }}
          >
            <span className="flex w-full items-center justify-between">
              <span className="flex items-center gap-1" style={{ color: on ? 'var(--accent)' : 'var(--text-mute)' }}>
                {t.icon}
                <span className="tnum text-[9px] font-extrabold">{t.num}</span>
              </span>
              {on && <span className="h-1 w-1 rounded-full" style={{ background: 'var(--accent)' }} />}
            </span>
            <span
              className="text-[11.5px] font-bold leading-none"
              style={{ color: on ? 'var(--text)' : 'var(--text-dim)' }}
            >
              {t.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
