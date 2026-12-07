import { useState } from 'react';
import { DoorOpen, Grid2x2, Plus, Trash2, Ruler } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Checkbox, Divider, NumField, Select, Stat } from '../ui';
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
            return (
              <button
                key={o.id}
                onClick={() => set({ selectedOpening: on ? null : o.id })}
                aria-pressed={on}
                className="flex min-h-[52px] w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors hover:bg-[var(--panel-2)]"
                style={{
                  borderColor: on ? 'color-mix(in oklab, var(--accent) 55%, transparent)' : 'var(--border)',
                  background: on ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <span
                  className="grid h-7 w-7 place-items-center rounded-lg"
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
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(o.id);
                  }}
                  className="rounded-md p-1.5"
                  style={{ color: 'var(--text-mute)' }}
                >
                  <Trash2 size={13} />
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {sel && (
        <Card title="Параметры проёма" desc={`Стена ${sel.wall} · автоматическая перемычка ${autoHeader(sel.width)} мм`} icon={<Ruler size={15} />}>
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
            <NumField label="Секций" value={sel.bays} min={1} max={frame.sections} onNum={(v) => update(sel.id, { bays: Math.round(v) })} />
            <NumField label="Ширина, мм" value={sel.width} min={400} max={frame.length} step={10} onNum={(v) => update(sel.id, { width: v })} />
            <div className="col-span-2 rounded-lg px-2.5 py-1.5 text-[11px] leading-snug" style={{ background: 'color-mix(in oklab, var(--panel-2) 60%, transparent)', color: 'var(--text-mute)' }}>
              Отступ от угла: {Math.round(openingRect(sel, frame).x)} мм, свободно справа:{' '}
              {Math.round(frame.length - openingRect(sel, frame).x - sel.width)} мм. Проёмы на одной стене
              автоматически разводятся, если начнут пересекаться.
            </div>
            <NumField label="Низ, мм" value={sel.bottom} min={0} max={project.house.wallHeight - 300} step={10} onNum={(v) => update(sel.id, { bottom: Math.min(v, sel.top - 300) })} />
            <NumField label="Верх, мм" value={sel.top} min={600} max={project.house.wallHeight - 100} step={10} onNum={(v) => update(sel.id, { top: Math.max(v, sel.bottom + 300) })} />
            <NumField label="Перемычка, мм" value={sel.header} min={0} max={400} step={5} hint="0 — авто по пролёту" onNum={(v) => update(sel.id, { header: v })} />
            <NumField label="Опорных стоек" value={sel.supports} min={0} max={3} onNum={(v) => update(sel.id, { supports: Math.round(v) })} />
          </div>
          <Divider />
          <Checkbox
            label="Перемычка из двух досок"
            checked={sel.supports >= 1}
            onChange={(v) => update(sel.id, { supports: v ? 1 : 0 })}
            hint="Двойная перемычка увеличивает несущую способность"
          />
        </Card>
      )}
    </div>
  );
}
