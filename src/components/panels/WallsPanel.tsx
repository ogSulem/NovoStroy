import { useState } from 'react';
import { DoorOpen, Grid2x2, Plus, Trash2, Ruler } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Divider, NumField, Select, Stat } from '../ui';
import type { Computed } from '../../lib/calc';
import type { Opening, WallId } from '../../lib/types';
import { autoHeader, openingRect } from '../../lib/geometry';
import WallElevation from '../WallElevation';
import { fmt } from '../../lib/cut';

const KIND_LABEL: Record<string, string> = { window: 'Окно', door: 'Дверь', gate: 'Ворота' };

export default function WallsPanel({ c }: { c: Computed }) {
  const { project, setProject, selectedOpening, set } = useStore();
  const [wall, setWall] = useState<WallId>('A');
  const frame = c.frames.find((f) => f.id === wall)!;
  const wallOps = project.openings.filter((o) => o.wall === wall);
  const sel = project.openings.find((o) => o.id === selectedOpening) ?? null;

  const maxLine = Math.max(0, frame.sections - 1);

  const update = (id: string, patch: Partial<Opening>) =>
    setProject((p) => {
      const o = p.openings.find((x) => x.id === id);
      if (o) Object.assign(o, patch);
    });

  const add = () =>
    setProject((p) => {
      const id = `o${Date.now().toString(36)}`;
      // ставим в свободное место: ищем линию, где проёма ещё нет
      const busy = new Set(
        p.openings
          .filter((o) => o.wall === wall)
          .flatMap((o) => Array.from({ length: Math.max(1, o.bays) }, (_, k) => o.line + k)),
      );
      let line = 2;
      for (let i = 0; i <= maxLine; i++) {
        if (!busy.has(i) && !busy.has(i + 1)) {
          line = Math.min(maxLine, i);
          break;
        }
      }
      p.openings.push({
        id,
        wall,
        kind: 'window',
        line,
        bays: 2,
        width: Math.round(frame.spacing * 2),
        bottom: 900,
        top: 2200,
        header: 0,
        supports: 1,
      });
      setTimeout(() => set({ selectedOpening: id }), 0);
    });

  const remove = (id: string) =>
    setProject((p) => {
      p.openings = p.openings.filter((o) => o.id !== id);
    });

  return (
    <div className="space-y-3">
      <Card
        title="Проёмы и стены"
        desc="Выберите стену — проёмы отмечаются прямо на развёртке."
        icon={<Grid2x2 size={15} />}
        right={
          <button className="btn btn-primary btn-sm" onClick={add}>
            <Plus size={14} /> Проём
          </button>
        }
      >
        <div className="seg mb-3 w-full" role="group" aria-label="Стена">
          {(['A', 'B', 'C', 'D'] as WallId[]).map((w) => (
            <button key={w} data-on={wall === w} className="flex-1" onClick={() => setWall(w)}>
              {w}
              <span className="ml-1 text-[11px] font-semibold opacity-60">
                {project.openings.filter((o) => o.wall === w).length}
              </span>
            </button>
          ))}
        </div>

        <div
          className="relative overflow-hidden rounded-xl"
          style={{ background: 'color-mix(in oklab, var(--panel-2) 50%, transparent)', border: '1px solid var(--border)', padding: '18px 10px 6px' }}
        >
          <div className="h-[160px] w-full sm:h-[196px]">
            <WallElevation
              frame={frame}
              openings={project.openings}
              height={project.house.wallHeight}
              board={project.board}
              selected={selectedOpening}
              onSelect={(id) => set({ selectedOpening: id })}
              gableRise={
                project.roof.enabled && (project.roof.ridge === 'X' ? wall === 'B' || wall === 'D' : wall === 'A' || wall === 'C')
                  // фронтон встаёт над стеной, поперёк которой идёт скат: пролёт берём по
                  // направлению ската, а не всегда по ширине дома
                  ? ((project.roof.ridge === 'X' ? project.house.widthY : project.house.lengthX) / 2) *
                    Math.tan((project.roof.slope * Math.PI) / 180)
                  : 0
              }
            />
          </div>
        </div>

        <div className="stat-grid mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Длина" value={fmt(frame.length)} unit="мм" />
          <Stat label="Секций" value={String(frame.sections)} unit="шт" tone="muted" />
          <Stat label="Шаг" value={fmt(frame.spacing, 0)} unit="мм" tone="muted" />
        </div>
      </Card>

      <Card title={`Проёмы стены ${wall}`} desc="Линия = номер сетки, где стоит левая стойка проёма." icon={<DoorOpen size={15} />}>
        {wallOps.length === 0 && (
          <div className="rounded-xl border border-dashed px-3 py-6 text-center text-[12px]" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-mute)' }}>
            Пока глухая стена. Добавьте окно или дверь.
          </div>
        )}
        <div className="space-y-1.5">
          {wallOps.map((o) => {
            const r = openingRect(o, frame);
            const on = selectedOpening === o.id;
            // выбор проёма и удаление — две соседние кнопки, а не одна внутри другой:
            // вложенная кнопка ломает и разметку, и озвучку скринридером
            return (
              <div
                key={o.id}
                className="flex items-stretch gap-1 rounded-xl border transition-colors"
                style={{
                  borderColor: on ? 'color-mix(in oklab, var(--accent) 55%, transparent)' : 'var(--border)',
                  background: on ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <button
                  onClick={() => set({ selectedOpening: on ? null : o.id })}
                  aria-pressed={on}
                  aria-label={`${KIND_LABEL[o.kind]} на стене ${o.wall}, линия ${o.line}, выбрать`}
                  className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2 rounded-l-xl px-3 py-2 text-left hover:bg-[var(--panel-2)]"
                >
                  <span
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg"
                    style={{ background: 'var(--panel-2)', color: 'var(--accent)' }}
                  >
                    <DoorOpen size={13} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-bold">
                      {KIND_LABEL[o.kind]} · линия {o.line}–{o.line + o.bays}
                    </span>
                    <span className="block text-[11px]" style={{ color: 'var(--text-mute)' }}>
                      {Math.round(r.w)} × {Math.round(r.h)} мм · низ {o.bottom} мм
                    </span>
                  </span>
                </button>
                <button
                  onClick={() => remove(o.id)}
                  aria-label={`Удалить: ${KIND_LABEL[o.kind]} на стене ${o.wall}`}
                  className="grid w-11 shrink-0 place-items-center rounded-r-xl hover:bg-[var(--panel-2)]"
                  style={{ color: 'var(--text-mute)' }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      {sel && (
        <Card
          title="Параметры проёма"
          // перемычка считается по чистому пролёту (как в каркасе), а не по полю ширины
          desc={`Стена ${sel.wall} · перемычка ${sel.header > 0 ? `${sel.header} мм (задана)` : `${autoHeader(openingRect(sel, frame).w)} мм (авто)`}`}
          icon={<Ruler size={15} />}
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Select
              label="Тип"
              value={sel.kind}
              onChange={(v) => update(sel.id, { kind: v as Opening['kind'], bottom: v === 'window' ? 900 : 0, top: v === 'window' ? 2200 : 2100 })}
              options={[
                { value: 'window', label: 'Окно' },
                { value: 'door', label: 'Дверь' },
                { value: 'gate', label: 'Ворота' },
              ]}
            />
            <NumField
              label="Линия (0…)"
              value={sel.line}
              min={0}
              max={maxLine}
              onNum={(v) => update(sel.id, { line: Math.round(v) })}
            />
            {/* секции и ширина — одно и то же в разных единицах: правка секций
                сразу ставит ширину по сетке, иначе значение откатывалось */}
            <NumField
              label="Секций"
              value={Math.max(1, Math.ceil(sel.width / Math.max(1, frame.spacing) - 0.001))}
              min={1}
              max={frame.sections}
              onNum={(v) => update(sel.id, { bays: Math.round(v), width: Math.round(Math.round(v) * frame.spacing) })}
            />
            <NumField
              label="Ширина, мм"
              value={sel.width}
              min={400}
              max={frame.length}
              step={10}
              hint={`${Math.max(1, Math.ceil(sel.width / Math.max(1, frame.spacing) - 0.001))} секц. по ${fmt(frame.spacing, 0)} мм`}
              onNum={(v) => update(sel.id, { width: v, bays: Math.max(1, Math.ceil(v / Math.max(1, frame.spacing) - 0.001)) })}
            />
            <div className="col-span-2 rounded-lg px-2.5 py-1.5 text-[11px] leading-snug" style={{ background: 'color-mix(in oklab, var(--panel-2) 60%, transparent)', color: 'var(--text-mute)' }}>
              Отступ от угла: {Math.round(openingRect(sel, frame).x)} мм, свободно справа:{' '}
              {Math.round(frame.length - openingRect(sel, frame).x - openingRect(sel, frame).w)} мм. Если два проёма
              наложатся, аудит покажет ошибку — разведите их по линиям сетки.
            </div>
            <NumField label="Низ, мм" value={sel.bottom} min={0} max={project.house.wallHeight - 300} step={10} onNum={(v) => update(sel.id, { bottom: Math.min(v, sel.top - 300) })} />
            <NumField label="Верх, мм" value={sel.top} min={600} max={project.house.wallHeight - 100} step={10} onNum={(v) => update(sel.id, { top: Math.max(v, sel.bottom + 300) })} />
            <NumField label="Перемычка, мм" value={sel.header} min={0} max={400} step={5} hint="0 — авто по пролёту" onNum={(v) => update(sel.id, { header: v })} />
            <NumField label="Опорных стоек" value={sel.supports} min={0} max={3} onNum={(v) => update(sel.id, { supports: Math.round(v) })} />
          </div>
          <Divider />
          <div className="text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
            «Опорных стоек» — сколько пар стоек усиления стоит у проёма: 0 для узкого окна, 1–2 для
            широкого проёма или ворот. Перемычку над проёмом программа подбирает сама по пролёту.
          </div>
        </Card>
      )}
    </div>
  );
}
