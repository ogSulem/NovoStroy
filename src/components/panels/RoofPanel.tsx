import { Triangle, Warehouse, Ruler } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Select, Slider, Stat, NumField, Divider } from '../ui';
import type { Computed } from '../../lib/calc';
import { fmt } from '../../lib/cut';

export default function RoofPanel({ c }: { c: Computed }) {
  const { project, patch, setProject } = useStore();
  const r = project.roof;
  const set = (v: Partial<typeof r>) => patch('roof', v);
  const angle = (r.slope * Math.PI) / 180;
  const span = r.ridge === 'X' ? project.house.widthY : project.house.lengthX;
  const rise = (span / 2) * Math.tan(angle);
  const roofMembers = c.members.filter((m) => m.layer === 'roof' && m.lumber);
  // объём ровно по деталям крыши: раньше бралась группа раскроя по сечению
  // стропила, куда попадали ещё и балки/ригели с тем же сечением
  const roofVolume = roofMembers.reduce(
    (s2, m) => s2 + (m.lumber!.length * m.lumber!.section.thickness * m.lumber!.section.width) / 1e9,
    0,
  );

  return (
    <div className="space-y-3">
      <Card
        title="Двускатная крыша"
        desc="Стропила, конёк, балки перекрытия и ригели — всё считается."
        icon={<Warehouse size={15} />}
        right={<button className="switch" data-on={r.enabled} onClick={() => set({ enabled: !r.enabled })} aria-label="Крыша" />}
      >
        <div className={r.enabled ? 'space-y-2.5' : 'pointer-events-none space-y-2.5 opacity-40'}>
          <div>
            <Slider
              label="Уклон кровли"
              value={r.slope}
              min={10}
              max={60}
              onChange={(v) => set({ slope: v })}
              format={(v) => `${v}°`}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Select
              label="Конёк"
              value={r.ridge}
              onChange={(v) => set({ ridge: v as 'X' | 'Y' })}
              options={[
                { value: 'X', label: 'Вдоль длины' },
                { value: 'Y', label: 'Вдоль ширины' },
              ]}
            />
            <Select
              label="Ригели"
              value={r.collars}
              onChange={(v) => set({ collars: v as 'auto' | 'none' | 'always' })}
              options={[
                { value: 'auto', label: 'Авто > 4,5 м' },
                { value: 'none', label: 'Не ставить' },
                { value: 'always', label: 'Всегда' },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <NumField label="Стропила: толщина" value={r.rafterThickness} min={38} max={100} onNum={(v) => set({ rafterThickness: v })} />
            <NumField label="Стропила: высота" value={r.rafterHeight} min={100} max={300} step={10} onNum={(v) => set({ rafterHeight: v })} />
            <NumField label="Балки: толщина" value={r.joistThickness} min={38} max={100} onNum={(v) => set({ joistThickness: v })} />
            <NumField label="Балки: высота" value={r.joistHeight} min={100} max={300} step={10} onNum={(v) => set({ joistHeight: v })} />
            <NumField label="Свес по карнизу, мм" value={r.eaveOverhang} min={0} max={1500} step={50} onNum={(v) => set({ eaveOverhang: v })} />
            <NumField label="Свес по фронтону, мм" value={r.gableOverhang} min={0} max={1500} step={50} onNum={(v) => set({ gableOverhang: v })} />
            <NumField
              label="Шаг стропил, мм"
              value={r.spacing}
              min={300}
              max={1200}
              step={25}
              hint="независимо от шага стоек — стропила стоят на обвязке"
              onNum={(v) => set({ spacing: v })}
            />
            {/* утеплитель кровли лежит между стропилами: своя толщина, своя цена */}
            <NumField
              label="Утеплитель кровли, мм"
              value={project.insulation.roofThickness}
              min={50}
              max={Math.max(50, r.rafterHeight - 20)}
              step={10}
              hint="20 мм остаётся на вентзазор под обшивкой"
              onNum={(v) => setProject((p) => void (p.insulation.roofThickness = v))}
            />
            {/* вес кровельного пирога (обрешётка, настил) задаётся в «Проверках» — там он
                сразу попадает в расчёт стропил, а не просто в галочку */}
            <div className="flex items-end pb-0.5">
              <span className="text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                Вес обрешётки и настила — в разделе «Проверки», кг/м²
              </span>
            </div>
          </div>

          <Divider />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Высота конька" value={fmt(rise)} unit="мм" tone="accent" icon={<Triangle size={11} />} />
            <Stat label="Площадь кровли" value={fmt(c.totals.roofArea, 1)} unit="м²" tone="muted" />
            <Stat label="Длина стропила" value={fmt(c.totals.rafterLen)} unit="мм" tone="muted" icon={<Ruler size={11} />} />
            <Stat label="Угол" value={fmt(r.slope)} unit="°" tone="good" />
          </div>

          <div className="rounded-xl border p-2.5 text-[11px] leading-snug" style={{ borderColor: 'var(--border)', background: 'var(--accent-soft)', color: 'var(--text-dim)' }}>
            Стропила парами с запилом на коньковом прогоне и опиранием на верхнюю обвязку, потолочные балки на каждой
            линии сетки работают затяжками, ригели стягивают пары в пролёте. Конёк режется по длине доски, стык — над
            стойкой, стойка передаёт нагрузку на затяжку.
          </div>
        </div>
      </Card>

      {r.enabled && (
        <Card title="Стропильная система" icon={<Triangle size={15} />}>
          <ul className="divide-y text-[12.5px]" style={{ borderColor: 'var(--border)' }}>
            {/* считаем по фактическому каркасу крыши, а не по номинальному шагу:
                в модели шаг стропил привязывается к секциям, часть балок снимается
                у фронтонов, и формула «длина / шаг» давала другие числа */}
            <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
              <span style={{ color: 'var(--text-dim)' }}>Стропил</span>
              <span className="tnum font-bold">{roofMembers.filter((m) => m.kind === 'rafter').length} шт</span>
            </li>
            <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
              <span style={{ color: 'var(--text-dim)' }}>Балок перекрытия</span>
              <span className="tnum font-bold">{roofMembers.filter((m) => m.kind === 'joist').length} шт</span>
            </li>
            <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
              <span style={{ color: 'var(--text-dim)' }}>Ригелей</span>
              <span className="tnum font-bold">{roofMembers.filter((m) => m.kind === 'collar').length} шт</span>
            </li>
            <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
              <span style={{ color: 'var(--text-dim)' }}>Ветровых стропил</span>
              <span className="tnum font-bold">{roofMembers.filter((m) => m.kind === 'barge').length} шт</span>
            </li>
            <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
              {/* обрешётка — доска под покрытие: под гибкую черепицу её нет,
                  там сплошной настил, поэтому строка не должна вводить в заблуждение */}
              <span style={{ color: 'var(--text-dim)' }}>Досок обрешётки</span>
              <span className="tnum font-bold">
                {roofMembers.filter((m) => m.kind === 'batten').length} шт
                {roofMembers.filter((m) => m.kind === 'batten').length === 0 && (
                  <span className="ml-1 font-semibold" style={{ color: 'var(--text-mute)' }}>
                    (сплошной настил)
                  </span>
                )}
              </span>
            </li>
            <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
              <span style={{ color: 'var(--text-dim)' }}>Стоек под прогон</span>
              <span className="tnum font-bold">{roofMembers.filter((m) => m.kind === 'post').length} шт</span>
            </li>
            <li className="flex items-center justify-between gap-3 py-[7px] first:pt-0 last:pb-0">
              <span style={{ color: 'var(--text-dim)' }}>Объём пиломатериала крыши</span>
              <span className="tnum font-bold">{fmt(roofVolume, 2)} м³</span>
            </li>
          </ul>
        </Card>
      )}
    </div>
  );
}
