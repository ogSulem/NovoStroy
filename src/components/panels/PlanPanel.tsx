import { Maximize, Ruler, Weight, Layers, Download } from 'lucide-react';
import PlanView from '../PlanView';
import { useStore } from '../../store';
import { Card, Stat } from '../ui';
import type { Computed } from '../../lib/calc';
import { fmt } from '../../lib/cut';
import { downloadBlob } from '../../lib/report';

export default function PlanPanel({ c }: { c: Computed }) {
  const { project, toast } = useStore();

  /**
   * План в SVG. На стройке его печатают, а проектировщик открывает в CAD —
   * PNG для этого не годится, а весь план заново рисовать вручную никто не будет.
   * Берём живой DOM-узел плана, поэтому файл в точности повторяет экран.
   */
  const saveSvg = () => {
    const svg = document.querySelector('svg[aria-label^="План дома"]');
    if (!svg) {
      toast('План не отрисован — откройте раздел заново', 'warn');
      return;
    }
    const clone = svg.cloneNode(true) as SVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    // тёмная палитра на бумаге не читается: инвертируем фон и линии
    clone.setAttribute('style', 'background:#ffffff');
    clone.querySelectorAll('[stroke]').forEach((el) => {
      const c = el.getAttribute('stroke') ?? '';
      if (c.startsWith('var(') || c.startsWith('color-mix')) el.setAttribute('stroke', '#222');
    });
    downloadBlob(`План — ${project.name || 'проект'}.svg`, new XMLSerializer().serializeToString(clone), 'image/svg+xml');
    toast('План сохранён в SVG', 'ok');
  };
  return (
    <div className="space-y-3">
      <Card
        title="План дома"
        desc="Сетка осей, проёмы, сваи и габариты — то, что нужно на стройплощадке"
        icon={<Maximize size={15} />}
      >
        <div
          className="relative h-[clamp(240px,44vh,340px)] overflow-hidden rounded-xl"
          style={{
            background:
              'radial-gradient(120% 120% at 20% 0%, color-mix(in oklab, var(--accent) 9%, var(--panel-2)), var(--panel-2) 70%)',
            border: '1px solid var(--border)',
          }}
        >
          <PlanView c={c} />
        </div>
        <button className="btn btn-sm mt-2.5 min-h-10 w-full" onClick={saveSvg}>
          <Download size={14} /> Скачать план в SVG
        </button>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Stat label="Оси X" value={String(project.house.sectionsX + 1)} unit="шт" tone="muted" />
          <Stat label="Оси Y" value={String(project.house.sectionsY + 1)} unit="шт" tone="muted" />
          <Stat label="Проёмов" value={String(project.openings.length)} unit="шт" tone="accent" icon={<Ruler size={11} />} />
          <Stat label="Свай" value={String(c.foundationInfo.piles)} unit="шт" tone="muted" />
        </div>
      </Card>

      <Card title="Экспресс-сводка" icon={<Layers size={15} />}>
        <ul className="divide-y text-[12.5px]" style={{ borderColor: 'var(--border)' }}>
          {[
            ['Габариты', `${project.house.lengthX} × ${project.house.widthY} мм`],
            ['Площадь', `${fmt(c.totals.floorArea, 1)} м²`],
            ['Высота стен', `${project.house.wallHeight} мм`],
            // фактический шаг берём из раскладки, а не пересчитываем заново: при ручном шаге они расходятся
            ['Шаг стоек', `${fmt(c.frames[0]?.spacing ?? 0)} мм`],
            ['Стоек всего', `${c.totals.studs} шт`],
            ['Досок к закупке', `${c.totals.lumber} шт · ${fmt(c.totals.volumeWithWaste, 2)} м³`],
            ['Листов', `${c.totals.sheets} шт`],
            ['Кровля', `${fmt(c.totals.roofArea, 1)} м²`],
          ].map(([k, v]) => (
            <li key={k} className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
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
        <p className="mt-2.5 border-t pt-2 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-mute)', borderColor: 'var(--border)' }}>
          Вес нужен для подбора манипулятора и проверки несущей способности свай. Расчёт без мебели и отделки.
        </p>
      </Card>
    </div>
  );
}
