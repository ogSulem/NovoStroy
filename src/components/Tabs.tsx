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
} from 'lucide-react';
import type { TabId } from '../store';

export const TABS: { id: TabId; num: string; label: string; icon: React.ReactNode }[] = [
  { id: 'house', num: '01', label: 'Дом', icon: <Home size={14} /> },
  { id: 'walls', num: '02', label: 'Стены', icon: <Layers size={14} /> },
  { id: 'sheathing', num: '03', label: 'Обшивка', icon: <PanelsTopLeft size={14} /> },
  { id: 'inner', num: '04', label: 'Внутри', icon: <Thermometer size={14} /> },
  { id: 'roof', num: '05', label: 'Крыша', icon: <Warehouse size={14} /> },
  { id: 'materials', num: '06', label: 'Материалы', icon: <Boxes size={14} /> },
  { id: 'cuts', num: '07', label: 'Раскрой', icon: <Scissors size={14} /> },
  { id: 'estimate', num: '08', label: 'Смета', icon: <Calculator size={14} /> },
];

export default function Tabs({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  return (
    <div
      className="no-scrollbar flex shrink-0 gap-1 overflow-x-auto border-b px-2 py-2"
      style={{ borderColor: 'var(--border)' }}
    >
      {TABS.map((t) => {
        const on = active === t.id;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={clsx(
              'group relative flex min-w-[74px] flex-col items-start gap-0.5 rounded-xl px-2.5 py-2 text-left transition-all',
            )}
            style={{
              background: on ? 'linear-gradient(160deg, color-mix(in oklab, var(--accent) 22%, transparent), color-mix(in oklab, var(--accent-2) 12%, transparent))' : 'transparent',
              border: `1px solid ${on ? 'color-mix(in oklab, var(--accent) 42%, transparent)' : 'transparent'}`,
              boxShadow: on ? 'inset 0 1px 0 rgba(255,255,255,.08)' : 'none',
            }}
          >
            <span className="flex items-center gap-1.5">
              <span
                className="tnum text-[9.5px] font-extrabold"
                style={{ color: on ? 'var(--accent)' : 'var(--text-mute)' }}
              >
                {t.num}
              </span>
              <span style={{ color: on ? 'var(--accent)' : 'var(--text-mute)' }}>{t.icon}</span>
            </span>
            <span
              className="text-[12px] font-bold leading-tight"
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
