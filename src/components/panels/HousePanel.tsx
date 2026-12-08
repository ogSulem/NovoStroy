import { ArrowLeftRight, Boxes, Ruler, SquareDashed, Table2 } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Divider, NumField, Select, Stat, Slider } from '../ui';
import { PRESETS } from '../../lib/calc';
import type { Computed } from '../../lib/calc';
import { fmt } from '../../lib/cut';

export default function HousePanel({ c }: { c: Computed }) {
  const { project, patch, setProject } = useStore();
  const h = project.house;
  const board = project.board;
  const outer = (h.lengthX * h.widthY) / 1e6;
  const inner = ((h.lengthX - board.width * 2) * (h.widthY - board.width * 2)) / 1e6;
  const perimeter = (h.lengthX + h.widthY) * 2;

  /** держим габарит кратным шагу: секции пересчитываются, а не «плывут» */
  const setLength = (v: number) => {
    const sections = board.autoSpacing
      ? Math.round(v / Math.max(200, board.spacing))
      : h.sectionsX;
    const snapped = Math.round(v / 100) * 100;
    setProject((p) => {
      p.house.lengthX = snapped;
      if (board.autoSpacing && sections !== h.sectionsX) p.house.sectionsX = Math.max(1, sections || h.sectionsX);
    });
  };

  return (
    <div className="space-y-3">
      <Card
        title="Габариты дома"
        desc="По осям обвязки; секции и шаг считаются сами"
        icon={<Ruler size={15} />}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <NumField
            label="Длина по X, мм"
            value={h.lengthX}
            min={2000}
            max={30000}
            step={100}
            onNum={setLength}
          />
          <NumField
            label="Секций по X"
            value={h.sectionsX}
            min={1}
            max={80}
            // при автоматическом шаге секции и шаг связаны: правка одной цифры
            // иначе оставляла шаг от прежней сетки и на стене появлялся «рваный» ряд
            onNum={(v) =>
              setProject((p) => {
                p.house.sectionsX = Math.round(v);
                if (p.board.autoSpacing) p.board.spacing = Math.round(p.house.lengthX / Math.max(1, p.house.sectionsX));
              })
            }
          />
          <NumField
            label="Ширина по Y, мм"
            value={h.widthY}
            min={2000}
            max={30000}
            step={100}
            onNum={(v) => {
              // ширина тоже держит шаг: иначе секции по Y остаются от прежней стены
              const snapped = Math.round(v / 100) * 100;
              setProject((p) => {
                p.house.widthY = snapped;
                if (p.board.autoSpacing) p.house.sectionsY = Math.max(1, Math.round(snapped / Math.max(200, p.board.spacing)));
              });
            }}
          />
          <NumField
            label="Секций по Y"
            value={h.sectionsY}
            min={1}
            max={80}
            onNum={(v) =>
              setProject((p) => {
                p.house.sectionsY = Math.round(v);
                if (p.board.autoSpacing) p.board.spacing = Math.round(p.house.widthY / Math.max(1, p.house.sectionsY));
              })
            }
          />
          <NumField
            label="Высота стен, мм"
            value={h.wallHeight}
            min={2000}
            max={5000}
            step={50}
            onNum={(v) => setProject((p) => void (p.house.wallHeight = Math.round(v / 10) * 10))}
          />
          <NumField
            label="Верхняя обвязка, шт"
            value={board.topStrapping}
            min={1}
            max={3}
            onNum={(v) => patch('board', { topStrapping: Math.round(v) })}
          />
        </div>

        <div className="stat-grid mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Снаружи" value={fmt(outer, 2)} unit="м²" tone="accent" icon={<SquareDashed size={11} />} />
          <Stat label="Внутри" value={fmt(inner, 2)} unit="м²" tone="muted" />
          <Stat label="Периметр" value={fmt(perimeter / 1000, 1)} unit="м" tone="muted" />
        </div>
      </Card>

      <Card title="Готовый каркас" desc="Доска, шаг и сечение одним выбором" icon={<Table2 size={15} />}>
        <div className="grid gap-1.5">
          {PRESETS.map((p) => {
            const on = board.thickness === p.t && board.width === p.w;
            return (
              <button
                key={p.id}
                onClick={() =>
                  setProject((proj) => {
                    proj.board.thickness = p.t;
                    proj.board.width = p.w;
                    proj.board.spacing = p.spacing;
                    proj.roof.rafterThickness = p.t;
                    proj.roof.rafterHeight = p.w;
                    proj.roof.joistThickness = p.t;
                    proj.roof.joistHeight = p.w;
                  })
                }
                className="flex min-h-[56px] items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors hover:bg-[var(--panel-2)]"
                style={{
                  borderColor: on ? 'color-mix(in oklab, var(--accent) 55%, transparent)' : 'var(--border)',
                  background: on ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <span
                  className="grid h-8 w-8 place-items-center rounded-lg text-[11px] font-extrabold"
                  style={{ background: on ? 'var(--accent)' : 'var(--panel-2)', color: on ? '#fff' : 'var(--text-dim)' }}
                >
                  {p.t}×{p.w}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-bold">{p.name}</span>
                  <span className="block text-[11px]" style={{ color: 'var(--text-mute)' }}>
                    {p.note}
                  </span>
                </span>
                {on && <span className="chip">выбран</span>}
              </button>
            );
          })}
        </div>
      </Card>

      <Card title="Сечение и шаг" desc="Шаг — между осями стоек; размеры дома кратны шагу" icon={<Boxes size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          <NumField label="Толщина, мм" value={board.thickness} min={36} max={100} onNum={(v) => patch('board', { thickness: v })} />
          <NumField label="Ширина, мм" value={board.width} min={90} max={300} onNum={(v) => patch('board', { width: v })} />
        </div>
        <div className="mt-2.5">
          <Select
            label="Шаг стоек"
            value={board.autoSpacing ? 'auto' : 'manual'}
            onChange={(v) => patch('board', { autoSpacing: v === 'auto' })}
            options={[
              { value: 'auto', label: `Авто по секциям — ${Math.round(h.lengthX / Math.max(1, h.sectionsX))} мм` },
              { value: 'manual', label: 'Задать вручную' },
            ]}
          />
        </div>
        {!board.autoSpacing && (
          <div className="mt-2.5">
            <Slider
              label="Шаг, мм"
              value={board.spacing}
              min={300}
              max={1200}
              step={5}
              onChange={(v) => patch('board', { spacing: v })}
              format={(v) => `${v} мм`}
            />
          </div>
        )}

        <Divider label="раскрой" />
        <div className="grid grid-cols-2 gap-2.5">
          <NumField
            label="Длина доски, мм"
            value={board.stockLength}
            min={2400}
            max={12000}
            step={100}
            onNum={(v) => patch('board', { stockLength: Math.round(v / 100) * 100 })}
            hint="Сколько можно купить целым куском"
          />
          <Select
            label="Угол каркаса"
            value={board.corner}
            onChange={(v) => patch('board', { corner: v as 'stack' | 'flush' })}
            options={[
              { value: 'stack', label: 'Три доски в накладку' },
              { value: 'flush', label: 'Сдвоенный угол' },
            ]}
          />
        </div>
      </Card>

      <Card
        title="Склад: доступные длины"
        desc="Выберите, что реально есть у поставщика — раскрой подберёт доски сам"
        icon={<Boxes size={15} />}
      >
        <div className="flex flex-wrap gap-1.5">
          {[2400, 3000, 4000, 4500, 5000, 6000, 9000, 12000].map((len) => {
            const on = project.stockLengths.includes(len);
            return (
              <button
                key={len}
                onClick={() =>
                  setProject((p) => {
                    const has = p.stockLengths.includes(len);
                    const next = has ? p.stockLengths.filter((x) => x !== len) : [...p.stockLengths, len];
                    p.stockLengths = next.length ? next.sort((a, b) => a - b) : [6000];
                  })
                }
                className="min-h-9 rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-colors hover:border-[var(--border-strong)]"
                style={{
                  borderColor: on ? 'color-mix(in oklab, var(--accent) 55%, transparent)' : 'var(--border)',
                  background: on ? 'var(--accent-soft)' : 'transparent',
                  color: on ? 'var(--accent)' : 'var(--text-dim)',
                }}
              >
                {len / 1000} м
              </button>
            );
          })}
        </div>
        <div className="mt-2 text-[11px]" style={{ color: 'var(--text-mute)' }}>
          Сейчас: {project.stockLengths.map((l) => `${l}`).join(', ')} мм · перебор комбинаций под минимальный отход
        </div>
      </Card>

      <Card title="Проверка геометрии" icon={<ArrowLeftRight size={15} />}>
        <ul className="divide-y text-[12.5px]" style={{ borderColor: 'var(--border)' }}>
          <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
            <span style={{ color: 'var(--text-dim)' }}>Стоек по стене A</span>
            <span className="tnum font-bold">{h.sectionsX + 1}</span>
          </li>
          <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
            <span style={{ color: 'var(--text-dim)' }}>Шаг по X</span>
            <span className="tnum font-bold">{fmt(h.lengthX / h.sectionsX, 1)} мм</span>
          </li>
          <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
            <span style={{ color: 'var(--text-dim)' }}>Шаг по Y</span>
            <span className="tnum font-bold">{fmt(h.widthY / h.sectionsY, 1)} мм</span>
          </li>
          <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
            <span style={{ color: 'var(--text-dim)' }}>Годных листов в раскрое</span>
            <span className="tnum font-bold">{c.totals.sheets}</span>
          </li>
        </ul>
      </Card>
    </div>
  );
}
