import { Activity, AlertTriangle, CheckCircle2, Droplets, Thermometer, Wind, Weight, Ruler } from 'lucide-react';
import { Card, Select, Stat, NumField } from '../ui';
import { useStore } from '../../store';
import type { Computed } from '../../lib/calc';
import { REGIONS } from '../../lib/calc';
import { fmt, money } from '../../lib/cut';

/** Полоска «факт против нормы»: полный масштаб — 140 % от нормы. */
function Ratio({ value, limit }: { value: number; limit: number }) {
  const pct = Math.min(140, (value / Math.max(0.0001, limit)) * 100);
  const ok = value >= limit;
  return (
    <div className="relative h-2 overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--text-mute) 16%, transparent)' }}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: ok ? 'var(--good)' : 'var(--bad)' }} />
      <div className="absolute inset-y-0 w-px" style={{ left: `${(100 * 100) / 140}%`, background: 'var(--text-mute)' }} />
    </div>
  );
}

/** Полоска «использование запаса»: чем ближе к 100 %, тем меньше резерв. */
function Gauge({ value, limit, label, unit }: { value: number; limit: number; label: string; unit: string }) {
  const pct = Math.min(100, (value / Math.max(1e-6, limit)) * 100);
  const ok = value <= limit;
  const color = ok ? (pct > 85 ? 'var(--warn)' : 'var(--good)') : 'var(--bad)';
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold" style={{ color: 'var(--text-dim)' }}>{label}</span>
        <span className="tnum shrink-0 font-extrabold" style={{ color }}>
          {fmt(value, 1)} / {fmt(limit, 1)} {unit}
        </span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--text-mute) 16%, transparent)' }}>
        <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

/** Строка «параметр — значение» с пометкой нормы и источником. */
function Check({
  title,
  ok,
  value,
  norm,
  normRef: src,
  children,
}: {
  title: string;
  ok: boolean;
  value: string;
  norm: string;
  normRef: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-[10px] border p-2" style={{ borderColor: 'var(--border)' }}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11.5px] font-bold">{title}</span>
        <span className="tnum flex shrink-0 items-center gap-1 text-[11.5px] font-extrabold" style={{ color: ok ? 'var(--good)' : 'var(--bad)' }}>
          {value}
          {ok ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
        </span>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
        <span>{norm}</span>
        <span className="shrink-0">{src}</span>
      </div>
      {children}
    </div>
  );
}

export default function PhysicsPanel({ c }: { c: Computed }) {
  const { project, setProject } = useStore();
  const t = project.thermal;
  const l = project.loads;
  const T = c.thermal;
  const L = c.loads;
  const humidityLabel = t.humidity === 'dry' ? 'сухой' : t.humidity === 'wet' ? 'мокрый' : 'нормальный';
  // снеговой район из справочника города (СП 131.13330): подсказка, если в проекте задан другой
  const regionSnow = REGIONS.find((r) => r.name === t.region)?.snow ?? null;

  return (
    <div className="space-y-3">
      <Card title="Теплотехника" desc="СП 50.13330.2024 — тепловая защита здания" icon={<Thermometer size={15} />}>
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
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <Select
            label="Влажностный режим"
            value={t.humidity}
            onChange={(v) => setProject((p) => void (p.thermal.humidity = v as typeof p.thermal.humidity))}
            options={[
              { value: 'dry', label: 'Сухой · 45 %' },
              { value: 'normal', label: 'Нормальный · 55 %' },
              { value: 'wet', label: 'Мокрый · 70 %' },
            ]}
          />
          <Select
            label="Остекление"
            value={project.frames ?? 'double'}
            onChange={(v) => setProject((p) => void (p.frames = v as typeof p.frames))}
            options={[
              { value: 'single', label: 'Однокамерный · R 0,36' },
              { value: 'double', label: 'Двухкамерный · R 0,54' },
              { value: 'triple', label: 'Трёхкамерный i · R 0,72' },
              { value: 'energy', label: 'Энергосберегающий · R 1,00' },
            ]}
          />
        </div>

        <div className="mt-3 space-y-2.5">
          {[
            { label: 'Стена', r: T.rWall, req: T.req.wall },
            { label: 'Кровля', r: T.rRoof, req: T.req.roof },
            { label: 'Пол', r: T.rFloor, req: T.req.floor },
          ].map((row) => {
            // Неотапливаемое строение (гараж, навес) по СП 50.13330 не нормируется:
            // красная «двойка» у неутеплённой стены пугала и была неправдой
            const ok = row.r >= row.req;
            const normed = project.insulation.enabled;
            return (
              <div key={row.label}>
                <div className="mb-1 flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-bold">{row.label}</span>
                  <span
                    className="tnum flex items-center gap-1.5 font-extrabold"
                    style={{ color: !normed ? 'var(--text-dim)' : ok ? 'var(--good)' : 'var(--bad)' }}
                  >
                    R = {fmt(row.r, 2)}
                    <span style={{ color: 'var(--text-mute)', fontWeight: 600 }}>
                      {normed ? `/ ${fmt(row.req, 2)}` : '· без нормы'}
                    </span>
                    {normed && (ok ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />)}
                  </span>
                </div>
                {normed ? (
                  <Ratio value={row.r} limit={row.req} />
                ) : (
                  <div className="h-2 rounded-full" style={{ background: 'color-mix(in oklab, var(--text-mute) 14%, transparent)' }} />
                )}
              </div>
            );
          })}
          {/* развёртка стены по слоям: видно, какой слой даёт основное R */}
          <details className="rounded-[10px] border p-2" style={{ borderColor: 'var(--border)' }}>
            <summary className="cursor-pointer text-[11.5px] font-bold">Слои стены: откуда берётся R</summary>
            <ul className="mt-1.5 space-y-0.5">
              {T.layers.map((l, i) => (
                <li key={`${l.name}-${i}`} className="flex items-baseline justify-between gap-2 text-[10.5px]">
                  <span style={{ color: 'var(--text-dim)' }}>{l.name}</span>
                  {/* у пароизоляции толщины нет — у неё нормируется сопротивление паропроницанию */}
                  <span className="tnum shrink-0 font-semibold">
                    {l.r > 0 ? `${fmt(l.r, 2)} м²·°С/Вт` : `μ ${fmt(l.mu, 2)}`}
                  </span>
                </li>
              ))}
            </ul>
          </details>
          <div className="rounded-[10px] border p-2" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
              <span className="font-bold">Среднее по фасаду</span>
              <span className="tnum font-extrabold" style={{ color: 'var(--text-dim)' }}>R = {fmt(T.rWallAvg, 2)}</span>
            </div>
            <p className="mt-0.5 text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
              Окна {fmt(T.glazingShare * 100)} % площади при R {fmt(T.rWindow, 2)}. Справочно: норму сравнивают со
              стеной и с окном по отдельности (СП 50.13330, табл. 3), а не со смешанным числом.
            </p>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2">
          <Stat label="U стены" value={fmt(T.uWall, 2)} unit="Вт/(м²·К)" tone="muted" />
          <Stat label="ГСОП" value={fmt(T.gsop, 0)} unit="°С·сут" tone="muted" />
          <Stat label="Снеговой район города" value={String(regionSnow ?? '—')} tone="muted" />
          <Stat label="Однородность" value={fmt(T.homogeneity, 2)} tone="muted" />
        </div>
        {/* Заказчик спрашивает «а сколько топить?» сразу после цены дома.
            Считаем по ГСОП региона, с инфильтрацией — без неё цифра занижена вдвое. */}
        {T.heatYear > 0 && (
          <div className="mt-2 rounded-[10px] border p-2" style={{ borderColor: 'var(--border)' }}>
            <div className="text-[11.5px] font-bold">Отопление в год</div>
            <div className="mt-1 grid grid-cols-3 gap-2">
              <Stat label="Расход" value={fmt(T.heatYear / 1000, 1)} unit="тыс. кВт·ч" tone="accent" />
              <Stat label="На м²" value={String(T.heatPerM2)} unit="кВт·ч" tone="muted" />
              <Stat label="Котёл" value={fmt(T.heatPower, 1)} unit="кВт" tone="muted" />
            </div>
            <p className="mt-1.5 text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
              {project.prices.energyKwh > 0 && (
                <>
                  При {fmt(project.prices.energyKwh, 2)} ₽/кВт·ч это {money(T.heatYear * project.prices.energyKwh)} за сезон.
                </>
              )}{' '}
              Расчёт по ГСОП {fmt(T.gsop, 0)} °С·сут с инфильтрацией 3 м³/ч на м² пола (СП 54.13330). Без учёта горячей воды и
              бытовых теплопоступлений — запас в пользу заказчика.
            </p>
          </div>
        )}

        {!project.insulation.enabled ? (
          <p className="mt-2 rounded-lg p-2 text-[11px] leading-snug" style={{ background: 'var(--accent-soft)', color: 'var(--text-dim)' }}>
            Утеплитель выключен — здание считается неотапливаемым, требования к теплозащите не применяются. Включите
            утепление в разделе «Утепление и отделка», чтобы получить проверку по СП 50.13330.
          </p>
        ) : (
          T.rWall < T.req.wall && (
            <p className="mt-2 rounded-lg p-2 text-[11px] leading-snug" style={{ background: 'color-mix(in oklab, var(--warn) 12%, transparent)', color: 'var(--warn)' }}>
              Стена холоднее норматива для этого региона. R растёт почти линейно по толщине полости каркаса: +50 мм
              утеплителя дают примерно +1,3 м²·°С/Вт.
            </p>
          )
        )}
      </Card>

      <Card title="Влага и точка росы" desc="СП 50.13330 п. 5.1, 5.7 — конденсат и паропроницание" icon={<Droplets size={15} />}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Точка росы" value={fmt(T.dewPoint, 1)} unit="°С" tone="muted" />
          <Stat label="Поверхность стены" value={fmt(T.surfaceTemp, 1)} unit="°С" tone={T.surfaceTemp - T.dewPoint >= 0.5 ? 'accent' : 'warn'} />
        </div>
        <div className="mt-2 space-y-2">
          <Check
            title="Запас до конденсата"
            ok={T.dewMargin >= 0.5}
            value={`${fmt(T.dewMargin, 1)} °С`}
            norm={`режим ${humidityLabel} · снаружи ${fmt(T.tOut, 0)} °С`}
            normRef="п. 5.1"
          />
          <Check
            title="Перепад на поверхности"
            ok={t.tIn - T.surfaceTemp <= 4}
            value={`${fmt(t.tIn - T.surfaceTemp, 1)} °С`}
            norm="не более 4 °С для стен жилых"
            normRef="табл. 5"
          />
          <Check
            title="Паропроницание"
            ok={T.vaporOk}
            value={T.condensPlane ? `${Math.round(T.condensateYear)} г/м²` : 'нет плоскости'}
            norm={
              T.condensPlane
                ? `за сезон при потоке ${fmt(T.vaporFlux, 2)} мг/(м²·ч) — ${T.condensPlane.toLowerCase()}`
                : 'конденсат в толще не образуется'
            }
            normRef="п. 5.7"
          />
        </div>
        <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-2 rounded-[10px] border p-2" style={{ borderColor: 'var(--border)' }}>
          <span className="text-[11.5px] font-bold">Пароизоляция изнутри</span>
          <input
            type="checkbox"
            checked={t.vaporBarrier}
            onChange={(e) => setProject((p) => void (p.thermal.vaporBarrier = e.target.checked))}
            className="h-4 w-4 accent-current"
            style={{ accentColor: 'var(--accent)' }}
          />
        </label>
      </Card>

      <Card title="Сечения каркаса" desc="СП 64.13330.2017 п. 7.3 — сжатие, изгиб, прогиб" icon={<Activity size={15} />}>
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11.5px] font-bold">Стойка {project.board.thickness}×{project.board.width}</span>
              <span
                className="chip"
                style={{
                  background: L.studsOk ? 'color-mix(in oklab, var(--good) 15%, transparent)' : 'color-mix(in oklab, var(--bad) 15%, transparent)',
                  color: L.studsOk ? 'var(--good)' : 'var(--bad)',
                  borderColor: 'transparent',
                }}
              >
                {L.studsOk ? 'проходит' : 'не проходит'}
              </span>
            </div>
            <Gauge label="Сжатие с устойчивостью" value={L.stud.axial} limit={L.stud.capacity} unit="кН" />
            <p className="mt-1 text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
              φ = {fmt(L.stud.phi, 2)} · гибкость {Math.round(L.stud.slenderness)} из {L.stud.limitSlenderness} · нагрузка с
              перекрытия и кровли
            </p>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11.5px] font-bold">Стропило {project.roof.rafterThickness}×{project.roof.rafterHeight}</span>
              <span
                className="chip"
                style={{
                  background: L.raftersOk ? 'color-mix(in oklab, var(--good) 15%, transparent)' : 'color-mix(in oklab, var(--bad) 15%, transparent)',
                  color: L.raftersOk ? 'var(--good)' : 'var(--bad)',
                  borderColor: 'transparent',
                }}
              >
                {L.raftersOk ? 'проходит' : 'не проходит'}
              </span>
            </div>
            <Gauge label="Напряжение" value={L.rafterStress} limit={L.rafterAllow} unit="МПа" />
            <div className="mt-1.5">
              <Gauge label="Прогиб" value={L.deflection} limit={L.deflectionLimit} unit="мм" />
            </div>
            <p className="mt-1 text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
              Сечение использовано на {Math.round(L.rafterUtilization * 100)} % · нагрузка {fmt(L.rafterLoad, 0)} кг/м
            </p>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11.5px] font-bold">Лага {project.floor.joistThickness}×{project.floor.joistHeight}</span>
              <span
                className="chip"
                style={{
                  background: L.joistsOk ? 'color-mix(in oklab, var(--good) 15%, transparent)' : 'color-mix(in oklab, var(--bad) 15%, transparent)',
                  color: L.joistsOk ? 'var(--good)' : 'var(--bad)',
                  borderColor: 'transparent',
                }}
              >
                {L.joistsOk ? 'проходит' : 'не проходит'}
              </span>
            </div>
            <Gauge label="Напряжение" value={L.joistStress} limit={L.joistAllow} unit="МПа" />
            <div className="mt-1.5">
              <Gauge label="Прогиб" value={L.joistDeflection} limit={L.joistLimit} unit="мм" />
            </div>
            <p className="mt-1 text-[10.5px]" style={{ color: 'var(--text-mute)' }}>
              Сечение использовано на {Math.round(L.joistUtilization * 100)} % · нагрузка {fmt(L.floorLoad, 0)} кг/м²
            </p>
          </div>
        </div>
        <p className="mt-2 text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
          Сосна 2 сорта: R = 13 МПа, E = 10 ГПа. Стойка проверена с учётом раскрепления обшивкой. Расчёт не заменяет проект
          конструктора: снеговые мешки, связи и раскрепление в модели не учитываются.
        </p>
      </Card>

      <Card title="Снег, ветер, фундамент" desc="СП 20.13330.2016 и СП 24.13330.2021" icon={<Wind size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          <NumField label="Снеговой район" value={l.snowRegion} min={1} max={8} onNum={(v) => setProject((p) => void (p.loads.snowRegion = Math.round(v)))} />
          <NumField label="Ветровой район" value={l.windRegion} min={1} max={7} onNum={(v) => setProject((p) => void (p.loads.windRegion = Math.round(v)))} />
        </div>
        {regionSnow !== null && regionSnow !== l.snowRegion && (
          <button
            className="btn btn-sm mt-2 min-h-9 w-full justify-start text-left text-[11px]"
            onClick={() => setProject((p) => void (p.loads.snowRegion = regionSnow))}
          >
            <AlertTriangle size={12} /> {t.region} по СП 131.13330 — район {regionSnow}. Поставить?
          </button>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <NumField
            label="Полезная нагрузка, кг/м²"
            value={l.floorLive}
            min={50}
            max={500}
            onNum={(v) => setProject((p) => void (p.loads.floorLive = Math.round(v)))}
          />
          <NumField
            label="Кровельный пирог, кг/м²"
            value={l.roofDeck}
            min={0}
            max={120}
            onNum={(v) => setProject((p) => void (p.loads.roofDeck = Math.round(v)))}
          />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat label="Снег на грунте" value={fmt(L.snowGround, 0)} unit="кг/м²" tone="muted" />
          {/* μ — коэффициент перехода от веса снега на грунте к нагрузке на кровлю (СП 20.13330 п. 10.4) */}
          <Stat label={`Снег на кровле · μ ${fmt(L.mu, 2)}`} value={fmt(L.snow, 0)} unit="кг/м²" tone="warn" />
          <Stat label="Ветровое давление" value={fmt(L.windPressure, 0)} unit="кг/м²" tone="muted" />
          <Stat label="Кровля + снег" value={fmt(L.roofWeight, 0)} unit="кг/м²" tone="accent" />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <NumField
            label="Свая: несущая, кН"
            value={project.foundation.pileCapacity}
            min={8}
            max={200}
            onNum={(v) => setProject((p) => void (p.foundation.pileCapacity = Math.round(v)))}
          />
          <NumField
            label="Глубина промерзания, м"
            value={project.foundation.frostDepth}
            min={0.4}
            max={3.5}
            step={0.05}
            onNum={(v) => setProject((p) => void (p.foundation.frostDepth = v))}
          />
        </div>
        {L.pile.applicable ? (
          <div className="mt-2">
            <Gauge label="Нагрузка на сваю" value={L.pile.load} limit={L.pile.allow} unit="кН" />
          </div>
        ) : (
          <p className="mt-2 text-[11px]" style={{ color: 'var(--text-mute)' }}>
            Фундамент не свайный — проверка несущей способности свай не применяется.
          </p>
        )}
        <p className="mt-1.5 text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
          γk = 1,4 при отсутствии статических испытаний (СП 24.13330 п. 7.2). Пятно сваи должно опираться на несущий слой
          ниже глубины промерзания {fmt(project.foundation.frostDepth, 2)} м.
        </p>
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
