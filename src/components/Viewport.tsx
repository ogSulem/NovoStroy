import { useState } from 'react';
import {
  Box,
  Layers,
  Maximize2,
  Minimize2,
  RotateCw,
  Tag,
  Triangle,
  PanelsTopLeft,
  Camera,
  Grid3x3,
} from 'lucide-react';
import HouseModel from './HouseModel';
import ErrorBoundary from './ErrorBoundary';
import type { Computed } from '../lib/calc';
import { useStore } from '../store';
import { fmt } from '../lib/cut';
import clsx from 'clsx';

type ViewMode = 'house' | 'walls' | 'roof' | 'sheathing';

export default function Viewport({ c }: { c: Computed }) {
  const { project, theme, showLabels, showDimensions, set } = useStore();
  const [mode, setMode] = useState<ViewMode>('house');
  const [full, setFull] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);

  const modes: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
    { id: 'house', label: 'Дом', icon: <Box size={13} /> },
    { id: 'walls', label: 'Каркас', icon: <Layers size={13} /> },
    { id: 'sheathing', label: 'Обшивка', icon: <PanelsTopLeft size={13} /> },
    { id: 'roof', label: 'Крыша', icon: <Triangle size={13} /> },
  ];

  const takeShot = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name}-3d.png`;
    a.click();
  };

  return (
    <div
      className={clsx('relative overflow-hidden', full && 'fixed inset-3 z-50 rounded-2xl')}
      style={{
        background: theme === 'dark' ? '#0b0913' : '#f4f1fd',
        border: full ? '1px solid var(--border-strong)' : 'none',
        boxShadow: full ? '0 40px 90px -30px rgba(0,0,0,.7)' : 'none',
      }}
    >
      <ErrorBoundary label="Не удалось отрисовать 3D">
        <HouseModel
          project={project}
          members={c.members}
          theme={theme}
          view={mode}
          showLabels={showLabels}
          showDimensions={showDimensions}
          showRoofSkin={project.roof.enabled}
          autoRotate={autoRotate}
          className="absolute inset-0"
        />
      </ErrorBoundary>

      {/* top-left stage switcher */}
      <div className="pointer-events-auto absolute left-3 top-3 flex flex-col gap-2">
        <div
          className="glass flex items-center gap-1 rounded-xl p-1"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {modes.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold transition-all"
              style={{
                background: mode === m.id ? 'linear-gradient(180deg, var(--accent), var(--accent-2))' : 'transparent',
                color: mode === m.id ? '#fff' : 'var(--text-dim)',
                boxShadow: mode === m.id ? '0 6px 16px -10px var(--accent)' : 'none',
              }}
            >
              {m.icon}
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          ))}
        </div>

        <div className="glass flex w-fit items-center gap-2 rounded-xl px-2.5 py-1.5 text-[10.5px] font-bold" style={{ borderColor: 'var(--border)' }}>
          <Grid3x3 size={12} style={{ color: 'var(--accent)' }} />
          <span className="tnum">
            {project.house.lengthX} × {project.house.widthY} × {project.house.wallHeight}
          </span>
        </div>
      </div>

      {/* right controls */}
      <div className="absolute right-3 top-3 flex flex-col gap-2">
        <div className="glass flex flex-col overflow-hidden rounded-xl" style={{ borderColor: 'var(--border-strong)' }}>
          <button
            className="grid h-9 w-9 place-items-center transition-colors hover:bg-[var(--accent-soft)]"
            title={showLabels ? 'Скрыть подписи' : 'Показать подписи'}
            onClick={() => set({ showLabels: !showLabels })}
            style={{ color: showLabels ? 'var(--accent)' : 'var(--text-dim)' }}
          >
            <Tag size={15} />
          </button>
          <div className="h-px w-full" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-9 w-9 place-items-center transition-colors hover:bg-[var(--accent-soft)]"
            title="Снимок 3D"
            onClick={takeShot}
            style={{ color: 'var(--text-dim)' }}
          >
            <Camera size={15} />
          </button>
          <div className="h-px w-full" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-9 w-9 place-items-center transition-colors hover:bg-[var(--accent-soft)]"
            title={autoRotate ? 'Остановить вращение' : 'Автоповорот'}
            onClick={() => setAutoRotate(!autoRotate)}
            style={{ color: autoRotate ? 'var(--accent)' : 'var(--text-dim)' }}
          >
            <RotateCw size={15} />
          </button>
          <div className="h-px w-full" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-9 w-9 place-items-center transition-colors hover:bg-[var(--accent-soft)]"
            title={full ? 'Свернуть' : 'На весь экран'}
            onClick={() => setFull(!full)}
            style={{ color: 'var(--text-dim)' }}
          >
            {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      {/* bottom stats */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2">
        {[
          { k: 'Стоек', v: String(c.totals.studs) },
          { k: 'Деталей', v: String(c.totals.pieces) },
          { k: 'Доска', v: `${fmt(c.totals.volumeWithWaste, 2)} м³` },
          { k: 'Площадь', v: `${fmt(c.totals.floorArea, 1)} м²` },
        ].map((s) => (
          <div key={s.k} className="glass rounded-lg px-2.5 py-1.5" style={{ borderColor: 'var(--border)' }}>
            <div className="lbl" style={{ fontSize: 8.5 }}>{s.k}</div>
            <div className="tnum text-[12px] font-extrabold leading-tight">{s.v}</div>
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute bottom-3 right-[92px] hidden text-[10px] font-semibold sm:block" style={{ color: 'var(--text-mute)' }}>
        ЛКМ — вращение · колесо — зум · ПКМ — панорама
      </div>

      {full && (
        <button
          className="btn btn-primary btn-sm absolute right-3 top-3"
          style={{ display: 'none' }}
          onClick={() => setFull(false)}
        >
          <Minimize2 size={14} />
        </button>
      )}
      {full && (
        <button
          onClick={() => setFull(false)}
          className="glass absolute left-1/2 bottom-16 -translate-x-1/2 rounded-xl px-4 py-2 text-[12px] font-bold"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          Выйти из полноэкранного
        </button>
      )}
    </div>
  );
}
