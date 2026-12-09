import { Layers, PanelsTopLeft, Scissors, Thermometer, Wind } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Checkbox, Divider, NumField, Select, Stat, Toggle } from '../ui';
import type { Computed } from '../../lib/calc';
import { plural } from '../../lib/plural';
import SheetLayout from '../SheetLayout';
import SheathingDiagram from '../SheathingDiagram';
import { fmt } from '../../lib/cut';

const SHEET_SIZE = [
  { value: '1250x2500', label: '1250 × 2500 мм' },
  { value: '1250x2800', label: '1250 × 2800 мм' },
  { value: '1200x2400', label: '1200 × 2400 мм' },
  { value: '1250x3000', label: '1250 × 3000 мм' },
];

export function SheathingCard({
  inner,
  c,
}: {
  inner: boolean;
  c: Computed;
}) {
  const { project, patch, setProject } = useStore();
  const cfg = inner ? project.innerSheathing : project.wallSheathing;
  const set = (v: Partial<typeof cfg>) => patch(inner ? 'innerSheathing' : 'wallSheathing', v);
  const matKey = inner ? 'sheet-in' : 'sheet-out';
  const mat = c.sheetMaterials.find((m) => m.key === matKey);
  const area = c.totals.netWall;
  // подъём фронтона считается по пролёту: при коньке вдоль X фронтоны — стены B и D,
  // и подъём равен половине ДЛИНЫ, а не ширины дома (иначе схема рисовала не тот треугольник)
  // пролёт ската: при коньке вдоль X он равен ширине дома (фронтоны — стены B и D)
  const gableSpan = project.roof.ridge === 'X' ? project.house.widthY : project.house.lengthX;
  const gableRise = (gableSpan / 2) * Math.tan((project.roof.slope * Math.PI) / 180);
  const gableRiseFor = (id: string) => {
    if (!project.roof.enabled) return 0;
    const gables = project.roof.ridge === 'X' ? ['B', 'D'] : ['A', 'C'];
    return gables.includes(id) ? gableRise : 0;
  };

  return (
    <div className="space-y-3">
      <Card
        title={inner ? 'Внутренняя обшивка' : 'Внешняя обшивка'}
        desc="Раскладка листов по стенам, автоматический подбор кусков"
        icon={inner ? <Thermometer size={15} /> : <PanelsTopLeft size={15} />}
        right={<button className="switch" data-on={cfg.enabled} onClick={() => set({ enabled: !cfg.enabled })} aria-label="Вкл" />}
      >
        <div className={cfg.enabled ? '' : 'pointer-events-none opacity-40'}>
          <Select
            label="Размер листа"
            value={`${cfg.short}x${cfg.long}`}
            onChange={(v) => {
              const [a, b] = v.split('x').map(Number);
              set({ short: a, long: b });
            }}
            options={SHEET_SIZE}
          />
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <NumField label="Короткая, мм" value={cfg.short} min={500} max={3000} step={10} onNum={(v) => set({ short: v })} />
            <NumField label="Длинная, мм" value={cfg.long} min={1000} max={4000} step={10} onNum={(v) => set({ long: v })} />
            {/* толщина из поставляемого ряда: цена считается по ней, дробные мм дали бы «чужой» прайс */}
            <Select
              label="Толщина, мм"
              value={String(cfg.thickness)}
              onChange={(v) => set({ thickness: Number(v) })}
              options={[
                { value: '9', label: '9 мм · под сайдинг' },
                { value: '12', label: '12 мм · внутри' },
                { value: '15', label: '15 мм · фасад' },
                { value: '18', label: '18 мм · прочно' },
                { value: '22', label: '22 мм · пол' },
              ]}
            />
            <NumField
              label="Мин. кусок, мм"
              value={cfg.minPiece}
              min={0}
              max={1200}
              step={10}
              onNum={(v) => set({ minPiece: v })}
              hint="Куски меньше — на схеме пунктиром, их удобнее докрыть целым листом"
            />
          </div>
          <div className="mt-2">
            <Select
              label="Ориентация листов"
              value={cfg.orientation}
              onChange={(v) => set({ orientation: v as 'vertical' | 'horizontal' })}
              options={[
                { value: 'vertical', label: 'Вертикально — на всю высоту' },
                { value: 'horizontal', label: 'Горизонтально — рядами' },
              ]}
            />
          </div>
          <div className="mt-1.5">
            <Checkbox
              label="Перевязка стыков вразбежку"
              checked={cfg.stagger}
              onChange={(v) => set({ stagger: v })}
              hint="Каждый второй ряд сдвинут на пол-листа — шов не идёт крестом, стена жёстче"
            />
          </div>

          <Divider />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Площадь стен" value={fmt(area, 2)} unit="м²" tone="muted" />
            <Stat label="Листов купить" value={String(mat?.count ?? 0)} unit="шт" tone="accent" />
            <Stat label="Кусков" value={String(mat?.layout.pieces ?? 0)} unit="шт" tone="muted" icon={<Scissors size={11} />} />
            <Stat label="Отход" value={fmt(mat?.wastePct ?? 0, 1)} unit="%" tone={(mat?.wastePct ?? 0) > 22 ? 'warn' : 'good'} />
          </div>

          {!inner && (
            // текст подсказки раньше был про горизонтальную раскладку независимо от
            // выбранной ориентации — теперь он честно описывает текущую
            <div className="mt-3 rounded-xl border p-2.5 text-[11px] leading-snug" style={{ borderColor: 'var(--border)', background: 'var(--accent-soft)', color: 'var(--text-dim)' }}>
              {cfg.orientation === 'vertical'
                ? 'Вертикально: лист стоит на всю высоту стены, стыки идут по стойкам вертикально'
                : 'Горизонтально: лист лежит длинной стороной вдоль стены, ряды идут один над другим'}
              {cfg.stagger ? ', каждый второй ряд сдвинут на пол-листа — шов не идёт крестом.' : '; стыки рядов совпадают, поэтому перевязка выключена.'}{' '}
              На углу обшивка заходит за угол на толщину листа ({fmt(cfg.thickness / 10, 1)} см).
            </div>
          )}
        </div>
      </Card>

      {cfg.enabled && (
        <Card
          title="Схема монтажа листов"
          desc="Номера листов по стенам — как класть по порядку"
          icon={<PanelsTopLeft size={15} />}
        >
          <div className="space-y-3">
            {c.frames.map((f, i, arr) => (
              <div key={f.id} className="overflow-hidden rounded-xl border p-1.5" style={{ borderColor: 'var(--border)' }}>
                <SheathingDiagram
                  frame={f}
                  height={project.house.wallHeight}
                  cfg={cfg}
                  xOffset={arr.slice(0, i).reduce((s2, x) => s2 + x.length, 0)}
                  gableRise={gableRiseFor(f.id)}
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {cfg.enabled && mat && (
        <Card
          title="Раскладка по листам"
          desc={`Купить ${mat.count} ${plural(mat.count, 'лист', 'листа', 'листов')} ${cfg.short}×${cfg.long} · отход ${fmt(mat.wastePct, 1)}%`}
          icon={<Layers size={15} />}
        >
          <SheetLayout data={mat.layout} short={cfg.short} long={cfg.long} />
        </Card>
      )}

      {/* утеплитель — это раздел «Утепление и отделка», а не «Обшивка фасада» */}
      {inner && (
        <Card title="Утепление и мембрана" icon={<Wind size={15} />}>
          <Toggle
            label="Утеплитель в стены"
            checked={project.insulation.enabled}
            onChange={(v) => setProject((p) => void (p.insulation.enabled = v))}
            hint="Плитный утеплитель в каркас + ветрозащита"
          />
          {project.insulation.enabled && (
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {/* предел — по стойке: плита глубже полости не работает, платить за неё незачем */}
              <NumField
                label="Толщина, мм"
                value={project.insulation.thickness}
                min={50}
                max={project.board.width}
                step={10}
                hint={`полость стойки ${project.board.width} мм`}
                onNum={(v) => setProject((p) => void (p.insulation.thickness = v))}
              />
              {project.insulation.thickness > project.board.width && (
                <p className="text-[11px] leading-snug" style={{ color: 'var(--warn)' }}>
                  Плита толще стойки {project.board.width} мм: в расчёт и смету идёт только {project.board.width} мм.
                </p>
              )}
              <NumField label="Плотность, кг/м³" value={project.insulation.density} min={20} max={90} step={1} onNum={(v) => setProject((p) => void (p.insulation.density = v))} />
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export default function SheathingPanel({ c }: { c: Computed }) {
  return <SheathingCard inner={false} c={c} />;
}
