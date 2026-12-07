import { ArrowRight } from 'lucide-react';
import type { TabId } from '../store';
import { ALL_SECTIONS, findSection, stepOf } from './sections';

/**
 * Заголовок панели раздела: имя, пояснение, номер шага и переход к следующему этапу.
 * Сами разделы переключаются в левом меню (или в нижнем на телефоне).
 */
export default function PanelHeader({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const section = findSection(active);
  const idx = ALL_SECTIONS.findIndex((s) => s.id === active);
  const next = ALL_SECTIONS[idx + 1];

  return (
    <div className="hidden shrink-0 border-b px-4 pb-3 pt-3.5 md:block" style={{ borderColor: 'var(--border)' }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-[15.5px] font-bold tracking-[-0.015em]">{section?.label}</h2>
          <p className="mt-0.5 text-[11.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
            {section?.hint}
          </p>
        </div>
        <span className="tnum shrink-0 pt-0.5 text-[11px] font-bold" style={{ color: 'var(--text-mute)' }}>
          {stepOf(active)} / 6
        </span>
      </div>
      {next && (
        <button
          onClick={() => onChange(next.id)}
          className="mt-2.5 inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-semibold transition-colors hover:bg-[var(--panel-2)]"
          style={{ color: 'var(--accent)' }}
        >
          Дальше: {next.label} <ArrowRight size={13} />
        </button>
      )}
    </div>
  );
}
