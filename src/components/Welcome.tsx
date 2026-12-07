import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { ArrowRight, Clock, FolderOpen, Sparkles, Plus } from 'lucide-react';
import { money } from '../lib/cut';
import { HOUSE_TEMPLATES, templateSummary } from '../lib/templates';
import type { Project } from '../lib/types';

/** Заставка первого запуска: одна мысль, одно главное действие, готовые варианты. */
export default function Welcome({ onStart }: { onStart: (p: Project | null) => void }) {
  const { saved } = useStore();
  const [hover, setHover] = useState<string | null>(null);
  const templates = useMemo(
    () => HOUSE_TEMPLATES.filter((t) => ['bath', 'dacha', 'compact', 'long'].includes(t.id)).map((t) => ({ t, s: templateSummary(t) })),
    [],
  );

  return (
    <div className="relative z-10 min-h-full overflow-y-auto safe-b" style={{ background: 'var(--bg)' }}>
      <div className="mx-auto flex min-h-full w-full max-w-[1080px] flex-col justify-center px-5 py-10 sm:px-10 sm:py-14">
        <div className="flex items-center gap-2.5">
          <span
            className="grid h-9 w-9 place-items-center rounded-[10px] text-white"
            style={{ background: 'linear-gradient(150deg,#b79bff,#7c2ef5 60%,#4b1b96)', boxShadow: '0 10px 24px -14px #7c2ef5' }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M3 10.5 12 3l9 7.5" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.5 9.5V21h13V9.5" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
              <path d="M9.5 21v-6h5v6" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="text-[15px] font-extrabold tracking-tight">NovoStroy</span>
          <span className="text-[12px] font-semibold" style={{ color: 'var(--text-mute)' }}>
            конструктор каркасного дома
          </span>
        </div>

        <h1 className="mt-9 max-w-[620px] text-[34px] font-extrabold leading-[1.06] tracking-[-0.035em] sm:text-[52px]">
          Дом, смета и раскрой — <span style={{ color: 'var(--accent)' }}>за одну минуту</span>
        </h1>
        <p className="mt-4 max-w-[470px] text-[14.5px] leading-relaxed" style={{ color: 'var(--text-dim)' }}>
          Задайте размеры и проёмы. Модель, количество досок и листов, стоимость и документы для заказчика появятся сами.
        </p>

        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <button className="btn btn-primary" onClick={() => onStart(null)} style={{ padding: '13px 22px', fontSize: 14 }}>
            <Plus size={17} /> Создать проект
          </button>
          <button className="btn" onClick={() => onStart(HOUSE_TEMPLATES[1].make())} style={{ padding: '13px 18px', fontSize: 14 }}>
            Открыть демо <ArrowRight size={16} />
          </button>
          {saved.length > 0 ? (
            <span className="text-[12px] sm:ml-2" style={{ color: 'var(--text-mute)' }}>
              <FolderOpen size={13} className="mr-1 inline" />
              {saved.length} сохранённых проектов — в верхнем меню
            </span>
          ) : (
            <span className="text-[12px] sm:ml-2" style={{ color: 'var(--text-mute)' }}>
              Работает без регистрации, данные остаются в браузере
            </span>
          )}
        </div>

        <div className="mt-10">
          <div className="mb-2.5 flex items-baseline gap-2">
            <span className="lbl">Начать с готового</span>
            <span className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
              любой можно изменить под себя
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {templates.map(({ t, s }) => {
              const on = hover === t.id;
              return (
                <button
                  key={t.id}
                  onMouseEnter={() => setHover(t.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(t.id)}
                  onBlur={() => setHover(null)}
                  onClick={() => onStart(t.make())}
                  className="group flex flex-col items-start rounded-[14px] border p-3.5 text-left transition-all"
                  style={{
                    borderColor: on ? 'color-mix(in oklab, var(--accent) 50%, transparent)' : 'var(--border)',
                    background: on ? 'color-mix(in oklab, var(--accent) 7%, var(--panel-solid))' : 'var(--panel-solid)',
                    transform: on ? 'translateY(-2px)' : 'none',
                    boxShadow: on ? '0 18px 34px -26px var(--accent)' : 'none',
                  }}
                >
                  <span className="text-[13px] font-extrabold tracking-tight">{t.name}</span>
                  <span className="mt-0.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>
                    {t.note}
                  </span>
                  <span className="mt-3 flex w-full items-baseline justify-between">
                    <span className="tnum text-[13px] font-extrabold">{money(s.total)}</span>
                    <span className="text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
                      {s.area.toFixed(0)} м²
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
          <span className="flex items-center gap-1.5">
            <Sparkles size={12} /> Аудит конструкции и теплотехники
          </span>
          <span className="flex items-center gap-1.5">
            <Clock size={12} /> Офлайн, установка на телефон
          </span>
          <span>PDF · CSV · GLB · чертёж</span>
        </div>
      </div>
    </div>
  );
}
