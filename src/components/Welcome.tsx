import { useMemo } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  FileText,
  FolderOpen,
  Layers,
  Plus,
  Ruler,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useStore } from '../store';
import { fmt, money } from '../lib/cut';
import { HOUSE_TEMPLATES, templateSummary } from '../lib/templates';
import type { Project } from '../lib/types';

const ago = (ts: number) => {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return 'только что';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  return `${Math.round(h / 24)} дн назад`;
};

export default function Welcome({ onStart }: { onStart: (p: Project | null) => void }) {
  const { saved, openSaved, deleteSaved } = useStore();
  const templates = useMemo(
    () => HOUSE_TEMPLATES.filter((t) => ['bath', 'dacha', 'compact', 'long'].includes(t.id)).map((t) => ({ t, s: templateSummary(t) })),
    [],
  );
  // герой-карточка нарисована как дом 8×8 — цифры берём у того же шаблона,
  // иначе рядом с картинкой 64 м² стояла смета бани 4×3
  const hero = templates.find((x) => x.t.id === 'compact') ?? templates[0];
  const recent = saved.slice(0, 4);

  return (
    <div className="min-h-full overflow-y-auto" style={{ background: 'var(--bg)' }}>
      <div className="mx-auto w-full max-w-[1160px] px-5 pt-6 sm:px-8 sm:pt-10">
        {/* верхняя строка продукта */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="grid h-10 w-10 place-items-center rounded-[11px] text-white"
              style={{
                background: 'linear-gradient(160deg, color-mix(in oklab, var(--accent-2) 84%, white 16%), var(--accent-2))',
                boxShadow: '0 8px 18px -12px var(--accent-2), inset 0 1px 0 rgba(255,255,255,.28)',
              }}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
                <path d="M2.6 11.2 12 3.4l9.4 7.8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M12 3.4v17.2" stroke="white" strokeWidth="1.4" strokeLinecap="round" opacity=".55" />
                <path d="M5.4 9.4v10.9M18.6 9.4v10.9" stroke="white" strokeWidth="2" strokeLinecap="round" />
                <path d="M3 20.6h18" stroke="white" strokeWidth="2" strokeLinecap="round" opacity=".8" />
              </svg>
            </span>
            <div className="leading-none">
              <div className="text-[15px] font-extrabold tracking-[-0.02em]">NovoStroy</div>
              <div className="mt-0.5 text-[11.5px] font-semibold" style={{ color: 'var(--text-mute)' }}>
                Конструктор каркасного дома
              </div>
            </div>
          </div>
          <span className="chip hidden items-center gap-1.5 sm:inline-flex">
            <ShieldCheck size={12} /> Расчёт по СП
          </span>
        </header>

        {/* главный блок */}
        <section className="mt-12 grid gap-8 lg:mt-16 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
          <div>
            <span className="chip" style={{ color: 'var(--accent)' }}>
              <Sparkles size={12} /> Расчёт, раскрой и смета в одном окне
            </span>
            <h1 className="mt-4 max-w-[620px] text-[32px] font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-[46px]">
              Каркасный дом,{' '}
              <br />
              посчитанный до последней доски
            </h1>
            <p className="mt-4 max-w-[520px] text-[14.5px] leading-relaxed" style={{ color: 'var(--text-dim)' }}>
              Задайте габариты и проёмы — модель, ведомость материалов, карта раскроя и смета обновятся сразу. Готовый комплект документов для заказчика и подрядчика.
            </p>
            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <button className="btn btn-primary" onClick={() => onStart(null)} style={{ padding: '12px 20px', fontSize: 13.5 }}>
                <Plus size={17} /> Создать проект
              </button>
              <button className="btn" onClick={() => onStart(HOUSE_TEMPLATES[1].make())} style={{ padding: '12px 18px', fontSize: 13.5 }}>
                Открыть демо-проект <ArrowRight size={16} />
              </button>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={13} /> Проверки по СП
              </span>
              <span className="flex items-center gap-1.5">
                <FileText size={13} /> PDF, Excel, DWG-совместимый 3D
              </span>
              <span>{saved.length ? `${saved.length} проектов в рабочем пространстве` : 'Без настроек и обучения'}</span>
            </div>
          </div>

          {/* превью продукта: мини-схема дома */}
          <div className="relative hidden lg:block">
            <div
              className="overflow-hidden rounded-[20px] border p-5"
              style={{ borderColor: 'var(--border)', background: 'linear-gradient(160deg, var(--panel-2), var(--panel-solid))', boxShadow: 'var(--shadow)' }}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-mute)' }}>
                <span>Демо-проект · 8 × 8 с мансардой</span>
                <span className="chip">демо</span>
              </div>
              <svg viewBox="0 0 320 190" className="mt-3 w-full" role="img" aria-label="Схема каркасного дома">
                <defs>
                  <linearGradient id="roof" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="var(--accent)" stopOpacity=".55" />
                    <stop offset="1" stopColor="var(--accent)" stopOpacity=".18" />
                  </linearGradient>
                </defs>
                <g stroke="var(--border-strong)" strokeWidth="1">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <line key={`v${i}`} x1={40 + i * 30} y1="70" x2={40 + i * 30} y2="160" />
                  ))}
                  <line x1="40" y1="70" x2="280" y2="70" />
                  <line x1="40" y1="160" x2="280" y2="160" />
                  <line x1="40" y1="115" x2="280" y2="115" />
                </g>
                <path d="M24 70 160 18l136 52" fill="url(#roof)" stroke="var(--accent)" strokeWidth="1.5" strokeLinejoin="round" />
                <g fill="var(--accent)" opacity=".9">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <rect key={`s${i}`} x={37 + i * 30} y="68" width="6" height="94" rx="1.5" />
                  ))}
                </g>
                <rect x="124" y="112" width="34" height="48" fill="none" stroke="var(--accent)" strokeWidth="1.5" rx="2" />
                <rect x="196" y="86" width="46" height="28" fill="none" stroke="var(--text-mute)" strokeWidth="1.2" rx="2" />
                <text x="160" y="182" textAnchor="middle" fontSize="10" fill="var(--text-mute)">
                  8 000 мм · шаг стоек 600 мм
                </text>
              </svg>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                {[
                  { k: 'Площадь', v: `${Math.round(hero?.s.area ?? 64)} м²` },
                  { k: 'Доска', v: `${fmt(hero?.s.volume ?? 4.8, 1)} м³` },
                  { k: 'Смета', v: money(hero?.s.total ?? 0) },
                ].map((x) => (
                  <div key={x.k} className="rounded-[10px] px-2 py-2" style={{ background: 'var(--panel-2)' }}>
                    <div className="lbl">{x.k}</div>
                    <div className="tnum mt-0.5 text-[12px] font-extrabold">{x.v}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* что внутри продукта — заполняет стартовый экран по делу, без рекламных обещаний */}
        <section className="mt-10">
          <div
            className="grid gap-px overflow-hidden rounded-[16px] border sm:grid-cols-2 lg:grid-cols-4"
            style={{ borderColor: 'var(--border)', background: 'var(--border)' }}
          >
            {[
              { icon: <Ruler size={15} />, title: 'Каркас по шагу', text: 'Стойки, лаги и стропила с проверкой сечений' },
              { icon: <Layers size={15} />, title: 'Ведомость и раскрой', text: 'Сколько досок и листов купить, как пилить с минимумом отхода' },
              { icon: <Wallet size={15} />, title: 'Смета и варианты', text: 'Себестоимость, наценка и три сценария комплектации' },
              { icon: <FileText size={15} />, title: 'Документы', text: 'PDF, Excel и 3D-модель для заказчика и подрядчика' },
            ].map((f) => (
              <div key={f.title} className="p-4" style={{ background: 'var(--panel-solid)' }}>
                <span
                  className="grid h-7 w-7 place-items-center rounded-[8px]"
                  style={{ color: 'var(--accent)', background: 'var(--accent-soft)' }}
                >
                  {f.icon}
                </span>
                <div className="mt-2.5 text-[12.5px] font-bold">{f.title}</div>
                <div className="mt-1 text-[11.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                  {f.text}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* недавние проекты */}
        {recent.length > 0 && (
          <section className="mt-9">
            <div className="mb-2.5 flex items-baseline justify-between gap-2">
              <h2 className="text-[13.5px] font-bold tracking-tight">Недавние проекты</h2>
              <span className="text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
                <FolderOpen size={12} className="mr-1 inline" />
                открываются в один клик
              </span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {recent.map((p) => (
                <div
                  key={p.id}
                  className="group relative overflow-hidden rounded-[14px] border transition-colors"
                  style={{ borderColor: 'var(--border)', background: 'var(--panel-solid)' }}
                >
                  <button className="block w-full p-3.5 text-left" onClick={() => { openSaved(p.id); onStart(null); }}>
                    <div className="truncate text-[12.5px] font-extrabold">{p.name}</div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>
                      {p.area.toFixed(0)} м² · {ago(p.updated)}
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="tnum text-[12.5px] font-extrabold">{money(p.total)}</span>
                      <ArrowUpRight size={14} style={{ color: 'var(--accent)' }} />
                    </div>
                  </button>
                  <button
                    className="absolute right-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[11px] opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                    style={{ background: 'var(--panel-2)', color: 'var(--text-mute)' }}
                    onClick={() => deleteSaved(p.id)}
                    aria-label={`Удалить ${p.name}`}
                  >
                    Удалить
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* шаблоны */}
        <section className="mt-9 pb-10">
          <div className="mb-2.5 flex items-baseline justify-between gap-2">
            <h2 className="text-[13.5px] font-bold tracking-tight">Начать с готового проекта</h2>
            <span className="text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
              параметры можно изменить в любой момент
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {templates.map(({ t, s }) => (
              <button
                key={t.id}
                onClick={() => onStart(t.make())}
                className="group flex flex-col rounded-[14px] border p-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--panel-2)]"
                style={{ borderColor: 'var(--border)', background: 'var(--panel-solid)', boxShadow: 'var(--shadow-sm)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[12.5px] font-extrabold tracking-tight">{t.name}</span>
                  <ChevronRight size={15} className="mt-0.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100" />
                </div>
                <span className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                  {t.note}
                </span>
                <span className="mt-3 flex items-baseline justify-between border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
                  <span className="tnum text-[12.5px] font-extrabold">{money(s.total)}</span>
                  <span className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                    {s.area.toFixed(0)} м²
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
