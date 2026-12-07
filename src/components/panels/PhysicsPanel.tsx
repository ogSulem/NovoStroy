import { Activity, AlertTriangle, CheckCircle2, Thermometer, Wind, Weight, Ruler } from 'lucide-react';
import { Card, Select, Stat, NumField } from '../ui';
import { useStore } from '../../store';
import type { Computed } from '../../lib/calc';
import { REGIONS } from '../../lib/calc';
import { fmt } from '../../lib/cut';

function Gauge({ value, limit, label, unit }: { value: number; limit: number; label: string; unit: string }) {
  const pct = Math.min(100, (value / Math.max(0.0001, limit)) * 100);
  const ok = value <= limit;
  const color = ok ? (pct > 85 ? 'var(--warn)' : 'var(--good)') : 'var(--bad)';
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="font-semibold" style={{ color: 'var(--text-dim)' }}>{label}</span>
        <span className="tnum font-extrabold" style={{ color }}>
          {fmt(value, 1)} / {fmt(limit, 1)} {unit}
        </span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--text-mute) 16%, transparent)' }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
        <div className="absolute inset-y-0" style={{ left: '100%', width: 1, background: 'var(--text-mute)' }} />
      </div>
    </div>
  );
}

export default function PhysicsPanel({ c }: { c: Computed }) {
  const { project, setProject } = useStore();
  const t = project.thermal;
  const l = project.loads;

  return (
    <div className="space-y-3">
      <Card title="Теплотехника" desc="Сопротивление теплопередаче по СП 50.13330" icon={<Thermometer size={15} />}>
        <Select
          label="Регион строительства"
          value={t.region}
          onChange={(v) => setProject((p) => void (p.thermal.region = v))}
          options={REGIONS.map((r) => ({ value: r.name, label: `${r.name} · ГСОП ${r.gsop}` }))}
        />
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <NumField label="λ утеплителя, Вт/м·К" value={t.lambda} min={0.03} max={0.06} step={0.001} onNum={(v) => setProject((p) => void (p.thermal.lambda = v))} />
          <NumField label="Внутренняя t, °C" value={t.tIn} min={16} max={26} onNum={(v) => setProject((p) => void (p.thermal.tIn = v))} />
        </div>

        <div className="mt-3 space-y-2.5">
          {[
            { label: 'Стена', r: c.thermal.rWall, req: c.thermal.req.wall },
            { label: 'Кровля', r: c.thermal.rRoof, req: c.thermal.req.roof },
            { label: 'Пол', r: c.thermal.rFloor, req: c.thermal.req.floor },
          ].map((row) => {
            const ok = row.r >= row.req;
            const pct = Math.min(140, (row.r / row.req) * 100);
            return (
              <div key={row.label}>
                <div className="mb-1 flex items-center justify-between text-[11.5px]">
                  <span className="font-bold">{row.label}</span>
                  <span className="tnumber flex items-center gap-1.5 font-extrabold" style={{ color: ok ? 'var(--good)' : 'var(--bad)' }}>
                    R = {fmt(row.r, 2)} <span style={{ color: 'var(--text-mute)', fontWeight: 600 }}>/ {row.req}</span>
                    {ok ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                  </span>
                </div>
                <div className="relative h-2 overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--text-mute) 16%, transparent)' }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: ok ? 'linear-gradient(90deg,var(--accent),var(--good))' : 'var(--bad)' }} />
                  <div className="absolute inset-y-0 w-px" style={{ left: `${(100 * 100) / 140}%`, background: 'var(--text-mute)' }} />
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat label="U стены" value={fmt(c.thermal.uWall, 2)} unit="Вт/м²·К" tone="muted" />
          <Stat label="ГСОП" value={fmt(c.thermal.gsop, 0)} unit="°C·сут" tone="muted" />
        </div>
        {c.thermal.rWall < c.thermal.req.wall && (
          <p className="mt-2 rounded-lg p-2 text-[11px] leading-snug" style={{ background: 'color-mix(in oklab, var(--warn) 12%, transparent)', color: 'var(--warn)' }}>
            Стена холоднее норматива для этого региона. Увеличьте толщину утеплителя или ширину стойки — и R вырастет сразу.
          </p>
        )}
      </Card>

      <Card title="Проверка сечений" desc="Упрощённый расчёт по прочности и прогибу (сосна 2 сорт)" icon={<Activity size={15} />}>
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11.5px] font-bold">Стропило {project.roof.rafterThickness}×{project.roof.rafterHeight}</span>
              <span className="chip" style={{ background: c.loads.raftersOk ? 'color-mix(in oklab, var(--good) 15%, transparent)' : 'color-mix(in oklab, var(--bad) 15%, transparent)', color: c.loads.raftersOk ? 'var(--good)' : 'var(--bad)', borderColor: 'transparent' }}>
                {c.loads.raftersOk ? 'проходит' : 'не проходит'}
              </span>
            </div>
            <Gauge label="Напряжение" value={c.loads.rafterStress} limit={c.loads.rafterAllow} unit="МПа" />
            <div className="mt-1.5">
              <Gauge label="Прогиб" value={c.loads.deflection} limit={c.loads.deflectionLimit} unit="мм" />
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11.5px] font-bold">Лага пола {project.floor.joistThickness}×{project.floor.joistHeight}</span>
              <span className="chip" style={{ background: c.loads.joistsOk ? 'color-mix(in oklab, var(--good) 15%, transparent)' : 'color-mix(in oklab, var(--bad) 15%, transparent)', color: c.loads.joistsOk ? 'var(--good)' : 'var(--bad)', borderColor: 'transparent' }}>
                {c.loads.joistsOk ? 'проходит' : 'не проходит'}
              </span>
            </div>
            <Gauge label="Напряжение" value={c.loads.joistStress} limit={c.loads.joistAllow} unit="МПа" />
            <div className="mt-1.5">
              <Gauge label="Прогиб" value={c.loads.joistDeflection} limit={c.loads.joistLimit} unit="мм" />
            </div>
          </div>
        </div>
        <p className="mt-2 text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
          Расчёт ориентировочный: не заменяет проект инженера-конструктора и не учитывает снеговые мешки, связи и
          раскрепление.
        </p>
      </Card>

      <Card title="Снег и ветер" desc="СП 20.13330 — нагрузки на дом" icon={<Wind size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          <NumField label="Снеговой район" value={l.snowRegion} min={1} max={8} onNum={(v) => setProject((p) => void (p.loads.snowRegion = Math.round(v)))} />
          <NumField label="Ветровой район" value={l.windRegion} min={1} max={7} onNum={(v) => setProject((p) => void (p.loads.windRegion = Math.round(v)))} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat label="Снег на грунте" value={fmt(c.loads.snowGround, 0)} unit="кг/м²" tone="muted" />
          <Stat label="Снег на кровле" value={fmt(c.loads.snow, 0)} unit="кг/м²" tone="warn" />
          <Stat label="Норматив ветра" value={fmt(c.loads.wind, 0)} unit="кг/м²" tone="muted" />
          <Stat label="Кровля + снег" value={fmt(c.loads.roofWeight, 0)} unit="кг/м²" tone="accent" />
        </div>
      </Card>

      <Card title="Вес конструкции" desc="Для перевозки, крана и фундамента" icon={<Weight size={15} />}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Всего" value={fmt(c.totals.weight / 1000, 2)} unit="т" tone="accent" />
          <Stat label="На м²" value={fmt(c.totals.perM2Weight, 0)} unit="кг/м²" tone="muted" />
          <Stat label="Пиломатериал" value={fmt(c.totals.weightLumber, 0)} unit="кг" tone="muted" />
          <Stat label="Листы" value={fmt(c.totals.weightSheets, 0)} unit="кг" tone="muted" />
          <Stat label="Кровля" value={fmt(c.totals.weightRoof, 0)} unit="кг" tone="muted" />
          <Stat label="Пол" value={fmt(c.totals.weightFloor, 0)} unit="кг" tone="muted" />
        </div>
        <div className="mt-2 flex items-center gap-2 rounded-lg p-2 text-[11px]" style={{ background: 'var(--accent-soft)', color: 'var(--text-dim)' }}>
          <Ruler size={13} />
          Фундамент: {c.foundationInfo.piles > 0 ? `${c.foundationInfo.piles} свай` : c.foundationInfo.length ? `лента ${fmt(c.foundationInfo.length / 1000, 1)} м` : 'не выбран'}
        </div>
      </Card>
    </div>
  );
}
