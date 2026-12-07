import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { ArrowRight, Box, FileText, Layers, Scissors, Sparkles, Zap, Moon, Maximize } from 'lucide-react';
import { DEFAULT_PROJECT, PRESETS } from '../lib/calc';
import type { Project } from '../lib/types';
import { money } from '../lib/cut';
import { HOUSE_TEMPLATES } from '../lib/templates';
import { computeProject } from '../lib/calc';

const PRESET_HOUSES: { name: string; sub: string; patch: Partial<Project> & { meta?: string } }[] = [
  {
    name: 'Аврора 75',
    sub: '10 × 7,5 м · мансардный потенциал',
    patch: {
      name: 'Каркасный дом «Аврора»',
      house: { lengthX: 10000, widthY: 7500, sectionsX: 16, sectionsY: 12, wallHeight: 2700 },
    },
  },
  {
    name: 'Бытовка 18',
    sub: '6 × 3 м · для стройплощадки',
    patch: {
      name: 'Бытовка «Пионер»',
      house: { lengthX: 6000, widthY: 3000, sectionsX: 10, sectionsY: 5, wallHeight: 2400 },
      openings: [
        { id: 'o1', wall: 'A', kind: 'window', line: 2, bays: 2, width: 1200, bottom: 900, top: 2100, header: 0, supports: 1 },
        { id: 'o2', wall: 'A', kind: 'door', line: 6, bays: 2, width: 900, bottom: 0, top: 2050, header: 0, supports: 1 },
      ],
    },
  },
  {
    name: 'Гараж 36',
    sub: '6 × 6 м · ворота 2,5 м',
    patch: {
      name: 'Каркасный гараж',
      house: { lengthX: 6000, widthY: 6000, sectionsX: 10, sectionsY: 10, wallHeight: 2600 },
      openings: [
        { id: 'o1', wall: 'A', kind: 'gate', line: 2, bays: 5, width: 2500, bottom: 0, top: 2200, header: 0, supports: 2 },
        { id: 'o2', wall: 'C', kind: 'door', line: 7, bays: 2, width: 900, bottom: 0, top: 2050, header: 0, supports: 1 },
      ],
    },
  },
  {
    name: 'Барнхаус 120',
    sub: '14 × 8,5 м · панорамное остекление',
    patch: {
      name: 'Барнхаус «Горизонт»',
      house: { lengthX: 14000, widthY: 8500, sectionsX: 20, sectionsY: 12, wallHeight: 3200 },
      openings: [
        { id: 'o1', wall: 'A', kind: 'window', line: 1, bays: 4, width: 2500, bottom: 300, top: 2700, header: 0, supports: 2 },
        { id: 'o2', wall: 'A', kind: 'window', line: 8, bays: 4, width: 2500, bottom: 300, top: 2700, header: 0, supports: 2 },
        { id: 'o3', wall: 'A', kind: 'window', line: 15, bays: 4, width: 2500, bottom: 300, top: 2700, header: 0, supports: 2 },
      ],
      // пролёт 4,25 м: стропила выше и с ригелями
      roof: { ...DEFAULT_PROJECT.roof, slope: 22, rafterThickness: 60, rafterHeight: 240, collars: 'always' as const },
      // широкий корпус: лаги усилены, иначе пол «играет» при пролёте 4,25 м
      floor: { ...DEFAULT_PROJECT.floor, joistThickness: 60, joistHeight: 240 },
    },
  },
];

export default function Welcome({ onStart }: { onStart: (p: Project | null) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const house = useMemo(() => HOUSE_TEMPLATES[4] ?? HOUSE_TEMPLATES[0], []);
  const { saved } = useStore();

  return (
    <div className="relative z-10 min-h-full overflow-y-auto px-4 py-6 sm:px-10 sm:py-8">
      <div className="mx-auto max-w-[1120px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="grid h-12 w-12 place-items-center rounded-2xl text-white"
              style={{ background: 'linear-gradient(140deg,#a880ff,#7c2ef5 55%,#48168f)', boxShadow: '0 16px 34px -18px #7c2ef5' }}
            >
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <path d="M3 10.5 12 3l9 7.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5.5 9.5V21h13V9.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".9" />
                <path d="M9.5 21v-6h5v6" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[22px] font-extrabold tracking-tight">NovoStroy</h1>
                <span className="chip">PRO</span>
              </div>
              <p className="text-[12px]" style={{ color: 'var(--text-mute)' }}>
                Конструктор каркасного дома для строителей
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11.5px] font-semibold" style={{ color: 'var(--text-dim)' }}>
            <span className="chip">3D в реальном времени</span>
            <span className="chip">Раскрой без отхода</span>
            <span className="chip">Смета в ₽</span>
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:mt-8 lg:grid-cols-[1.05fr_.95fr]">
          <div>
            <h2 className="text-[30px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[42px]">
              Дом считается
              <br />
              <span style={{ background: 'linear-gradient(100deg,#a880ff,#7c2ef5 60%,#48168f)', WebkitBackgroundClip: 'text', color: 'transparent' }}>
                за 30 секунд
              </span>
            </h2>
            <p className="mt-3 max-w-[440px] text-[13.5px] leading-relaxed" style={{ color: 'var(--text-dim)' }}>
              Задайте габариты, проёмы и крышу — получите живую 3D-модель, карту раскроя доски и листов, спецификацию
              и смету. Всё пересчитывается на лету, без таблиц и калькулятора.
            </p>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button className="btn btn-primary w-full sm:w-auto" onClick={() => onStart(house.make())} style={{ padding: '11px 18px' }}>
                <Zap size={16} /> Открыть демо «{house.name}»
                <ArrowRight size={15} />
              </button>
              <button className="btn w-full sm:w-auto" onClick={() => onStart(null)} style={{ padding: '11px 16px' }}>
                <Box size={16} /> Новый проект с нуля
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {HOUSE_TEMPLATES.slice(0, 4).map((t) => (
                <button
                  key={t.id}
                  className="chip transition-colors hover:border-[var(--border-strong)]"
                  style={{ padding: '4px 9px', fontSize: 10.5 }}
                  onClick={() => onStart(t.make())}
                  title={t.note}
                >
                  {t.name} · {t.size}
                </button>
              ))}
            </div>

            {saved.length > 0 && (
              <div className="mt-6">
                <div className="lbl mb-1.5">Продолжить</div>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {saved.slice(0, 4).map((x) => (
                    <button
                      key={x.id}
                      onClick={() => onStart(x.project)}
                      className="flex min-w-[168px] flex-col rounded-xl border p-2.5 text-left transition-all hover:border-[var(--border-strong)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="truncate text-[12px] font-extrabold">{x.name}</span>
                      <span className="text-[10px]" style={{ color: 'var(--text-mute)' }}>
                        {x.area.toFixed(0)} м² · {money(x.total)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { icon: <Box size={14} />, t: '3D-объём', s: 'GLB / PNG' },
                { icon: <Scissors size={14} />, t: 'Раскрой', s: 'доски и листы' },
                { icon: <Layers size={14} />, t: 'Материалы', s: 'спецификация' },
                { icon: <FileText size={14} />, t: 'Смета', s: 'PDF / CSV' },
              ].map((f) => (
                <div key={f.t} className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border)' }}>
                  <span style={{ color: 'var(--accent)' }}>{f.icon}</span>
                  <div className="mt-1 text-[11.5px] font-extrabold">{f.t}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-mute)' }}>{f.s}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-2.5">
            {PRESET_HOUSES.map((h, i) => {
              const p = { ...structuredClone(DEFAULT_PROJECT), ...h.patch } as Project;
              const c = computeProject(p);
              const on = hover === i;
              return (
                <button
                  key={h.name}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => onStart(p)}
                  className="group flex items-center gap-3 rounded-2xl border p-3 text-left transition-all"
                  style={{
                    borderColor: on ? 'color-mix(in oklab, var(--accent) 55%, transparent)' : 'var(--border)',
                    background: on ? 'var(--accent-soft)' : 'color-mix(in oklab, var(--panel-solid) 60%, transparent)',
                    transform: on ? 'translateY(-1px)' : 'none',
                    boxShadow: on ? '0 18px 40px -26px var(--accent)' : 'none',
                  }}
                >
                  <span
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-[10px] font-extrabold text-white"
                    style={{ background: 'linear-gradient(150deg,#a880ff,#6a1dda)' }}
                  >
                    {Math.round(c.totals.floorArea)} м²
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-extrabold">{h.name}</span>
                    <span className="block text-[11px]" style={{ color: 'var(--text-mute)' }}>{h.sub}</span>
                    <span className="mt-1 flex gap-2 text-[10px] font-semibold" style={{ color: 'var(--text-dim)' }}>
                      <span>{c.totals.lumber} досок</span>
                      <span>·</span>
                      <span>{c.totals.sheets} листов</span>
                      <span>·</span>
                      <span style={{ color: 'var(--accent)' }}>{money(c.cost.total)}</span>
                    </span>
                  </span>
                  <ArrowRight
                    size={16}
                    style={{ color: on ? 'var(--accent)' : 'var(--text-mute)', transform: on ? 'translateX(2px)' : 'none', transition: 'all .2s' }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-8 grid gap-2.5 sm:grid-cols-3">
          {[
            { icon: <Sparkles size={15} />, t: 'Умный шаг стоек', s: 'Размеры кратны модулю — обшивка и проёмы встают без подрезки.' },
            { icon: <Maximize size={15} />, t: 'Светлая и тёмная тема', s: 'Фиолетовая палитра, режим для яркого солнца и вечерней стройки.' },
            { icon: <Moon size={15} />, t: 'Работает офлайн', s: 'Проект хранится в браузере, ссылка — с полной конфигурацией.' },
          ].map((f) => (
            <div key={f.t} className="card p-3.5">
              <span style={{ color: 'var(--accent)' }}>{f.icon}</span>
              <div className="mt-1.5 text-[12.5px] font-extrabold">{f.t}</div>
              <div className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>{f.s}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-2.5 sm:grid-cols-4">
          {[
            { t: 'Фундамент и пол', s: 'сваи, лента, УШП, прогон' },
            { t: 'Тепло и нагрузки', s: 'R-value, снег, ветер, прогиб' },
            { t: 'Варианты сметы', s: 'эконом / стандарт / премиум' },
            { t: 'Чертёж плана', s: 'оси, проёмы, сваи' },
          ].map((f) => (
            <div key={f.t} className="rounded-xl border px-2.5 py-2" style={{ borderColor: 'var(--border)' }}>
              <div className="text-[11.5px] font-extrabold">{f.t}</div>
              <div className="text-[10px]" style={{ color: 'var(--text-mute)' }}>{f.s}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2 text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
          Пресеты сечения:
          {PRESETS.map((p) => (
            <span key={p.id} className="rounded-md px-1.5 py-0.5 font-bold" style={{ background: 'var(--panel-2)' }}>
              {p.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
