import { Maximize, Ruler, Weight, Layers } from 'lucide-react';
import PlanView from '../PlanView';
import { useStore } from '../../store';
import { Card, Stat } from '../ui';
import type { Computed } from '../../lib/calc';
import { fmt } from '../../lib/cut';

export default function PlanPanel({ c }: { c: Computed }) {
  const { project } = useStore();
  return (
    <div className="space-y-3">
      <Card
        title="План дома"
        desc="Сетка осей, проёмы, сваи и габариты — то, что нужно на стройплощадке"
        icon={<Maximize size={15} />}
      >
        <div
          className="relative overflow-hidden rounded-xl p-2"
          style={{ background: 'color-mix(in oklab, var(--panel-2) 45%, transparent)', border: '1px solid var(--border)', height: 300 }}
        >
          <PlanView c={c} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Stat label="Оси X" value={String(project.house.sectionsX + 1)} unit="шт" tone="muted" />
          <Stat label="Оси Y" value={String(project.house.sectionsY + 1)} unit="шт" tone="muted" />
          <Stat label="Проёмов" value={String(project.openings.length)} unit="шт" tone="accent" icon={<Ruler size={11} />} />
          <Stat label="Свай" value={String(c.foundationInfo.piles)} unit="шт" tone="muted" />
        </div>
      </Card>

      <Card title="Экспресс-сводка" icon={<Layers size={15} />}>
        <ul className="space-y-1.5 text-[12px]">
          {[
            ['Габариты', `${project.house.lengthX} × ${project.house.widthY} мм`],
            ['Площадь', `${fmt(c.totals.floorArea, 1)} м²`],
            ['Высота стен', `${project.house.wallHeight} мм`],
            ['Шаг стоек', `${Math.round(project.house.lengthX / project.house.sectionsX)} мм`],
            ['Стоек всего', `${c.totals.studs} шт`],
            ['Досок к закупке', `${c.totals.lumber} шт · ${fmt(c.totals.volumeWithWaste, 2)} м³`],
            ['Листов', `${c.totals.sheets} шт`],
            ['Кровля', `${fmt(c.totals.roofArea, 1)} м²`],
          ].map(([k, v]) => (
            <li key={k} className="flex justify-between gap-3">
              <span style={{ color: 'var(--text-dim)' }}>{k}</span>
              <span className="tnum text-right font-bold">{v}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Логистика" icon={<Weight size={15} />}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Вес дома" value={fmt(c.totals.weight / 1000, 2)} unit="т" tone="accent" />
          <Stat label="На м²" value={fmt(c.totals.perM2Weight, 0)} unit="кг/м²" tone="muted" />
        </div>
        <p className="mt-2 text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
          Вес нужен для подбора манипулятора и проверки несущей способности свай. Расчёт без мебели и отделки.
        </p>
      </Card>
    </div>
  );
}
